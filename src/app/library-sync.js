import { shallowReactive } from 'vue';
import { workspace, toast } from './00-core.js';
import { NoteSchema } from './browser-services.js';

export const libraryConnection=shallowReactive({
  status:'本地文件题库',
  message:'',
  reviewRevision:null,
  refreshCount:0
});

let syncToken='';
let pollRequest;
let assetReport={};
let imageIssues=[];

function applyLibrary(data, baseSyncToken) {
  let questions=data.questions;
  if(data.delta){
    if(data.baseSyncToken!==baseSyncToken)return false;
    const current=workspace.state.questions;
    if(Object.keys(data.subjects).length){
      const previous=new Map(NoteSchema.subjects.map(subject=>[subject,[]]));
      for(const question of current)previous.get(question.subject).push(question);
      questions=NoteSchema.subjects.flatMap(subject=>data.subjects[subject]??previous.get(subject));
    }else questions=current;
  }
  if(!Array.isArray(questions))return false;
  if(!data.delta){
    assetReport=data.assets||{};
    imageIssues=data.imageIssues||[];
  }else if(data.assetChanges){
    assetReport={...assetReport};
    for(const [id,images] of Object.entries(data.assetChanges)){
      if(images===null)delete assetReport[id];
      else assetReport[id]=images;
    }
    imageIssues=data.imageIssues||[];
  }
  if(workspace.revision!==data.revision||!data.delta||data.assetChanges){
    workspace.state={
      version:2,questions:questions.map(withAssets),
      settings:data.settings??workspace.state.settings
    };
    workspace.revision=data.revision;
    libraryConnection.refreshCount++;
  }
  syncToken=data.syncToken||'';
  workspace.ready=true;
  setFormulaIssues(data.formulaIssues||[]);
  return true;
}

function withAssets(question) {
  const assetVersions=Object.hasOwn(assetReport,question.id)?assetReport[question.id]:undefined;
  return JSON.stringify(question.assetVersions)===JSON.stringify(assetVersions)
    ?question:{...question,assetVersions};
}

function setFormulaIssues(formulaIssues) {
  const first=imageIssues[0];
  const images=first
    ?'题图缺失或超过 10 MB：'+first.id+' / '+first.file+(imageIssues.length>1?'（共 '+imageIssues.length+' 张）':'')+'。'
    :'';
  libraryConnection.message=images+(formulaIssues.length?'有 '+formulaIssues.length+' 处公式语法待修正。请编辑标红的公式。':'');
}

async function poll(signal) {
  if(pollRequest||workspace.saving||signal.aborted)return;
  const request=new AbortController();
  const abort=()=>request.abort();
  const timeout=setTimeout(abort,10000);
  signal.addEventListener('abort',abort,{once:true});
  pollRequest=request;
  const revision=workspace.revision;
  const baseSyncToken=syncToken;
  try{
    const url='/api/library?delta=1&sync='+encodeURIComponent(baseSyncToken);
    const response=await fetch(url,{cache:'no-store',signal:request.signal});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'无法读取本地题库');
    if(signal.aborted||workspace.revision!==revision||syncToken!==baseSyncToken||workspace.saving)return;
    if(!data.unchanged&&!applyLibrary(data,baseSyncToken)){
      syncToken='';
      return;
    }
    libraryConnection.status='已连接本地文件';
    libraryConnection.reviewRevision=response.headers.get('X-Zhixu-Review-Revision');
  }catch(error){
    if(signal.aborted||workspace.revision!==revision||syncToken!==baseSyncToken||workspace.saving)return;
    syncToken='';
    libraryConnection.status='本地文件连接异常';
    libraryConnection.message=error.message+'。请检查本地服务和题库目录。';
  }finally{
    clearTimeout(timeout);
    signal.removeEventListener('abort',abort);
    if(pollRequest===request)pollRequest=null;
  }
}

export function startLibrarySync(signal) {
  let timer;
  const schedule=async()=>{
    clearTimeout(timer);
    if(signal.aborted||document.hidden)return;
    await poll(signal);
    clearTimeout(timer);
    if(!signal.aborted&&!document.hidden)timer=setTimeout(schedule,2000);
  };
  document.addEventListener('visibilitychange',schedule,{signal});
  window.addEventListener('pageshow',schedule,{signal});
  signal.addEventListener('abort',()=>{
    clearTimeout(timer);
    pollRequest=null;
  },{once:true});
  void schedule();
}

export async function commit(next, expectedRevision=workspace.revision, options={}) {
  if(!workspace.ready||workspace.saving){
    toast('请等待本地题库连接或当前保存完成。');
    return false;
  }
  workspace.saving=true;
  try{
    const partial=options.mastery||options.question||options.settings;
    const response=await fetch('/api/library',{
      method:partial?'PATCH':'PUT',
      headers:{'Content-Type':'application/json','X-Zhixu-Local':'1','If-Match':expectedRevision,'X-Zhixu-Sync':syncToken},
      body:JSON.stringify(partial?next:{version:2,questions:next.questions,settings:next.settings})
    });
    const data=await response.json();
    if(!response.ok){
      if(response.status===409&&data.conflict&&options.onConflict){
        options.onConflict(data.conflict);
        return false;
      }
      throw Error(data.error);
    }
    if(options.mastery){
      const updates=new Map(data.updates.map(update=>[update.id,update]));
      workspace.state={...workspace.state,questions:workspace.state.questions.map(question=>
        updates.has(question.id)?{...question,...updates.get(question.id)}:question)};
    }else if(options.question){
      const saved=withAssets(data.question);
      const original=workspace.state.questions.find(question=>question.id===saved.id);
      const questions=workspace.state.questions.map(question=>question.id===saved.id?saved:question);
      workspace.state={...workspace.state,questions:original?.subject===saved.subject?questions:
        NoteSchema.subjects.flatMap(subject=>questions.filter(question=>question.subject===subject))};
    }else if(options.settings){
      workspace.state={...workspace.state,settings:data.settings};
    }else{
      workspace.state={version:2,questions:data.questions.map(withAssets),settings:data.settings};
    }
    // Without a sync token, the response confirms only the patched fields.
    // Keep the old library revision until polling has refreshed the local copy.
    if(!partial||data.syncToken)workspace.revision=data.revision;
    syncToken=data.syncToken||'';
    if(data.formulaIssues)setFormulaIssues(data.formulaIssues);
    libraryConnection.status='已连接本地文件';
    return true;
  }catch(error){
    options.onError?.(error.message);
    if(!options.silent)toast(error.message);
    return false;
  }finally{
    workspace.saving=false;
  }
}

export function commitMastery(ids,mastered) {
  return commit({ids,mastered},workspace.revision,{mastery:true});
}
