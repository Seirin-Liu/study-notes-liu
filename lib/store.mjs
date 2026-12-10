import {commitTransaction, hasPendingTransaction, recoverTransaction} from './library-transaction.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {demoFile} from './data-directory.mjs';
import {Schema,formulaErrors} from './formula-engine.mjs';
import {libraryIsIdle, waitForLibraryWriter, withLibraryWriter} from './library-lock.mjs';

const digest=s=>createHash('sha256').update(s).digest('hex');
const stampFor=stat=>[stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
export const questionVersion=question=>digest(JSON.stringify(question));
const clientQuestion=question=>({...question,editVersion:questionVersion(question)});
const libraryRevision=(questions,settings)=>digest(JSON.stringify({version:2,questions,settings}));
// Review-state fields: they change often but never alter question content.
const STATE_FIELDS=['mastered','updatedAt'];
const SNAPSHOT_WINDOW_MS=10*60*1000;
const contentKey=questions=>JSON.stringify(questions.map(q=>{const copy={...q};for(const field of STATE_FIELDS)delete copy[field];return copy;}));
// True when two libraries hold the same questions with the same content and
// differ only by review state.
export const isStateOnlyChange=(a,b)=>a.length===b.length&&contentKey(a)===contentKey(b);
const subjects=Schema.subjects;
const editableQuestionFields=new Set(['subject','topic','kind','question','answer','answerType','options','explanation','notes','source','originalNumber','images','mastered','demo','equation','equationPlain','vocabularyProcessed']);
const printSettingFields=new Set(Object.keys(Schema.settings()));
const invalidPatch=message=>Object.assign(Error(message),{status:422});
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const validPrintQuestionIds=ids=>Array.isArray(ids)&&ids.length>0&&ids.length<=3000&&
  ids.every(id=>typeof id==='string'&&/^[-a-zA-Z0-9_]{1,80}$/.test(id))&&new Set(ids).size===ids.length;

export function applyQuestionPatch(original,{id,changes,editVersion},{legacyVersionMatches=true}={}){
    if(typeof id!=='string'||!isRecord(changes)||Object.keys(changes).some(key=>!editableQuestionFields.has(key))||
      (editVersion!==undefined&&(typeof editVersion!=='string'||!/^[a-f0-9]{64}$/.test(editVersion)))||
      (Object.hasOwn(changes,'demo')&&typeof changes.demo!=='boolean')){
      throw invalidPatch('请提供题目 ID 和可编辑的变动字段。');
    }
  if(!original||(editVersion!==undefined?editVersion!==questionVersion(original):!legacyVersionMatches)){
    const conflict={question:original?clientQuestion(original):null};
    throw Object.assign(Error(original?'这道题有新版本，请核对改动。':'这道题已被删除。'),{status:409,conflict});
  }
  const updated={...original,...changes};
  const errors=Schema.errors(updated);
  if(errors.length)throw invalidPatch('题目 '+id+'：'+errors.join('；'));
  const normalized=Schema.normalize(updated);
  if(questionVersion(normalized)===questionVersion(original))return original;
  return {...normalized,updatedAt:new Date().toISOString()};
}

export class LocalStore {
  constructor(directory){this.directory=directory;this.file=path.join(directory,'questions.json');this.subjectDirectory=path.join(directory,'subjects');this.settingsFile=path.join(directory,'settings.json');this.marker=path.join(directory,'storage-v1.json');this.queue=Promise.resolve();this.subjectCache=new Map();this.syncHistory=new Map();}
  subjectFile(subject){return path.join(this.subjectDirectory,subject+'.json');}
  printHistoryDirectory(subject){
    if(!subjects.includes(subject))throw invalidPatch('请选择有效的打印记录学科。');
    return path.join(this.directory,'print-history',subject);
  }
  async readPrintHistory(subject){
    const directory=this.printHistoryDirectory(subject);
    const entries=await fs.readdir(directory,{withFileTypes:true}).catch(error=>{
      if(error.code==='ENOENT')return [];
      throw error;
    });
    const records=[];
    for(const entry of entries){
      if(!entry.isFile()||!entry.name.endsWith('.json'))continue;
      const record=await fs.readFile(path.join(directory,entry.name),'utf8').then(JSON.parse).catch(error=>{
        if(error.code==='ENOENT')return undefined;
        throw invalidPatch('打印记录文件无法读取。');
      });
      if(record===undefined)continue;
      if(!isRecord(record)||record.subject!==subject||record.id+'.json'!==entry.name||
        typeof record.createdAt!=='string'||!Number.isFinite(Date.parse(record.createdAt))||
        !validPrintQuestionIds(record.questionIds)){
        throw invalidPatch('打印记录文件的格式不正确。');
      }
      records.push(record);
    }
    return records.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||b.id.localeCompare(a.id));
  }
  async deletePrintRecord(subject,id){
    const directory=this.printHistoryDirectory(subject);
    if(typeof id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)){
      throw invalidPatch('打印记录编号不正确。');
    }
    await fs.unlink(path.join(directory,id+'.json')).catch(error=>{
      if(error.code!=='ENOENT')throw error;
    });
  }
  async savePrintRecord(input){
    const {subject,questionIds}=input??{};
    const directory=this.printHistoryDirectory(subject);
    if(!validPrintQuestionIds(questionIds))throw invalidPatch('请提供不重复的打印题目 ID，最多 3000 道。');
    const record={id:randomUUID(),subject,createdAt:new Date().toISOString(),questionIds:[...questionIds]};
    const target=path.join(directory,record.id+'.json');
    const temporary=target+'.tmp';
    await fs.mkdir(directory,{recursive:true});
    try{
      await fs.writeFile(temporary,JSON.stringify(record)+'\n',{flag:'wx'});
      await fs.rename(temporary,target);
    }finally{
      await fs.rm(temporary,{force:true});
    }
    return record;
  }
  async imageState(question) {
    const base=path.resolve(this.directory,'assets',question.id);
    return Object.fromEntries(await Promise.all((question.images||[]).map(async image=>{
      const filename=path.resolve(base,image.file);
      if(!filename.startsWith(base+path.sep))throw invalidPatch('题图路径不可访问。');
      const stat=await fs.stat(filename,{bigint:true}).catch(error=>{
        if(error.code==='ENOENT'||error.code==='ENOTDIR')return null;
        throw error;
      });
      return [image.file,stat?.isFile()&&stat.size<=10n*1024n*1024n?digest(stampFor(stat)).slice(0,16):null];
    })));
  }
  async checkImages(question) {
    const images=await this.imageState(question);
    const failed=Object.keys(images).find(file=>images[file]===null);
    if(failed)throw invalidPatch(question.id+' 缺少题图或文件超过 10 MB：'+failed);
  }
  async libraryImages(questions) {
    const records=questions.filter(question=>question.images.length);
    const entries=await Promise.all(records.map(async question=>[question.id,await this.imageState(question)]));
    const assets=Object.fromEntries(entries);
    return {assets,imageIssues:entries.flatMap(([id,images])=>
      Object.keys(images).filter(file=>images[file]===null).map(file=>({id,file})))};
  }
  async migrate(){
    let source=this.file;
    let legacy;
    try{
      const original=await fs.readFile(this.file,'utf8').catch(async error=>{
        if(error.code!=='ENOENT')throw error;
        const existing=await fs.readdir(this.directory).catch(err=>{
          if(err.code==='ENOENT')return [];
          throw err;
        });
        if(existing.some(name=>['subjects','settings.json','assets','history','history-archive','review-history','print-history'].includes(name)))throw error;
        source=demoFile;
        return fs.readFile(source,'utf8');
      });
      legacy=JSON.parse(original);
    }catch{
      throw invalidPatch('无法读取旧版 questions.json，或数据目录不完整。请检查题库目录。');
    }
    if(!legacy||![1,2].includes(legacy.version)||!Array.isArray(legacy.questions)||legacy.questions.length>3000){
      throw invalidPatch('题库格式不正确，需 version: 2 和 questions 数组（最多 3000 题）。');
    }
    await fs.mkdir(this.subjectDirectory,{recursive:true});
    for(const subject of subjects){
      const questions=legacy.questions.filter(q=>q.subject===subject).map(Schema.normalize);
      await fs.writeFile(this.subjectFile(subject),JSON.stringify({version:2,subject,questions},null,2)+'\n',{flag:'wx'}).catch(error=>{
        if(error.code==='EEXIST')throw invalidPatch('学科分文件已存在但迁移标记缺失，请先检查 subjects 目录。');
        throw error;
      });
    }
    await fs.writeFile(this.settingsFile,JSON.stringify(Schema.settings(legacy.settings),null,2)+'\n',{flag:'wx'});
    await fs.writeFile(this.marker,JSON.stringify({version:1,source:path.basename(source),migratedAt:new Date().toISOString()},null,2)+'\n',{flag:'wx'});
  }
  async ensureSplit(){
    if(!this.initializing){
      this.initializing=fs.access(this.marker).catch(error=>{
        if(error.code!=='ENOENT')throw error;
        return withLibraryWriter(this.directory,async()=>{
          try{await fs.access(this.marker);}
          catch(error){if(error.code!=='ENOENT')throw error;await this.migrate();}
        });
      }).finally(()=>{this.initializing=null;});
    }
    return this.initializing;
  }
  async fileState(){
    const files=[this.marker,this.settingsFile,...subjects.map(subject=>this.subjectFile(subject))];
    const stats=await Promise.all(files.map(file=>fs.stat(file,{bigint:true}))).catch(()=>null);
    if(!stats)return null;
    const stamps=stats.map(stampFor);
    return {stamps,token:digest(stamps.join('|'))};
  }
  recoverPendingWrite(){
    return recoverTransaction(this.directory,[this.settingsFile,...subjects.map(subject=>this.subjectFile(subject))]);
  }

  async readStable(options={},observed=null){
    await this.ensureSplit();
    const {writing=false,inspect=true,imageMode=inspect?'strict':'skip'}=options;
    for(let attempt=0;attempt<3;attempt++){
      if(!writing&&!await libraryIsIdle(this.directory)){
        await waitForLibraryWriter(this.directory);
        observed=null;
      }
      if(!writing&&await hasPendingTransaction(this.directory)){
        await withLibraryWriter(this.directory,()=>this.recoverPendingWrite());
        observed=null;
      }
      const before=observed||await this.fileState();
      const cached=imageMode==='report'&&inspect&&this.validatedSync?.fileToken===before?.token
        ?this.validatedSync:null;
      let library, images;
      try{
        library=cached||await this.readFiles({inspect,stamps:before?.stamps});
        if(imageMode!=='skip')images=await this.libraryImages(library.questions);
        if(imageMode==='strict'&&images.imageIssues.length){
          const {id,file}=images.imageIssues[0];
          throw invalidPatch(id+' 缺少题图或文件超过 10 MB：'+file);
        }
      }catch(error){
        const after=await this.fileState();
        if(before?.token===after?.token&&(writing||await libraryIsIdle(this.directory)&&!await hasPendingTransaction(this.directory)))throw error;
        observed=null;
        continue;
      }
      const after=await this.fileState();
      if(before&&before.token===after?.token&&(writing||await libraryIsIdle(this.directory)&&!await hasPendingTransaction(this.directory))){
        const {assets,imageIssues}=images||{};
        const syncToken=assets?digest(after.token+'|'+JSON.stringify(assets)):null;
        const {questions,settings,revision,formulaIssues}=library;
        return {version:2,questions,settings,revision,formulaIssues,
          fileToken:after.token,stamps:after.stamps,syncToken,assets,imageIssues};
      }
      observed=null;
    }
    throw Object.assign(Error('题库文件正在更新，请稍后重试。'),{status:409});
  }
  rememberSync(library){
    this.validatedSync=library;
    const {syncToken,stamps,assets}=library;
    this.syncHistory.delete(syncToken);
    this.syncHistory.set(syncToken,{stamps,assets});
    if(this.syncHistory.size>64)this.syncHistory.delete(this.syncHistory.keys().next().value);
  }
  async readForSync(previousToken,{delta=false}={}){
    await this.queue;
    const library=await this.readStable({imageMode:'report'});
    const previous=this.syncHistory.get(previousToken);
    this.rememberSync(library);
    const {questions,settings,revision,formulaIssues,syncToken,stamps,assets,imageIssues}=library;
    if(syncToken===previousToken&&(delta||!imageIssues.length))return {unchanged:true};
    const response={version:2,revision,formulaIssues,syncToken};
    if(!delta){
      if(imageIssues.length){
        const {id,file}=imageIssues[0];
        throw invalidPatch(id+' 缺少题图或文件超过 10 MB：'+file);
      }
      return {...response,questions,settings};
    }
    if(!previous||previous.stamps[0]!==stamps[0]){
      return {...response,questions:questions.map(clientQuestion),settings,assets,imageIssues};
    }
    const changedSubjects=subjects.filter((_,index)=>previous.stamps[index+2]!==stamps[index+2]);
    const assetChanges=Object.fromEntries([...new Set([...Object.keys(previous.assets),...Object.keys(assets)])]
      .filter(id=>JSON.stringify(previous.assets[id])!==JSON.stringify(assets[id]))
      .map(id=>[id,assets[id]??null]));
    return {
      ...response,delta:true,baseSyncToken:previousToken,
      subjects:Object.fromEntries(changedSubjects.map(subject=>[subject,questions.filter(q=>q.subject===subject).map(clientQuestion)])),
      ...(Object.keys(assetChanges).length?{assetChanges,imageIssues}:{}),
      ...(previous.stamps[1]!==stamps[1]?{settings}:{})
    };
  }
  async confirmSavedSync(library,formulaIssues,base){
    if(!formulaIssues)return {...library,syncToken:null};
    const persisted=await this.readStable({inspect:false,imageMode:'report',writing:true}).catch(()=>null);
    if(persisted?.revision!==library.revision)return {...library,syncToken:null};
    this.rememberSync({...persisted,formulaIssues});
    const syncToken=base&&JSON.stringify(base.assets)===JSON.stringify(persisted.assets)?persisted.syncToken:null;
    return {...library,syncToken,formulaIssues};
  }
  async read(options){
    const {version,questions,settings,revision,formulaIssues}=await this.readStable(options);
    return {version,questions,settings,revision,formulaIssues};
  }
  async readSubject(subject,stamp,inspect){
    const cached=stamp&&this.subjectCache.get(subject);
    let entry=cached?.stamp===stamp?cached:null;
    if(!entry){
      let parsed;
      try{parsed=JSON.parse(await fs.readFile(this.subjectFile(subject),'utf8'));}
      catch{throw invalidPatch('subjects/'+subject+'.json 不是有效 JSON。');}
      if(!parsed||parsed.version!==2||parsed.subject!==subject||!Array.isArray(parsed.questions)){
        throw invalidPatch(subject+' 学科题库格式不正确。');
      }
      const questions=parsed.questions.map(q=>{
        const errors=Schema.errors(q);
        if(q?.subject!==subject)errors.push('题目学科与分文件不一致');
        if(errors.length)throw invalidPatch((q?.id||'未知题目')+'：'+errors.join('；'));
        return Schema.normalize(q);
      });
      entry={stamp,questions};
      if(stamp)this.subjectCache.set(subject,entry);
    }
    if(inspect)entry.formulaIssues??=entry.questions.flatMap(formulaErrors);
    return entry;
  }
  async readFiles({inspect=true,stamps}={}){
    const questions=[];
    const ids=new Set();
    const formulaIssues=[];
    const entries=await Promise.all(subjects.map((subject,index)=>this.readSubject(subject,stamps?.[index+2],inspect)));
    for(const entry of entries){
      for(const question of entry.questions){
        if(ids.has(question.id))throw invalidPatch(question.id+'：题目 id 重复');
        ids.add(question.id);
        questions.push(question);
      }
      if(inspect)formulaIssues.push(...entry.formulaIssues);
    }
    let settings;
    try{settings=Schema.settings(JSON.parse(await fs.readFile(this.settingsFile,'utf8')));}
    catch{throw invalidPatch('settings.json 不是有效 JSON。');}
    return {version:2,questions,settings,revision:libraryRevision(questions,settings),formulaIssues};
  }
  // Snapshot policy: content edits always keep the previous library; a save that
  // only flips mastered/updatedAt reuses the snapshot taken minutes ago, so
  // toggling review state never piles up near-identical copies.
  async writeSnapshot(history,before,next){
    const changed=JSON.stringify(before.questions)!==JSON.stringify(next.questions);
    if(!changed)return null;
    const files=await fs.readdir(history).catch(()=>[]);
    let latest=null;
    for(const file of files){if(!file.endsWith('.json'))continue;const m=file.match(/^(\d{10,})-/);if(!m)continue;if(!latest||Number(m[1])>latest.time)latest={file,time:Number(m[1])};}
    if(latest&&isStateOnlyChange(before.questions,next.questions)){
      const recent=await fs.readFile(path.join(history,latest.file),'utf8').then(JSON.parse).catch(()=>null);
      if(recent&&isStateOnlyChange(recent.questions,before.questions)&&Date.now()-latest.time<SNAPSHOT_WINDOW_MS)return null;
    }
    const target=path.join(history,Date.now()+'-'+randomUUID()+'.json');
    await fs.writeFile(target,JSON.stringify({version:2,questions:before.questions,settings:before.settings},null,2)+'\n',{flag:'wx'});
    return target;
  }
  save(payload,expectedRevision,clientSyncToken){
    return this.saveWith(()=>payload,expectedRevision,{clientSyncToken});
  }
  importQuestions(makePayload){
    return this.saveWith(makePayload,undefined,{checkRevision:false,importing:true});
  }
  async saveMastery({ids,mastered}={},expectedRevision,clientSyncToken){
    if(!Array.isArray(ids)||!ids.length||ids.length>3000||ids.some(id=>typeof id!=='string')||typeof mastered!=='boolean'){
      throw Object.assign(Error('请提供要标记的题目 ID 和掌握状态。'),{status:422});
    }
    const targets=new Set(ids);
    const result=await this.saveWith(before=>{
      const matches=before.questions.filter(question=>targets.has(question.id));
      if(matches.length!==targets.size)throw Object.assign(Error('部分题目已不存在，请同步后重试。'),{status:422});
      const updatedAt=new Date().toISOString();
      return {...before,questions:before.questions.map(question=>targets.has(question.id)&&!!question.mastered!==mastered?{...question,mastered,updatedAt}:question)};
    },expectedRevision,{partial:true,clientSyncToken});
    return {revision:result.revision,syncToken:result.syncToken,formulaIssues:result.formulaIssues,updates:result.questions.filter(question=>targets.has(question.id)).map(question=>({id:question.id,mastered:question.mastered,updatedAt:question.updatedAt,editVersion:questionVersion(question)}))};
  }
  async saveQuestion({id,changes,editVersion}={},expectedRevision,clientSyncToken){
    const result=await this.saveWith(before=>{
      const original=before.questions.find(question=>question.id===id);
      const updated=applyQuestionPatch(original,{id,changes,editVersion},
        {legacyVersionMatches:expectedRevision===before.revision});
      if(updated===original)return before;
      return {...before,questions:before.questions.map(question=>question===original?updated:question)};
    },expectedRevision,{partial:true,checkRevision:false,clientSyncToken});
    return {revision:result.revision,syncToken:result.syncToken,formulaIssues:result.formulaIssues,question:clientQuestion(result.questions.find(question=>question.id===id))};
  }
  async saveSettings(changes,expectedRevision,clientSyncToken){
    if(!isRecord(changes)||Object.keys(changes).some(key=>!printSettingFields.has(key))){
      throw invalidPatch('请提供可修改的打印设置。');
    }
    const result=await this.saveWith(before=>{
      const settings={...before.settings,...changes};
      const normalized=Schema.settings(settings);
      if(Object.keys(changes).some(key=>changes[key]!==normalized[key])){
        throw invalidPatch('打印设置的值不正确。');
      }
      return {...before,settings:normalized};
    },expectedRevision,{partial:true,clientSyncToken});
    return {revision:result.revision,syncToken:result.syncToken,formulaIssues:result.formulaIssues,settings:result.settings};
  }
  saveWith(makePayload,expectedRevision,{partial=false,checkRevision=true,importing=false,clientSyncToken}={}){
    const task=this.queue.then(async()=>{
      await this.ensureSplit();
      return withLibraryWriter(this.directory,async()=>{
        await this.recoverPendingWrite();
        const readOptions={inspect:!partial&&!importing,writing:true};
        const before=await this.readStable(readOptions);
        const base=before.fileToken===this.validatedSync?.fileToken?this.validatedSync:null;
        const previousIssues=partial?base?.formulaIssues:null;
        const matchingBase=expectedRevision===before.revision&&
          (clientSyncToken===undefined||clientSyncToken===base?.syncToken)?base:null;
        if(checkRevision&&expectedRevision!==before.revision)throw Object.assign(Error('题库已被其他窗口或 Codex 更新。请先同步本地文件，再保存。'),{status:409});
        const payload=makePayload(before);
        if(!Array.isArray(payload?.questions)||payload.questions.length>3000)throw invalidPatch('题库格式不正确或超过 3000 题。');

        const changedSubjects=new Set();
        const unchangedRecords=importing?new Set(before.questions):null;
        const recordsToCheck=partial?payload.questions.filter((question,index)=>{
          const original=before.questions[index];
          if(question===original)return false;
          changedSubjects.add(original.subject);
          changedSubjects.add(question.subject);
          return true;
        }):importing?payload.questions.filter(question=>!unchangedRecords.has(question)):payload.questions;
        const seen=new Set(importing?payload.questions.filter(question=>unchangedRecords.has(question)).map(question=>question.id):[]);
        for(const q of recordsToCheck){
          const errors=Schema.errors(q);
          if(seen.has(q.id))errors.push('id 重复');
          seen.add(q.id);
          if(errors.length)throw invalidPatch('题目 '+(q?.id||'未知')+'：'+errors.join('；'));
          await this.checkImages(q);
          const formula=formulaErrors(q);
          if(formula.length)throw invalidPatch(Schema.topicName(q.subject,q.topic)+' 公式语法错误：'+formula[0].message);
        }
        const next={version:2,questions:payload.questions.map(Schema.normalize),settings:Schema.settings(payload.settings)};
        const files=[];
        for(const subject of subjects){
          if(partial&&!changedSubjects.has(subject))continue;
          const questions=next.questions.filter(q=>q.subject===subject);
          if(!partial&&JSON.stringify(questions)===JSON.stringify(before.questions.filter(q=>q.subject===subject)))continue;
          files.push([this.subjectFile(subject),JSON.stringify({version:2,subject,questions},null,2)+'\n']);
        }
        if(JSON.stringify(next.settings)!==JSON.stringify(before.settings)){
          files.push([this.settingsFile,JSON.stringify(next.settings,null,2)+'\n']);
        }
        if(!files.length){
          const {version,questions,settings,revision}=before;
          return this.confirmSavedSync({version,questions,settings,revision},
            previousIssues??(!partial&&!importing?before.formulaIssues:undefined),matchingBase);
        }
        if(!partial||changedSubjects.size){
          const history=path.join(this.directory,'history');
          await fs.mkdir(history,{recursive:true});
          await this.writeSnapshot(history,before,next);
        }
        const current=await this.readStable(readOptions);
        if(current.revision!==before.revision)throw Object.assign(Error('写入期间本地文件发生变化，已停止保存，请同步后重试。'),{status:409});
        await commitTransaction(this.directory,files);
        const orderedQuestions=subjects.flatMap(subject=>next.questions.filter(question=>question.subject===subject));
        const revision=libraryRevision(orderedQuestions,next.settings);
        const checkedIds=new Set(recordsToCheck.map(question=>question.id));
        const issues=importing?undefined:partial?previousIssues?.filter(issue=>!checkedIds.has(issue.id)):[];
        return this.confirmSavedSync({...next,questions:orderedQuestions,revision,formulaIssues:issues},issues,matchingBase);
      });
    });this.queue=task.catch(()=>{});return task;
  }
}
