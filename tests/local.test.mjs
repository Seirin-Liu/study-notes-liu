import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import {execFile, execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {LocalStore, questionVersion} from '../lib/store.mjs';
import {ReviewStore} from '../lib/review-store.mjs';
import {Formula,Schema,formulaErrors} from '../lib/formula-engine.mjs';
import {createApp} from '../server.mjs';
const fixture=JSON.parse(await fs.readFile(new URL('../examples/demo-library.json',import.meta.url),'utf8'));
async function temporary(){const directory=await fs.mkdtemp(path.join(os.tmpdir(),'zhixu-test-'));await fs.writeFile(path.join(directory,'questions.json'),JSON.stringify(fixture));return {directory,store:new LocalStore(directory),cleanup:()=>fs.rm(directory,{recursive:true,force:true})};}
test('bundled engine renders fractions, powers, roots, sums and chemical ions',()=>{
 for(const tex of [String.raw`\(\frac{a_1(1-q^n)}{1-q}\)`,String.raw`\(a_n^2=\sqrt{n}\)`,String.raw`\[\sum_{k=1}^n k=\frac{n(n+1)}2\]`,String.raw`\(\ce{S2O3^2- + 2H+ -> S v + SO2 ^ + H2O}\)`]){assert.deepEqual(Formula.check(tex),[]);assert.match(Formula.render(tex),/class="katex"/);assert.match(Formula.render(tex),/<math/);}
 assert.deepEqual(fixture.questions.flatMap(formulaErrors),[]);
});
test('invalid math and missing delimiter are visible errors, prose is escaped',()=>{
 assert(Formula.check(String.raw`\(\frac{1}{\)`).length>0);
 assert(Formula.check(String.raw`\(x^2`).length>0);
 assert.match(Formula.render(String.raw`\(\unknown{x}\)`),/formula-error/);
 assert.equal(Formula.render('<img src=x onerror=alert(1)>'),'&lt;img src=x onerror=alert(1)&gt;');
 assert(!Formula.render(String.raw`\(\href{javascript:alert(1)}{x}\)`).includes('href="javascript:'));
});
test('schema rejects invalid ids and preserves latex sources',()=>{assert(Schema.errors({...fixture.questions[0],id:'../escape'}).length>0);assert.equal(Schema.normalize(fixture.questions[4]).explanation,fixture.questions[4].explanation);});
test('atomic save keeps history and prevents lost edits',async()=>{
 const t=await temporary();try{const before=await t.store.read();const q={...before.questions[0],notes:'updated'};const payload={...before,questions:[q,...before.questions.slice(1)]};const results=await Promise.allSettled([t.store.save(payload,before.revision),t.store.save(payload,before.revision)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.status,409);assert.equal((await t.store.read()).questions[0].notes,'updated');assert.equal((await fs.readdir(path.join(t.directory,'history'))).length,1);}finally{await t.cleanup();}
});
test('invalid formula never overwrites valid disk data',async()=>{
 const t=await temporary();try{const before=await t.store.read();const q={...before.questions[0],answer:String.raw`\(\badcommand\)`};await assert.rejects(t.store.save({...before,questions:[q,...before.questions.slice(1)]},before.revision),{status:422});assert.equal((await t.store.read()).revision,before.revision);}finally{await t.cleanup();}
});
test('external changes load; invalid JSON is never silently replaced',async()=>{
 const t=await temporary();try{
  const a=await t.store.read(),question={...fixture.questions[0],notes:'Codex update'},file=t.store.subjectFile(question.subject);
  await fs.writeFile(file,JSON.stringify({version:2,subject:question.subject,questions:[question]}));
  const b=await t.store.read();assert.notEqual(a.revision,b.revision);assert.equal(b.questions[0].notes,'Codex update');
  await fs.writeFile(file,'invalid JSON');await assert.rejects(t.store.read(),{status:422});assert.equal(await fs.readFile(file,'utf8'),'invalid JSON');
 }finally{await t.cleanup();}
});
test('local API serves offline assets, saves files and rejects unsafe or stale requests',async()=>{
 const t=await temporary();const server=createApp({dataDirectory:t.directory});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{assert.equal((await fetch(origin+'/api/health')).status,200);assert.equal((await fetch(origin+'/vendor/katex/katex.min.js')).status,200);const bank=await(await fetch(origin+'/api/library')).json();const headers={'Content-Type':'application/json','X-Zhixu-Local':'1','If-Match':bank.revision};assert.equal((await fetch(origin+'/api/library',{method:'PUT',headers:{...headers,Origin:'https://other.invalid'},body:JSON.stringify(bank)})).status,403);assert.equal((await fetch(origin+'/api/library',{method:'PUT',headers:{...headers,'If-Match':'stale'},body:JSON.stringify(bank)})).status,409);bank.questions[0].notes='saved via API';assert.equal((await fetch(origin+'/api/library',{method:'PUT',headers,body:JSON.stringify(bank)})).status,200);assert.equal((await t.store.read()).questions[0].notes,'saved via API');const hostStatus=await new Promise((resolve,reject)=>{const req=http.get(origin+'/api/library',{headers:{Host:'evil.invalid'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);});assert.equal(hostStatus,403);}finally{await new Promise(r=>server.close(r));await t.cleanup();}
});
test('question images survive saves and only safe local assets are served',async()=>{
 const t=await temporary();const q={...fixture.questions[0],images:[{file:'diagram.png',alt:'题图'}]};const asset=path.join(t.directory,'assets',q.id,'diagram.png');await fs.mkdir(path.dirname(asset),{recursive:true});await fs.writeFile(asset,Buffer.from('89504e470d0a1a0a','hex'));await fs.writeFile(t.store.file,JSON.stringify({...fixture,questions:[q]}));const server=createApp({dataDirectory:t.directory});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 try{const before=await t.store.read();assert.deepEqual(before.questions[0].images,q.images);assert.equal((await fetch(origin+'/assets/'+q.id+'/diagram.png')).status,200);assert.equal((await fetch(origin+'/assets/'+q.id+'/diagram.png')).headers.get('content-type'),'image/png');assert.notEqual((await fetch(origin+'/assets/'+q.id+'/../diagram.png')).status,200);assert(Schema.errors({...q,images:[{file:'../escape.png',alt:'bad'}]}).length>0);await fs.rm(asset);await assert.rejects(t.store.read(),{status:422});}finally{await new Promise(r=>server.close(r));await t.cleanup();}
});

test('legacy questions default to question, and a note keeps its kind when saved',async()=>{
 const t=await temporary();
 try{
  const before=await t.store.read();
  assert(before.questions.every(question=>question.kind==='question'));
  const [first,...rest]=before.questions;
  const note={...first,kind:'note'};
  const saved=await t.store.save({...before,questions:[note,...rest]},before.revision);
  const stored=(await t.store.read()).questions.find(question=>question.id===first.id);
  assert.equal(stored.kind,'note');
  assert.equal(stored.explanation,first.explanation);
  await assert.rejects(t.store.save({...saved,questions:[{...note,kind:'other'},...rest]},saved.revision),{status:422});
 }finally{await t.cleanup();}
});

test('partial saves preserve revisions, backups and unrelated files',async()=>{
 const t=await temporary();
 const server=createApp({store:t.store,dataDirectory:t.directory});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/library';
 const patch=(revision,body)=>fetch(url,{
  method:'PATCH',headers:{'Content-Type':'application/json','X-Zhixu-Local':'1','If-Match':revision},
  body:JSON.stringify(body)
 });
 const inode=async file=>(await fs.stat(file)).ino;
 try{
  const sync=token=>fetch(url+'?sync='+encodeURIComponent(token)).then(response=>response.json());
  await t.store.ensureSplit();
  const before=await sync('');
  assert(before.syncToken);
  const original=before.questions.find(q=>q.subject==='chemistry');
  const chemistryFile=t.store.subjectFile('chemistry');
  const biologyFile=t.store.subjectFile('biology');
  const biologyInode=await inode(biologyFile);
  const settingsInode=await inode(t.store.settingsFile);

  const edited=await patch(before.revision,{question:{id:original.id,changes:{explanation:'只修改解析'}}});
  assert.equal(edited.status,200);
  const edit=await edited.json();
  assert.deepEqual(Object.keys(edit).sort(),['formulaIssues','question','revision','syncToken']);
  assert(edit.syncToken);
  assert.notEqual(edit.syncToken,before.syncToken);
  assert.deepEqual(await sync(edit.syncToken),{unchanged:true});
  const otherWindow=await sync(before.syncToken);
  assert.equal(otherWindow.revision,edit.revision);
  assert.equal(otherWindow.questions.find(q=>q.id===original.id).explanation,'只修改解析');
  assert.equal(edit.question.explanation,'只修改解析');
  assert.equal(edit.question.createdAt,original.createdAt);
  assert.equal(edit.question.answer,original.answer);
  assert.equal(edit.question.topic,original.topic);
  assert.equal(await inode(biologyFile),biologyInode);
  assert.equal(await inode(t.store.settingsFile),settingsInode);
  const history=path.join(t.directory,'history');
  const [snapshot]=await fs.readdir(history);
  assert.equal(JSON.parse(await fs.readFile(path.join(history,snapshot),'utf8')).questions.find(q=>q.id===original.id).explanation,original.explanation);
  const stale=await patch(before.revision,{settings:{paper:'A4'}});
  assert.equal(stale.status,409);
  const invalid=await patch(edit.revision,{question:{id:original.id,changes:{explanation:String.raw`\(\badcommand\)`}}});
  assert.equal(invalid.status,422);
  assert.equal((await t.store.read()).revision,edit.revision);

  const chemistryInode=await inode(chemistryFile);
  const settings=await patch(edit.revision,{settings:{paper:'A4'}});
  assert.equal(settings.status,200);
  const saved=await settings.json();
  assert.deepEqual(Object.keys(saved).sort(),['formulaIssues','revision','settings','syncToken']);
  assert(saved.syncToken);
  assert.deepEqual(await sync(saved.syncToken),{unchanged:true});
  assert.deepEqual(saved.settings,{...before.settings,paper:'A4'});
  assert.equal(await inode(chemistryFile),chemistryInode);
  assert.equal(await inode(biologyFile),biologyInode);
  assert.deepEqual(await fs.readdir(history),[snapshot]);
  const after=await t.store.read();
  assert.equal(after.revision,saved.revision);
  assert.equal(after.questions.find(q=>q.id===original.id).explanation,'只修改解析');

  const biology=JSON.parse(await fs.readFile(biologyFile,'utf8'));
  biology.questions[0].notes='Codex 外部修改';
  await fs.writeFile(biologyFile,JSON.stringify(biology));
  const externallyUpdated=await sync(saved.syncToken);
  assert.notEqual(externallyUpdated.revision,saved.revision);
  assert.equal(externallyUpdated.questions.find(q=>q.id===biology.questions[0].id).notes,'Codex 外部修改');
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await t.cleanup();
 }
});

test('a concurrent file edit does not get a token for a partial save response',async()=>{
 const t=await temporary();
 try{
  await t.store.ensureSplit();
  const before=await t.store.readForSync('');
  const target=before.questions.find(question=>question.subject==='chemistry');
  const biologyFile=t.store.subjectFile('biology');
  const originalConfirm=t.store.confirmSavedSync.bind(t.store);
  t.store.confirmSavedSync=async (...args)=>{
   const biology=JSON.parse(await fs.readFile(biologyFile,'utf8'));
   biology.questions[0].notes='保存后发生的外部修改';
   await fs.writeFile(biologyFile,JSON.stringify(biology));
   return originalConfirm(...args);
  };

  const save=await t.store.saveQuestion({id:target.id,changes:{notes:'网页修改'}},before.revision);
  assert.equal(save.question.notes,'网页修改');
  assert.equal(save.syncToken,null);
  const full=await t.store.readForSync(save.syncToken);
  assert.notEqual(full.revision,save.revision);
  assert(full.questions.some(question=>question.notes==='保存后发生的外部修改'));
 }finally{await t.cleanup();}
});

test('structured answer types validate and survive editing through partial save',async()=>{
 const t=await temporary();
 try{
  const before=await t.store.read();
  const original=before.questions[0];
  assert.equal(original.answerType,'text');
  const options={A:String.raw`\(x^2\)`,B:'选项二',C:'选项三',D:'选项四'};
  const saved=await t.store.saveQuestion({
   id:original.id,changes:{answerType:'single-choice',answer:'A',options}
  },before.revision);
  assert.equal(saved.question.answerType,'single-choice');
  assert.deepEqual(saved.question.options,options);
  assert.equal(saved.question.answer,'A');

  for(const changes of [
   {answer:'AB'},
   {options:{A:'一',B:'二',C:'三'}},
   {options:{...options,D:'  '}},
   {options:{...options,C:String.raw`\(\badcommand\)`}},
   {kind:'note'},
   {answerType:'judgment',answer:'正确'} // Single-choice options must be cleared.
  ]){
   await assert.rejects(t.store.saveQuestion({id:original.id,changes},saved.revision),{status:422});
  }

  const judgment=await t.store.saveQuestion({
   id:original.id,changes:{answerType:'judgment',answer:'错误',options:{}}
  },saved.revision);
  assert.equal(judgment.question.answer,'错误');
  assert.deepEqual(judgment.question.options,{});
  const text=await t.store.saveQuestion({
   id:original.id,changes:{answerType:'text',answer:'分两步求解\n另见解析。'}
  },judgment.revision);
  assert.equal((await t.store.read()).questions[0].answer,text.question.answer);
 }finally{await t.cleanup();}
});

test('English vocabulary markers survive editing and replacement imports',async()=>{
 const t=await temporary();
 try{
  const before=await t.store.read();
  const question={
   id:'english-vocabulary-test',subject:'english',topic:Schema.topics.english[0],
   question:'Read the brochure.',vocabularyProcessed:true
  };
  assert(Schema.errors({...question,vocabularyProcessed:'true'}).length);
  const saved=await t.store.save({...before,questions:[...before.questions,question]},before.revision);
  const edited=await t.store.saveQuestion({
   id:question.id,changes:{explanation:'brochure 表示宣传册'}
  },saved.revision);
  assert.equal(edited.question.vocabularyProcessed,true);

  const {vocabularyProcessed,...replacement}=edited.question;
  const importFile=path.join(t.directory,'english-replacement.json');
  await fs.writeFile(importFile,JSON.stringify({...replacement,notes:'复习词汇'}));
  const script=fileURLToPath(new URL('../scripts/add-question.mjs',import.meta.url));
  execFileSync(process.execPath,[script,importFile,'--replace'],{
   env:{...process.env,ZHIXU_DATA_DIR:t.directory},stdio:'pipe'
  });

  const library=await t.store.read();
  const stored=library.questions.find(q=>q.id===question.id);
  assert.equal(stored.notes,'复习词汇');
  assert.equal(stored.vocabularyProcessed,true);
  assert.equal(library.questions.find(q=>q.id===before.questions[0].id).vocabularyProcessed,undefined);
 }finally{await t.cleanup();}
});

test('print history keeps subject and selection order across app instances and deleted questions',async()=>{
 const t=await temporary();
 const server=createApp({dataDirectory:t.directory,store:t.store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/print-history';
 const headers={'Content-Type':'application/json','X-Zhixu-Local':'1'};
 const post=(payload,requestHeaders=headers)=>fetch(url,{
  method:'POST',headers:requestHeaders,body:JSON.stringify(payload)
 });
 const list=async subject=>{
  const response=await fetch(url+'?subject='+encodeURIComponent(subject));
  assert.equal(response.status,200);
  return (await response.json()).records;
 };
 try{
  const before=await t.store.read();
  const chemistryIds=before.questions.filter(q=>q.subject==='chemistry').map(q=>q.id).reverse();
  const mathId=before.questions.find(q=>q.subject==='math').id;
  assert.deepEqual(await list('chemistry'),[]);
  assert.equal((await fetch(url+'?subject=../history')).status,422);
  const chemistry={subject:'chemistry',questionIds:chemistryIds};
  const math={subject:'math',questionIds:[mathId]};
  assert.equal((await post({...math,questionIds:[mathId,mathId]})).status,422);
  assert.equal((await post({...math,questionIds:['../question']})).status,422);
  assert.equal((await post({...math,questionIds:[]})).status,422);
  assert.equal((await post({...math,questionIds:Array.from({length:3001},(_,index)=>'q'+index)})).status,422);
  assert.equal((await post(math,{'Content-Type':'application/json'})).status,403);
  assert.equal((await post(math,{...headers,Origin:'https://other.invalid'})).status,403);
  assert.equal((await post({...math,oversize:'x'.repeat(301*1024)})).status,413);

  const responses=await Promise.all([post(chemistry),post(chemistry),post(math)]);
  for(const response of responses)assert.equal(response.status,201);
  const [first,second,other]=await Promise.all(responses.map(response=>response.json()));
  assert.notEqual(first.id,second.id);
  assert.deepEqual(first.questionIds,chemistryIds);
  assert.deepEqual(await list('math'),[other]);
  const records=await list('chemistry');
  assert.deepEqual(new Set(records),new Set([first,second]));
  assert(Date.parse(records[0].createdAt)>=Date.parse(records[1].createdAt));
  const revised=await t.store.read();
  assert.equal(revised.revision,before.revision);
  await assert.rejects(fs.access(path.join(t.directory,'history')),{code:'ENOENT'});

  await t.store.save({...revised,questions:revised.questions.filter(q=>q.id!==chemistryIds[0])},revised.revision);
  const reopened=new LocalStore(t.directory);
  assert.deepEqual(await reopened.readPrintHistory('chemistry'),records);
  assert.deepEqual(await reopened.readPrintHistory('math'),[other]);
  const remove=(subject,id,requestHeaders=headers)=>fetch(url+'?'+new URLSearchParams({subject,id}),{
   method:'DELETE',headers:requestHeaders
  });
  assert.equal((await remove('chemistry',first.id,{})).status,403);
  assert.equal((await remove('chemistry','../settings')).status,422);
  assert.equal((await remove('math',first.id)).status,200);
  assert.deepEqual(await list('chemistry'),records);
  const libraryRevision=(await reopened.read()).revision;
  for(let attempt=0;attempt<2;attempt++)assert.equal((await remove('chemistry',first.id)).status,200);
  assert.deepEqual(await reopened.readPrintHistory('chemistry'),[second]);
  assert.deepEqual(await reopened.readPrintHistory('math'),[other]);
  assert.equal((await reopened.read()).revision,libraryRevision);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await t.cleanup();
 }
});

test('review history keeps the selected order, position and grades across service restarts',async()=>{
 const t=await temporary();
 const question=(id,topic,fields={})=>({id,subject:'math',topic,question:id,answer:'参考答案',...fields});
 const questions=[
  question('choice','math-sequences',{answerType:'single-choice',answer:'B',options:{A:'甲',B:'乙',C:'丙',D:'丁'}}),
  question('text','math-functions-derivatives'),
  question('judgment','math-sequences',{answerType:'judgment',answer:'正确'}),
  question('other','math-trigonometry'),
  question('note','math-sequences',{kind:'note'})
 ];
 await fs.writeFile(t.store.file,JSON.stringify({version:2,questions}));
 const bank=await t.store.read();
 const session={
  id:'review-1',subject:'math',topics:['math-sequences','math-functions-derivatives'],
  order:'sequential',questionIds:['judgment','choice','text']
 };
 const headers={'Content-Type':'application/json','X-Zhixu-Local':'1'};
 let server,url;
 async function startServer(){
  server=createApp({dataDirectory:t.directory});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/api/review-sessions';
 }
 async function stopServer(){
  const previous=server;
  server=null;
  await new Promise(resolve=>{previous.close(resolve);previous.closeAllConnections();});
 }
 const request=(method,suffix,payload,requestHeaders=headers)=>fetch(url+suffix,{
  method,headers:requestHeaders,body:JSON.stringify(payload)
 });
 const stats=async()=>{
  const response=await fetch(url.replace('/review-sessions','/review-stats'));
  assert.equal(response.status,200);
  return response.json();
 };
 const syncLibrary=()=>fetch(url.replace('/review-sessions','/library')+'?sync=');
 const answer=(questionId,choice,answerType,correctAnswer)=>request('PATCH','/review-1',{questionId,choice,answerType,correctAnswer});
 await startServer();

 try{
  assert.deepEqual(await (await fetch(url)).json(),{records:[]});
  assert.deepEqual(await stats(),{sessions:0,answered:0,correct:0});
  const initialSync=await syncLibrary();
  const initialRevision=initialSync.headers.get('X-Zhixu-Review-Revision');
  const syncToken=(await initialSync.json()).syncToken;
  assert(initialRevision);
  assert.equal((await request('POST','',session,{'Content-Type':'application/json'})).status,403);
  for(const questionId of ['note','other']){
   assert.equal((await request('POST','',{...session,questionIds:[questionId]})).status,409);
  }
  assert.equal((await request('POST','',{...session,topics:['en-grammar']})).status,422);
  const created=await request('POST','',session);
  assert.equal(created.status,201);
  const initial=await created.json();
  assert.deepEqual(initial.questionIds,session.questionIds);
  assert.equal(initial.position,0);
  assert.equal(initial.answered,0);
  assert.deepEqual(await stats(),{sessions:1,answered:0,correct:0});
  const afterCreate=await fetch(url.replace('/review-sessions','/library')+'?sync='+encodeURIComponent(syncToken));
  assert.equal((await afterCreate.json()).unchanged,true);
  assert.notEqual(afterCreate.headers.get('X-Zhixu-Review-Revision'),initialRevision);
  assert.equal((await request('PATCH','/review-1',{position:3})).status,422);
  assert.equal((await answer('choice','B','single-choice','C')).status,409);
  const graded=await Promise.all([
   answer('judgment','错误','judgment','正确'),answer('choice','B','single-choice','B')
  ]);
  for(const response of graded)assert.equal(response.status,200);
  const duplicate=await (await answer('choice','A','single-choice','B')).json();
  assert.equal(duplicate.answered,2);
  assert.equal(duplicate.correct,1);
  assert.deepEqual(duplicate.responses.find(entry=>entry.questionId==='choice'),{
   questionId:'choice',choice:'B',correct:true,correctAnswer:'B'
  });
  assert.deepEqual(await stats(),{sessions:1,answered:2,correct:1});
  const gradedRevision=(await syncLibrary()).headers.get('X-Zhixu-Review-Revision');
  assert.notEqual(gradedRevision,afterCreate.headers.get('X-Zhixu-Review-Revision'));
  const moved=await request('PATCH','/review-1',{position:2});
  assert.equal(moved.status,200);
  assert.equal((await moved.json()).position,2);
  assert.equal((await syncLibrary()).headers.get('X-Zhixu-Review-Revision'),gradedRevision);
  const retry=await (await request('POST','',session)).json();
  assert.equal(retry.position,2);
  assert.equal(retry.answered,2);

  await stopServer();
  await startServer();
  assert.deepEqual(await stats(),{sessions:1,answered:2,correct:1});
  const resumed=await (await fetch(url+'/review-1')).json();
  assert.deepEqual(resumed.questionIds,initial.questionIds);
  assert.equal(resumed.position,2);
  assert.equal(resumed.answered,2);
  assert.equal(resumed.correct,1);
  const selfGraded=await (await answer('text','right','text',null)).json();
  assert.equal(selfGraded.answered,3);
  assert.equal(selfGraded.correct,2);

  const second=await request('POST','',{...session,id:'review-2',order:'random',questionIds:['text','choice']});
  assert.equal(second.status,201);
  const {records}=await (await fetch(url)).json();
  assert.equal(records.length,2);
  assert.equal(records.find(record=>record.id==='review-1').correct,2);
  assert.equal(records.find(record=>record.id==='review-2').answered,0);
  assert(records.every(record=>!Object.hasOwn(record,'questionIds')));
  assert.deepEqual(await stats(),{sessions:2,answered:3,correct:2});
  assert.equal((await t.store.read()).revision,bank.revision);
  await assert.rejects(fs.access(path.join(t.directory,'history')),{code:'ENOENT'});
 }finally{
  if(server)await stopServer();
  await t.cleanup();
 }
});

test('review history deletes one session or all sessions without changing the library or print history',async()=>{
 const t=await temporary();
 const server=createApp({dataDirectory:t.directory,store:t.store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/review-sessions';
 const headers={'Content-Type':'application/json','X-Zhixu-Local':'1'};
 const remove=(suffix='',requestHeaders=headers)=>fetch(url+suffix,{method:'DELETE',headers:requestHeaders});
 const records=async()=> (await (await fetch(url)).json()).records;
 try{
  const bank=await t.store.read();
  const math=bank.questions.find(q=>q.subject==='math'&&q.kind!=='note');
  const chemistry=bank.questions.find(q=>q.subject==='chemistry'&&q.kind!=='note');
  const print={subject:math.subject,questionIds:[math.id]};
  const savedPrint=await t.store.savePrintRecord(print);
  const create=async(id,question)=>{
   const response=await fetch(url,{
    method:'POST',headers,body:JSON.stringify({
     id,subject:question.subject,topics:[],order:'sequential',questionIds:[question.id]
    })
   });
   assert.equal(response.status,201);
   return response.json();
  };
  assert.deepEqual(await (await remove()).json(),{deleted:0});
  await create('math-1',math);
  await create('chem-1',chemistry);
  assert.equal((await remove('',{'Content-Type':'application/json'})).status,403);
  assert.equal((await remove('/math-1',{...headers,Origin:'https://other.invalid'})).status,403);
  assert.equal((await records()).length,2);

  const single=await remove('/math-1');
  assert.equal(single.status,200);
  assert.deepEqual(await single.json(),{deleted:1});
  assert.deepEqual((await records()).map(record=>record.id),['chem-1']);
  assert.equal((await fetch(url+'/math-1')).status,404);
  assert.equal((await fetch(url+'/math-1',{
   method:'PATCH',headers,body:JSON.stringify({position:0})
  })).status,404);
  assert.deepEqual(await (await remove('/math-1')).json(),{deleted:0});

  await create('math-2',math);
  const reviewDirectory=path.join(t.directory,'review-history');
  await fs.writeFile(path.join(reviewDirectory,'notes.txt'),'unrelated file');
  const cleared=await remove();
  assert.equal(cleared.status,200);
  assert.deepEqual(await cleared.json(),{deleted:2});
  assert.deepEqual(await records(),[]);
  assert.deepEqual(await fs.readdir(reviewDirectory),['notes.txt']);
  assert.deepEqual(await (await remove()).json(),{deleted:0});

  const fresh=await create('math-3',math);
  assert.equal(fresh.answered,0);
  assert.deepEqual((await records()).map(record=>record.id),['math-3']);
  assert.equal((await t.store.read()).revision,bank.revision);
  assert.deepEqual(await t.store.readPrintHistory(math.subject),[savedPrint]);
 }finally{
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  await t.cleanup();
 }
});


test('review stats rereads only modified records and does not wait for the review write queue',{timeout:2000},async()=>{
 const t=await temporary();
 try{
  const reviews=new ReviewStore(t.store);
  const now=new Date().toISOString();
  const record=id=>({version:1,id,subject:'math',topics:[],order:'sequential',position:0,
   questionIds:['example'],responses:[],createdAt:now,updatedAt:now});
  await reviews.write(record('first'));
  await reviews.write(record('second'));
  const read=reviews.read.bind(reviews);
  const readIds=[];
  reviews.read=id=>{readIds.push(id);return read(id);};
  assert.deepEqual(await reviews.stats(),{sessions:2,answered:0,correct:0});
  assert.equal(readIds.length,2);

  readIds.length=0;
  let release;
  const pending=reviews.enqueue(()=>new Promise(resolve=>{release=resolve;}));
  try{
   await reviews.write({...record('first'),responses:[{questionId:'example',correct:true}]});
   const result=await reviews.stats();
   assert.deepEqual(result,{sessions:2,answered:1,correct:1});
   assert.deepEqual(readIds,['first']);
  }finally{
   release();
   await pending;
  }

  const revision=reviews.statsRevision;
  await reviews.remove('first');
  assert.notEqual(reviews.statsRevision,revision);
  assert.deepEqual(await reviews.stats(),{sessions:1,answered:0,correct:0});
  await reviews.remove();
  assert.deepEqual(await reviews.stats(),{sessions:0,answered:0,correct:0});
 }finally{await t.cleanup();}
});

test('incremental sync transfers changed subjects and settings, and falls back for an unknown token',async()=>{
 const t=await temporary();
 const server=createApp({store:t.store,dataDirectory:t.directory});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/library';
 const read=async token=>{
  const response=await fetch(url+'?delta=1&sync='+encodeURIComponent(token));
  return {status:response.status,body:await response.json()};
 };
 try{
  const {body:initial}=await read('');
  assert(initial.questions.length&&initial.syncToken);
  assert.deepEqual((await read(initial.syncToken)).body,{unchanged:true});
  const file=t.store.subjectFile('math');
  const oldMath=JSON.parse(await fs.readFile(file,'utf8'));
  const originalRead=t.store.readSubject.bind(t.store);
  const reread=[];
  t.store.readSubject=async(subject,stamp,inspect)=>{
   if(t.store.subjectCache.get(subject)?.stamp!==stamp)reread.push(subject);
   return originalRead(subject,stamp,inspect);
  };
  await fs.writeFile(file,JSON.stringify({...oldMath,questions:[]}));
  const {body:changed}=await read(initial.syncToken);
  assert.equal(changed.baseSyncToken,initial.syncToken);
  assert.equal(changed.delta,true);
  assert.deepEqual(changed.subjects,{math:[]});
  assert(!Object.hasOwn(changed,'questions')&&!Object.hasOwn(changed,'settings'));
  assert.deepEqual(reread,['math']);

  const saved=await t.store.saveSettings({paper:'A4'},changed.revision);
  const {body:onlySettings}=await read(changed.syncToken);
  assert.deepEqual(onlySettings.subjects,{});
  assert.equal(onlySettings.settings.paper,'A4');
  assert.equal(onlySettings.revision,saved.revision);
  assert.deepEqual((await read(saved.syncToken)).body,{unchanged:true});
  await assert.rejects(t.store.saveSettings({paper:'B5'},initial.revision),{status:409});

  const {body:fromOldTab}=await read(initial.syncToken);
  assert.deepEqual(fromOldTab.subjects,{math:[]});
  assert.equal(fromOldTab.settings.paper,'A4');
  const {body:fallback}=await read('unknown');
  assert.equal(fallback.questions.length,initial.questions.length-oldMath.questions.length);
  assert(!fallback.delta);

  await fs.writeFile(file,'{');
  assert.equal((await read(saved.syncToken)).status,422);
  await fs.writeFile(file,JSON.stringify(oldMath));
  const {body:repaired}=await read(saved.syncToken);
  assert.equal(repaired.subjects.math.length,oldMath.questions.length);

  // The CLI uses a full save. It should only rewrite the affected subject.
  const records=(await t.store.read()).questions;
  const chem=records.find(q=>q.subject==='chemistry');
  const patch=records.map(q=>q.id===chem.id?{...q,notes:'整库接口只修改一科'}:q);
  await t.store.save({version:2,questions:patch,settings:repaired.settings??saved.settings},repaired.revision);
  const {body:cliChange}=await read(repaired.syncToken);
  assert.deepEqual(Object.keys(cliChange.subjects),['chemistry']);
  assert.equal(cliChange.subjects.chemistry.find(q=>q.id===chem.id).notes,'整库接口只修改一科');
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await t.cleanup();
 }
});

test('a clean data directory starts with the public demo and supports verified backup and restore',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'zhixu-backup-test-'));
 try{
  const source=path.join(directory,'personal');
  const store=new LocalStore(source);
  const library=await store.read();
  const backup=path.join(directory,'backup');
  const restored=path.join(directory,'restored');
  assert(library.questions.length&&library.questions.every(q=>q.demo));
  const history=await store.savePrintRecord({subject:library.questions[0].subject,questionIds:[library.questions[0].id]});
  const script=fileURLToPath(new URL('../scripts/library-backup.mjs',import.meta.url));
  const run=(...args)=>execFileSync(process.execPath,[script,...args],{
   env:{...process.env,ZHIXU_DATA_DIR:source},stdio:'pipe'
  });
  run('backup',backup);
  run('check',backup);
  run('restore',backup,restored);
  assert.equal((await new LocalStore(restored).read()).revision,library.revision);
  assert.deepEqual(await new LocalStore(restored).readPrintHistory(history.subject),[history]);
  assert.throws(()=>run('restore',backup,restored));
  assert.equal((await new LocalStore(restored).read()).revision,library.revision);
  await fs.writeFile(path.join(backup,'subjects',history.subject+'.json'),'{');
  assert.throws(()=>run('check',backup));
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});


test('a real CLI process and an API instance reopen the latest files inside the same write queue', {timeout:10000}, async()=>{
 const t=await temporary();
 const server=createApp({dataDirectory:t.directory,store:t.store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/library';
 let finishWrite;
 const release=new Promise(resolve=>{finishWrite=resolve;});
 try{
  const before=await fetch(url+'?delta=1&sync=').then(response=>response.json());
  const original=before.questions[0];
  const importFile=path.join(t.directory,'import.json');
  await fs.writeFile(importFile,JSON.stringify({...original,id:'cli-concurrent',question:'并发录题'}));
  const originalCheck=t.store.checkImages.bind(t.store);
  let notifyWriting;
  const writing=new Promise(resolve=>{notifyWriting=resolve;});
  t.store.checkImages=async question=>{
   notifyWriting();
   await release;
   return originalCheck(question);
  };
  const web=fetch(url,{
   method:'PATCH',headers:{'Content-Type':'application/json','X-Zhixu-Local':'1','If-Match':before.revision},
   body:JSON.stringify({question:{id:original.id,editVersion:original.editVersion,changes:{notes:'网页并发保存'}}})
  });
  await writing;
  const cli=promisify(execFile)(process.execPath,[fileURLToPath(new URL('../scripts/add-question.mjs',import.meta.url)),importFile],
   {env:{...process.env,ZHIXU_DATA_DIR:t.directory},timeout:9500});
  try{
   await new Promise((resolve,reject)=>{
    const deadline=Date.now()+4000;
    const poll=async()=>{
     try{
      const files=await fs.readdir(t.directory);
      if(files.some(file=>file.startsWith('.library-writer-')))return resolve();
      if(Date.now()>deadline)return reject(Error('录题进程没有进入共享写入队列'));
      setTimeout(poll,20);
     }catch(error){reject(error);}
    };
    void poll();
   });
  }finally{finishWrite();}
  await cli;
  assert.equal((await web).status,200);
  const after=await new LocalStore(t.directory).read();
  assert.equal(after.questions.find(q=>q.id===original.id).notes,'网页并发保存');
  assert.equal(after.questions.find(q=>q.id==='cli-concurrent').subject,original.subject);
  assert.equal(after.questions.length,before.questions.length+1);
 }finally{
  finishWrite();
  await new Promise(resolve=>server.close(resolve));
  await t.cleanup();
 }
});

test('per-question revisions allow unrelated changes and report the latest conflicting or deleted record',async()=>{
 const t=await temporary();
 const server=createApp({dataDirectory:t.directory,store:t.store});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/library';
 const save=(bank,question,changes)=>fetch(url,{
  method:'PATCH',headers:{'Content-Type':'application/json','X-Zhixu-Local':'1','If-Match':bank.revision,'X-Zhixu-Sync':bank.syncToken||''},
  body:JSON.stringify({question:{id:question.id,editVersion:question.editVersion,changes}})
 });
 try{
  const base=await fetch(url+'?delta=1&sync=').then(response=>response.json());
  const [first,second]=base.questions;
  assert.equal(first.subject,second.subject);
  await t.store.saveSettings({columns:base.settings.columns===1?2:1},base.revision);
  const edits=await Promise.all([
   save(base,first,{notes:'甲'}),save(base,second,{explanation:'乙'})
  ]);
  for(const response of edits){
   assert.equal(response.status,200);
   assert.equal((await response.json()).syncToken,null);
  }
  const stale=await save(base,first,{explanation:'草稿'});
  assert.equal(stale.status,409);
  const {conflict}=await stale.json();
  assert.equal(conflict.question.notes,'甲');
  assert.notEqual(conflict.question.editVersion,first.editVersion);
  const rebased=await save(base,conflict.question,{explanation:'草稿'});
  assert.equal(rebased.status,200);
  assert.equal((await rebased.json()).question.notes,'甲');
  const current=await t.store.read();
  assert.equal(current.questions.find(q=>q.id===second.id).explanation,'乙');
  assert.equal(current.questions.find(q=>q.id===first.id).explanation,'草稿');
  await t.store.save({...current,questions:current.questions.filter(q=>q.id!==first.id)},current.revision);
  const deleted=await save(base,first,{notes:'草稿'});
  assert.equal(deleted.status,409);
  assert.deepEqual((await deleted.json()).conflict,{question:null});
  const file=JSON.parse(await fs.readFile(t.store.subjectFile(second.subject),'utf8'));
  assert(!Object.hasOwn(file.questions[0],'editVersion'));
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await t.cleanup();
 }
});

test('asset-only changes sync versions and detailed errors without blocking the library',async()=>{
 const t=await temporary();
 try{
  const initial=await t.store.read();
  const question=initial.questions[0];
  const directory=path.join(t.directory,'assets',question.id);
  const file='diagram.png';
  const asset=path.join(directory,file);
  await fs.mkdir(directory,{recursive:true});
  // The existing local store validates presence and size; the browser decodes image content.
  await fs.writeFile(asset,'sample');
  await t.store.saveQuestion({id:question.id,changes:{images:[{file,alt:'题图'}]},editVersion:questionVersion(question)},initial.revision);
  const first=await t.store.readForSync('',{delta:true});
  const original=first.assets[question.id][file];
  assert.equal(typeof original,'string');
  assert.deepEqual(await t.store.readForSync(first.syncToken,{delta:true}),{unchanged:true});
  await fs.writeFile(asset,'updated sample');
  const changed=await t.store.readForSync(first.syncToken,{delta:true});
  assert.equal(changed.revision,first.revision);
  assert.deepEqual(changed.subjects,{});
  assert.notEqual(changed.assetChanges[question.id][file],original);
  assert.deepEqual(changed.imageIssues,[]);
  await fs.rm(asset);
  const missing=await t.store.readForSync(changed.syncToken,{delta:true});
  assert.equal(missing.revision,first.revision);
  assert.deepEqual(missing.assetChanges,{[question.id]:{[file]:null}});
  assert.deepEqual(missing.imageIssues,[{id:question.id,file}]);
  await assert.rejects(t.store.read(),{status:422});
  await fs.writeFile(asset,'restored sample');
  const recovered=await t.store.readForSync(missing.syncToken,{delta:true});
  assert.notEqual(recovered.assetChanges[question.id][file],null);
  assert.deepEqual(recovered.imageIssues,[]);
  assert.equal((await t.store.read()).revision,first.revision);

  // A tab that saw an earlier image version cannot skip its own next sync
  // just because a different tab has already read the updated image.
  const saved=await t.store.saveSettings({columns:first.settings.columns===1?2:1},first.revision,first.syncToken);
  assert.equal(saved.syncToken,null);
 }finally{await t.cleanup();}
});

test('reopens and completes an interrupted cross-subject move',async()=>{
 const t=await temporary();
 try{
  const before=await t.store.read();
  const original=before.questions.find(q=>q.subject==='chemistry');
  const topic=before.questions.find(q=>q.subject==='biology').topic;
  const child=`
   import fs from 'node:fs/promises';
   import {LocalStore} from './lib/store.mjs';
   const store=new LocalStore(process.env.ZHIXU_TEST_DIRECTORY);
   const rename=fs.rename.bind(fs);
   fs.rename=async (source,target)=>{
    await rename(source,target);
    if(target===store.subjectFile('chemistry'))process.exit(88);
   };
   const before=await store.read();
   await store.saveQuestion({id:${JSON.stringify(original.id)},changes:{subject:'biology',topic:${JSON.stringify(topic)}}},before.revision);
  `;
  assert.throws(()=>execFileSync(process.execPath,['--input-type=module','-e',child],{
   cwd:fileURLToPath(new URL('../',import.meta.url)),
   env:{...process.env,ZHIXU_TEST_DIRECTORY:t.directory},stdio:'pipe'
  }),{status:88});
  const reopened=new LocalStore(t.directory);
  const recovered=await reopened.read();
  assert.equal(recovered.questions.length,before.questions.length);
  assert.equal(recovered.questions.find(q=>q.id===original.id).subject,'biology');
  await assert.rejects(fs.access(path.join(t.directory,'.library-transaction.json')),{code:'ENOENT'});
  assert.equal((await reopened.read()).revision,recovered.revision);
 }finally{await t.cleanup();}
});

test('CLI patch rejects a stale preview version and preserves untouched fields',async()=>{
 const t=await temporary();
 try{
  const before=await t.store.read();
  const original=before.questions[0];
  const file=path.join(t.directory,'patch.json');
  const run=(...flags)=>execFileSync(process.execPath,[
   fileURLToPath(new URL('../scripts/add-question.mjs',import.meta.url)),file,'--patch',...flags
  ],{env:{...process.env,ZHIXU_DATA_DIR:t.directory},encoding:'utf8',stdio:'pipe'});
  await fs.writeFile(file,JSON.stringify({id:original.id,notes:'新备注'}));
  const [preview]=JSON.parse(run('--dry-run'));
  assert.equal((await t.store.read()).revision,before.revision);
  const edited=await t.store.saveQuestion({id:original.id,changes:{explanation:'网页修改'}},before.revision);
  await fs.writeFile(file,JSON.stringify({id:original.id,notes:'新备注',editVersion:preview.editVersion}));
  assert.throws(()=>run(),/有新版本/);
  assert.equal((await t.store.read()).revision,edited.revision);
  await fs.writeFile(file,JSON.stringify({id:original.id,notes:'新备注',editVersion:edited.question.editVersion}));
  run();
  const saved=(await t.store.read()).questions.find(q=>q.id===original.id);
  assert.equal(saved.notes,'新备注');
  assert.equal(saved.explanation,'网页修改');
 }finally{await t.cleanup();}
});
