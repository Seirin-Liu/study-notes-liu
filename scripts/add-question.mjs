import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {Schema, formulaErrors} from '../lib/formula-engine.mjs';
import {resolveDataDirectory} from '../lib/data-directory.mjs';
import {LocalStore, applyQuestionPatch, questionVersion} from '../lib/store.mjs';
try{
 const args=process.argv.slice(2);
 const patch=args.includes('--patch');
 const preview=args.includes('--dry-run');
 if(args.some(arg=>arg.startsWith('--')&&!['--patch','--replace','--dry-run'].includes(arg)))throw Error('存在未知参数。');
 if(preview&&!patch)throw Error('--dry-run 请与 --patch 一起使用。');
 if(patch&&args.includes('--replace'))throw Error('请选择一种更新方式：--patch 或 --replace。');
 const filename=args.find(x=>!x.startsWith('--'));if(!filename)throw Error('用法：node scripts/add-question.mjs 题目.json [--replace | --patch] [--dry-run]。');
 const source=JSON.parse(await fs.readFile(path.resolve(filename),'utf8'));const input=Array.isArray(source)?source:Array.isArray(source.questions)?source.questions:[source];
 const store=new LocalStore(resolveDataDirectory());
 const report=[];
 const prepare=before=>{
  const questions=[...before.questions];const seen=new Set();
  for(const item of input){
   if(!item||typeof item!=='object'||Array.isArray(item))throw Error('每条输入必须是 JSON 对象。');
   if(patch){
    const {id,editVersion,...fields}=item;
    if(typeof id!=='string'||!id)throw Error('局部更新必须提供已有题目的 id。');
    if(seen.has(id))throw Error('导入文件含有重复 id：'+id);
    seen.add(id);
    const index=questions.findIndex(question=>question.id===id);
    const original=questions[index];
    const updated=applyQuestionPatch(original,{id,changes:fields,editVersion});
    if(updated!==original){
     questions[index]=updated;
     const changes=Object.fromEntries(Object.keys(updated)
      .filter(key=>key!=='updatedAt'&&JSON.stringify(original[key])!==JSON.stringify(updated[key]))
      .map(key=>[key,{before:original[key]??null,after:updated[key]??null}]));
     report.push({id,editVersion:questionVersion(original),changes});
    }
    continue;
   }
   const q={...item,id:item.id||randomUUID(),updatedAt:new Date().toISOString()};
   if(seen.has(q.id))throw Error('导入文件含有重复 id：'+q.id);
   seen.add(q.id);
   const index=questions.findIndex(question=>question.id===q.id);
   if(index===-1){
    questions.unshift(q);
    continue;
   }

   if(!args.includes('--replace'))throw Error('id 已存在：'+q.id+'。更新此题请使用 --replace。');
   const original=questions[index];
   q.createdAt=original.createdAt;
   if(q.kind===undefined)q.kind=original.kind;
   if(q.originalNumber===undefined)q.originalNumber=original.originalNumber||Schema.originalNumber(q);
   if(q.source===undefined)q.source=original.source||Schema.questionSource(q);
   if(q.vocabularyProcessed===undefined)q.vocabularyProcessed=original.vocabularyProcessed;
   questions[index]=q;
  }
  return {questions,settings:before.settings};
 };
 if(preview){
  const {questions}=prepare(await store.read({inspect:false}));
  for(const {id} of report){
   const question=questions.find(q=>q.id===id);
   await store.checkImages(question);
   const issues=formulaErrors(question);
   if(issues.length)throw Error(id+'：'+issues[0].message);
  }
  console.log(JSON.stringify(report,null,2));
 }else{
  await store.importQuestions(prepare);
  if(patch)console.log('已更新 '+report.length+' 道题。');
  else console.log('已写入 '+input.length+' 道题：'+store.subjectDirectory+'。浏览器将在约 2 秒内自动同步。');
 }
}catch(e){console.error(e.message);process.exitCode=1;}
