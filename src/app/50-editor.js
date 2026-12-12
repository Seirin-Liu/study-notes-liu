// 编辑面板：打开、保存、草稿、化学核查与打印设置同步。
import { router } from "../router.js";
import { commit } from "./library-sync.js";
import { $, esc, formulaFields, formulaProblems, id, subject, toast, workspace } from "./00-core.js";
import { richContent } from "./10-format.js";
import { closeDropdown, focusDropdown, syncDropdown } from "./15-dropdowns.js";
import { renderAll } from "./40-selection.js";
import { updatePreview } from "./55-preview.js";
import { pauseScrollTracking, resumeScrollTracking } from "./75-scroll.js";
import { Formula, ImageEditor, ImageReferences, NoteSchema } from "./browser-services.js";
import * as Vue from "vue";

  let editorImages;
  export const editorView=Vue.shallowReactive({kind:'question',answerType:'text',choices:[],correctOption:'',formulaMessage:'',formulaErrors:false,conflict:null});

  function updateEditorTopics(selected=$('f-topic').value){const s=subject($('f-subject').value),topic=$('f-topic');topic.innerHTML='<option value="" disabled>选择类别</option>'+s.topics.map(t=>`<option value="${esc(t)}">${esc(NoteSchema.topicName(s.id,t))}</option>`).join('');topic.value=NoteSchema.topicId(s.id,selected);syncDropdown('f-subject');syncDropdown('f-topic');}
  function editorTopic(subjectId,original){
    const topics=NoteSchema.topics[subjectId]||[];
    const selected=$('f-topic').value.trim();
    if(topics.includes(selected))return selected;
    if(original?.subject===subjectId&&topics.includes(original.topic))return original.topic;
    return '';
  }
  const editorTextFields=['question','answer','explanation','notes'];
  const editorChoiceFields=[...NoteSchema.optionFields,'answer-type','judgment-answer','choice-answer'];
  const editorDraftFields=['subject','kind','source','topic',...editorTextFields,...editorChoiceFields];

  function editorAnswerType(){
    return $('f-kind').value==='note'?'text':$('f-answer-type').value;
  }
  function syncEditorAnswerFields(){
    const type=editorAnswerType();
    for(const field of ['f-kind','f-answer-type','f-judgment-answer','f-choice-answer'])syncDropdown(field);
    Object.assign(editorView,{kind:$('f-kind').value,answerType:type});
    refreshEditorQuestionOptions();
  }
  function editorOptions(){
    return Object.fromEntries(NoteSchema.optionKeys.map(key=>[key,$('f-option-'+key).value]));
  }
  function refreshEditorQuestionOptions(){
    if(editorAnswerType()!=='single-choice'){
      Object.assign(editorView,{choices:[],correctOption:''});
      return;
    }
    const correctOption=$('f-choice-answer').value;
    const question={
      id:editorImages.questionId,options:editorOptions(),images:editorImages.images({preview:true})
    };
    const choices=NoteSchema.optionKeys.map(key=>({key,body:richContent(question,question.options[key])}));
    Object.assign(editorView,{choices,correctOption});
  }

  function loadEditorAnswer(q){
    const type=q?.answerType||'text';
    $('f-answer-type').value=type;
    $('f-answer').value=type==='text'?q?.answer||'':'';
    $('f-judgment-answer').value=type==='judgment'?q.answer:'';
    $('f-choice-answer').value=type==='single-choice'?q.answer:'';
    for(const key of NoteSchema.optionKeys)$('f-option-'+key).value=q?.options?.[key]||'';
  }
  function draft({preview=true}={}){
    const original=editorOriginal;
    const subjectId=$('f-subject').value;
    const answerType=editorAnswerType();
    const answerField={text:'answer',judgment:'judgment-answer','single-choice':'choice-answer'}[answerType];
    const options=answerType==='single-choice'
      ?editorOptions():{};
    return {
      id:workspace.editingId||editorImages.questionId||'draft',
      subject:subjectId,kind:$('f-kind').value,source:$('f-source').value.trim(),
      topic:editorTopic(subjectId,original),question:$('f-question').value,
      answerType,answer:$('f-'+answerField).value,options,
      explanation:$('f-explanation').value,notes:$('f-notes').value,
      equation:original?.equation||'',equationPlain:original?.equationPlain||'',
      images:editorImages.images({preview}),...(preview&&original?{assetVersions:workspace.state.questions.find(q=>q.id===original.id)?.assetVersions}:{}),mastered:$('f-mastered').checked
    };
  }
  let editorDraftKey, editorBaseline, editorDraftTimer, editorDraftRevision, editorOriginal;

  function editorDraftValues(){
    const values=Object.fromEntries(editorDraftFields.map(field=>[field,$('f-'+field).value]));
    return {...values,mastered:$('f-mastered').checked,images:editorImages.images()};
  }
  function editorHasChanges(values=editorDraftValues()){
    return JSON.stringify(values)!==JSON.stringify(editorBaseline);
  }
  let draftImageDatabase;
  function openDraftImageDatabase(){
    if(!draftImageDatabase){
      draftImageDatabase=new Promise((resolve,reject)=>{
        const request=indexedDB.open('zhixu-editor-drafts',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('images');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
        request.onblocked=()=>reject(Error('草稿图片存储暂不可用。'));
      }).catch(error=>{draftImageDatabase=undefined;throw error;});
    }
    return draftImageDatabase;
  }

  async function draftImageTransaction(key,files){
    const db=await openDraftImageDatabase();
    return new Promise((resolve,reject)=>{
      const reading=files===undefined;
      const transaction=db.transaction('images',reading?'readonly':'readwrite');
      const store=transaction.objectStore('images');
      const request=reading?store.get(key):files.length?store.put(files,key):store.delete(key);
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onabort=()=>reject(transaction.error);
    });
  }

  let draftImageWrite;
  function saveDraftImages(key,files){
    // Start during editing so refresh does not depend on a new database connection.
    const previous=draftImageWrite;
    if(previous?.key===key&&previous.files.length===files.length&&
      files.every(([name,blob],index)=>name===previous.files[index][0]&&blob===previous.files[index][1]))return previous.promise;
    const write={key,files};
    draftImageWrite=write;
    write.promise=draftImageTransaction(key,files).catch(()=>{
      if(draftImageWrite===write)draftImageWrite=undefined;
      if(files.length&&workspace.editing&&editorDraftKey===key)toast('浏览器未能保留草稿图片，请先保存题目。');
    });
    return write.promise;
  }

  function clearEditorDraft(){
    clearTimeout(editorDraftTimer);
    try{localStorage.removeItem(editorDraftKey);}catch{}
    saveDraftImages(editorDraftKey,[]);
  }
  function persistEditorDraft(){
    clearTimeout(editorDraftTimer);
    if(!workspace.editing||!editorDraftKey||restoringDraft)return;
    const values=editorDraftValues();
    if(!editorHasChanges(values)){clearEditorDraft();return;}
    const files=editorImages.pendingFiles();
    const imageWrite=saveDraftImages(editorDraftKey,files);
    try{
      localStorage.setItem(editorDraftKey,JSON.stringify({
        values,baseline:editorBaseline,revision:editorDraftRevision,original:editorOriginal,questionId:editorImages.questionId,
        pendingFiles:files.map(([name])=>name)
      }));
    }catch{}
    return imageWrite;
  }
  function scheduleEditorDraft(){
    clearTimeout(editorDraftTimer);
    if(workspace.editing)editorDraftTimer=setTimeout(()=>{
      persistEditorDraft();
      if(editorView.conflict?.question)showEditorConflict(editorView.conflict,{persist:false});
    },200);
  }

  let restoringDraft, savingDraft;
  async function restoreEditorDraft(editorPath,question){
    editorDraftKey='zhixu:editor-draft:v1:'+editorPath;
    // Prepare storage before the first image is selected.
    openDraftImageDatabase().catch(()=>{});
    editorBaseline=editorDraftValues();
    editorDraftRevision=workspace.revision;
    let stored;
    try{stored=JSON.parse(localStorage.getItem(editorDraftKey));}catch{return '';}
    if(!stored?.values||!stored.baseline)return '';

    // Earlier drafts used the text-answer editor without structured fields.
    function withChoiceFields(snapshot){
      return Object.fromEntries(editorDraftFields.map(field=>[field,snapshot[field]??(field==='answer-type'?'text':'')]));
    }
    const values={...withChoiceFields(stored.values),mastered:!!stored.values.mastered,images:stored.values.images||[]};
    const baseline={...withChoiceFields(stored.baseline),mastered:!!stored.baseline.mastered,images:stored.baseline.images||[]};
    if(!NoteSchema.subjects.includes(values.subject))return '';
    const changedOnDisk=!!question&&(stored.original?.editVersion
      ?stored.original.editVersion!==question.editVersion
      :JSON.stringify(editorBaseline)!==JSON.stringify(baseline));
    if(changedOnDisk){
      editorBaseline=baseline;
      editorDraftRevision=stored.revision;
      editorOriginal=stored.original||legacyDraftOriginal(question,baseline);
    }
    let missing=!!stored.pendingImages;
    if(stored.pendingFiles?.length){
      const token={};
      restoringDraft=token;
      const form=$('question-form');
      form.inert=true;
      let restoredFiles;
      try{
        const files=new Map(await draftImageTransaction(editorDraftKey)||[]);
        restoredFiles=await editorImages.restoreDraftImages(values.images,files);
      }catch{
        restoredFiles=values.images;
      }
      if(restoringDraft!==token)return '';
      restoringDraft=undefined;
      form.inert=false;
      values.images=restoredFiles.filter(image=>{
        if(!stored.pendingFiles.includes(image.file)||image.pending)return true;
        missing=true;
        for(const field of [...editorTextFields,...NoteSchema.optionFields]){
          values[field]=ImageReferences.replace(values[field],image.file,null);
        }
        return false;
      });
    }
    editorImages.open(question?.id||stored.questionId||editorImages.questionId,values.images);
    for(const field of editorDraftFields){
      if(field!=='topic')$('f-'+field).value=values[field]??'';
    }
    $('f-mastered').checked=!!values.mastered;
    updateEditorTopics(values.topic);
    editorImages.syncFields();
    if(changedOnDisk){showEditorConflict({question});return '已恢复草稿。请对照题库中的新版本。';}
    if(missing)return '已恢复草稿。部分题图未能恢复，请重新添加。';
    return '已恢复本地草稿。';
  }
  function syncEditorMasteryLabel(){const input=$('f-mastered');if(!input)return;const label=input.closest('.mastery-switch')?.querySelector('.mastery-label');if(label)label.textContent=input.checked?'已掌握':'待复习';input.setAttribute('aria-label',input.checked?'这道题已掌握，点击切换为待复习':'这道题待复习，点击切换为已掌握');}
  function openEditor(question=null){
    if(!workspace.ready){toast('请先启动本地服务并等待题库连接。');return;}
    const source=router.currentRoute.value;
    const subjectId=question?.subject||workspace.selectedSubject||'chemistry';
    void router.push({
      name:'editor',params:{subject:subjectId,id:question?.id||'new'},
      state:{editorFrom:source.fullPath}
    });
  }
  export function deletedEditorQuestion(editorPath,questionId){
    try{
      const stored=JSON.parse(localStorage.getItem('zhixu:editor-draft:v1:'+editorPath));
      return stored?.questionId===questionId&&stored.original?.id===questionId?stored.original:null;
    }catch{return null;}
  }

  async function initializeEditor(q,restored,deleted=false){
    closeDropdown();
    pauseScrollTracking();
    const editorPath=router.currentRoute.value.path;
    workspace.editing=true;
    document.body.classList.add('editing-mode');
    editorOriginal=q;
    editorView.conflict=null;
    workspace.editingId=q?.id||null;
    editorImages.open(workspace.editingId||id(),q?.images||[]);
    $('editor-heading').textContent=workspace.editingId?'编辑题目':'录入新题';
    $('form-message').textContent='';
    $('f-subject').value=q?.subject||workspace.selectedSubject||'chemistry';
    $('f-source').value=q?NoteSchema.questionSource(q):'';
    $('f-kind').value=q?.kind||(q?'question':workspace.kindFilter||'question');
    for(const field of ['question','explanation','notes'])$('f-'+field).value=q?.[field]||'';
    loadEditorAnswer(q);
    editorImages.syncFields();
    $('f-mastered').checked=!!q?.mastered;
    updateEditorTopics(q?.topic||'');
    const message=await restoreEditorDraft(editorPath,q);
    if(!workspace.editing||router.currentRoute.value.path!==editorPath)return;
    if(message)toast(message);
    if(deleted)showEditorConflict({question:null});
    setupStickyFooter();
    syncEditorAnswerFields();
    syncEditorMasteryLabel();
    checkEditorFormulas();
    updatePreview();
    if(!restored)focusDropdown('f-topic');
  }
  // Keep the save bar in view while editing, and let it settle into the card
  // once the page is scrolled to the end.
  let stickyCleanup=null;
  function setupStickyFooter(){
    if(stickyCleanup){stickyCleanup();stickyCleanup=null;}
    const footer=document.querySelector('#question-form .form-footer');
    if(!footer)return;
    footer.classList.add('editor-sticky');
    // Only dock once the user has truly reached the end, and never re-dock after
    // leaving it: a tight pixel threshold flips during overscroll and makes the
    // bar flicker.
    let docked=false;
    const update=()=>{
      if(docked){footer.classList.add('is-docked');return;}
      const atEnd=window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-4;
      if(atEnd){docked=true;footer.classList.add('is-docked');}
    };
    const onScroll=()=>update();
    window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('resize',onScroll);
    stickyCleanup=()=>{window.removeEventListener('scroll',onScroll);window.removeEventListener('resize',onScroll);footer.classList.remove('editor-sticky');};
    requestAnimationFrame(update);
  }
  function closeEditor(){
    editorDraftKey=undefined;
    if(history.state?.editorFrom)router.back();
    else void router.replace(workspace.selectedSubject?'/'+workspace.selectedSubject:'/overview');
  }
  function resetEditor(){
    editorImages.closeFormula();
    restoringDraft=undefined;
    $('question-form').inert=false;
    closeDropdown();
    clearTimeout(editorDraftTimer);
    clearTimeout(editorFormulaTimer);
    workspace.editing=false;
    document.body.classList.remove('editing-mode');
    workspace.editingId=null;
    editorOriginal=undefined;
    editorView.conflict=null;
    if(stickyCleanup){stickyCleanup();stickyCleanup=null;}
    resumeScrollTracking();
  }
  function discardEditor(){clearEditorDraft();closeEditor();}
  function cancelEditor(){
    if(editorHasChanges()){
      showConfirm('放弃本次编辑？','未保存的内容将被丢弃。','放弃编辑',discardEditor);
    }else discardEditor();
  }

  const topicRequiredMessage='请选择该学科规定的题目类别。';
  function requireEditorTopic(){
    $('form-message').textContent=topicRequiredMessage;
    focusDropdown('f-topic');
  }

  function editorQuestionToSave(){
    const q=draft({preview:false});
    for(const key of editorTextFields)q[key]=Formula.normalizeDelimiters(q[key]);
    for(const key of Object.keys(q.options))q.options[key]=Formula.normalizeDelimiters(q.options[key]).trim();
    q.question=q.question.trim();
    if(!workspace.editingId&&!q.source)q.source=NoteSchema.questionSource({question:q.question,kind:q.kind});
    return q;
  }
  function formulaFieldName(field){
    return {question:'题目',answer:'答案',explanation:'解析',notes:'备注',equation:'方程式'}[field]||
      (NoteSchema.optionFields.includes(field)?'选项 '+field.at(-1):field);
  }

  const showSaveError=message=>{$('form-message').textContent=message;};
  const different=(before,after)=>JSON.stringify(before)!==JSON.stringify(after);
  const conflictLabels={
    subject:'学科',topic:'专题',kind:'条目类型',source:'来源',originalNumber:'原题号',
    question:'题目',answerType:'答案类型',answer:'答案',options:'选项',explanation:'解析',
    notes:'备注',images:'题图',mastered:'掌握状态',equation:'方程式',
    equationPlain:'方程式核对文本',vocabularyProcessed:'词汇整理状态'
  };

  function legacyDraftOriginal(question,values){
    const answerType=values['answer-type'];
    return {
      ...question,editVersion:undefined,subject:values.subject,topic:values.topic,kind:values.kind,
      source:values.source,question:values.question,answerType,
      answer:values[{text:'answer',judgment:'judgment-answer','single-choice':'choice-answer'}[answerType]],
      options:answerType==='single-choice'?Object.fromEntries(NoteSchema.optionKeys.map(key=>[key,values['option-'+key]])):{},
      explanation:values.explanation,notes:values.notes,images:values.images,mastered:values.mastered
    };
  }

  function conflictText(key,value,record){
    if(key==='topic')return NoteSchema.topicName(record.subject,value);
    if(key==='subject')return subject(value).name;
    if(key==='kind')return value==='note'?'笔记':'错题';
    if(key==='mastered')return value?'已掌握':'待复习';
    if(key==='images')return value?.map(image=>image.alt?image.alt+'（'+image.file+'）':image.file).join('\n')||'（空）';
    if(key==='options')return Object.entries(value||{}).map(([option,text])=>option+'. '+text).join('\n')||'（空）';
    if(key==='answerType')return {'text':'文本','judgment':'判断题','single-choice':'单选题'}[value]||'（空）';
    return value===undefined||value===''?'（空）':String(value);
  }

  function showEditorConflict({question},{persist=true}={}){
    if(!workspace.editing||!editorOriginal)return;
    if(persist)persistEditorDraft();
    const local=editorQuestionToSave();
    const changes=question?Object.entries(conflictLabels).filter(([key])=>
      different(editorOriginal[key],question[key])||
      (Object.hasOwn(local,key)&&different(editorOriginal[key],local[key]))
    ).map(([key,label])=>({
      key,label,
      stored:conflictText(key,question[key],question),
      before:conflictText(key,editorOriginal[key],editorOriginal),
      draft:conflictText(key,Object.hasOwn(local,key)?local[key]:editorOriginal[key],local)
    })):[];
    editorView.conflict={question,changes};
    showSaveError(question?'这道题有新版本，当前草稿已保留。':'这道题已被删除，当前草稿已保留，可复制表单内容。');
  }

  function saveEditorChanges(record,original,latest){
    const {id,createdAt,updatedAt,equation,equationPlain,...fields}=record;
    const changes=Object.fromEntries(Object.entries(fields).filter(([key,value])=>different(value,original[key])));
    const editVersion=(latest||original).editVersion;
    return commit({question:{id,changes,editVersion}},editVersion?workspace.revision:editorDraftRevision,{
      question:true,silent:true,onError:showSaveError,onConflict:showEditorConflict
    });
  }
  let confirmConflictSave=false;
  export function applyConflictingDraft(){
    if(!editorView.conflict?.question||savingDraft)return;
    confirmConflictSave=true;
    try{$('question-form').requestSubmit();}
    finally{confirmConflictSave=false;}
  }
  let editorFormulaTimer;
  const pendingFormulaFields=new Set();
  const editorFormulaErrors=new Map();
  function scheduleEditorFormulaCheck(id){
    const field=id?.replace(/^(f-|rich-)/,'');
    if(!formulaFields.includes(field))return;
    pendingFormulaFields.add(field);
    clearTimeout(editorFormulaTimer);
    editorFormulaTimer=setTimeout(()=>checkEditorFormulas(pendingFormulaFields),200);
  }
  function checkEditorFormulas(fields=formulaFields){
    clearTimeout(editorFormulaTimer);
    const q=draft();
    for(const field of fields)editorFormulaErrors.set(field,formulaProblems(q,[field]));
    pendingFormulaFields.clear();
    const problems=formulaFields.flatMap(field=>editorFormulaErrors.get(field)||[]);
    editorView.formulaErrors=!!problems.length;
    editorView.formulaMessage=problems.length
      ?'公式待修正：'+problems.map(p=>formulaFieldName(p.field)+'：'+p.error).join('；')
      :'公式语法检查通过 · KaTeX + mhchem（不代表推导或反应结论已验证）';
  }

  let confirmAction=null;
  function showConfirm(title,message,label,action){$('confirm-title').textContent=title;$('confirm-message').textContent=message;$('confirm-ok').textContent=label;confirmAction=action;$('confirm-dialog').showModal();}
  function confirmDelete(q){showConfirm('删除这道题？','删除前会保留一份本地历史快照，可从题库的 history 目录恢复。','删除题目',async()=>{if(await commit({...workspace.state,questions:workspace.state.questions.filter(x=>x.id!==q.id)})){renderAll();toast('题目已删除');}});}
  async function setSetting(k,v){const before=workspace.revision;if(await commit({settings:{[k]:v}},before,{settings:true})){syncSettings();updatePreview();}else syncSettings();}
  function syncSettings(){const s=workspace.state.settings;$('paper-size').value=s.paper;syncDropdown('paper-size');$('compact-mode').checked=s.compact;$('show-answer').checked=s.answer!==false;$('show-explanation').checked=s.explanation!==false;$('show-notes').checked=s.notes!==false;for(const[n,v]of[['single-column',1],['double-column',2]]){$(n).classList.toggle('active',s.columns===v);$(n).setAttribute('aria-pressed',s.columns===v?'true':'false');}}

  function schedulePreview(delay=170){clearTimeout(workspace.previewTimer);workspace.previewTimer=setTimeout(()=>{updatePreview();},delay);}
  function titleFor(){
    const title=(workspace.selectedSubject?subject(workspace.selectedSubject).name:'我的')+'错题专题集';
    if(workspace.topicFilters.size!==1)return title;
    const [id]=workspace.topicFilters;
    return title+' · '+NoteSchema.topicName(workspace.selectedSubject,id);
  }

  function handleEditorInput(event){
    const field=event.target.id.replace(/^(f-|rich-)/,'');
    if(event.isComposing){
      if(field==='explanation'){
        clearTimeout(workspace.previewTimer);
        clearTimeout(editorFormulaTimer);
      }
      return;
    }
    if(NoteSchema.optionFields.includes(field))refreshEditorQuestionOptions();
    scheduleEditorFormulaCheck(event.target.id);
    scheduleEditorDraft();
    schedulePreview(field==='explanation'?320:170);
  }

  export function bindEditor(signal){
    editorImages=new ImageEditor(()=>{refreshEditorQuestionOptions();schedulePreview();return persistEditorDraft();},signal);
    const pageBreakButton=$('insert-page-break');
    pageBreakButton.addEventListener('mousedown',event=>event.preventDefault(),{signal});
    pageBreakButton.addEventListener('click',()=>editorImages.insertPageBreak(),{signal});
    signal.addEventListener('abort',()=>{if(workspace.editing){persistEditorDraft();resetEditor();}},{once:true});
    window.addEventListener('pagehide',persistEditorDraft,{signal});
    $('add-btn').onclick=()=>{if(workspace.editing){toast('正在编辑中，保存后可继续录入。');return;}openEditor();};
    $('back-btn').onclick=cancelEditor;
    $('cancel-btn').onclick=cancelEditor;
    $('f-topic').addEventListener('change',()=>{
    if($('form-message').textContent===topicRequiredMessage)$('form-message').textContent='';
    schedulePreview();
  },{signal});
    $('f-subject').addEventListener('change',()=>{updateEditorTopics('');schedulePreview();},{signal});
    $('question-form').addEventListener('input',handleEditorInput,{signal});
    $('question-form').addEventListener('compositionend',handleEditorInput,{signal});
    $('question-form').addEventListener('change',scheduleEditorDraft,{signal});
    $('f-choice-answer').addEventListener('change',refreshEditorQuestionOptions,{signal});
    for(const id of ['f-kind','f-answer-type']){
    $(id).addEventListener('change',()=>{
      syncEditorAnswerFields();
      checkEditorFormulas();
      schedulePreview();
    },{signal});
  }
    $('question-form').onsubmit=async event=>{
      event.preventDefault();
      if(savingDraft)return;
      const original=editorOriginal;
      const conflict=editorView.conflict;
      const latest=confirmConflictSave?conflict?.question:null;
      if(conflict&&!latest){showEditorConflict(conflict);return;}
      const activeDraft=editorDraftKey;
      const sameEditor=()=>workspace.editing&&editorDraftKey===activeDraft&&editorOriginal===original;
      let q=editorQuestionToSave();
      if(!subject(q.subject).topics.includes(q.topic)){requireEditorTopic();return;}
      const errors=NoteSchema.errors(q);
      if(errors.length){showSaveError(errors[0]);return;}
      const [problem]=formulaProblems(q);
      if(problem){
        showSaveError('请检查'+formulaFieldName(problem.field)+'中的公式：'+problem.error);
        editorImages.focusField(problem.field);
        return;
      }
      savingDraft=true;
      const form=event.currentTarget;
      form.inert=true;
      try{
        try{
          await editorImages.upload();
          if(!sameEditor())return;
          q=editorQuestionToSave();
          persistEditorDraft();
        }catch(error){if(sameEditor())showSaveError(error.message);return;}
        const record={
          ...q,
          originalNumber:original?.originalNumber||NoteSchema.originalNumber({question:q.source||q.question}),
          createdAt:original?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),demo:false
        };
        const saved=original?await saveEditorChanges(record,original,latest):
          await commit({...workspace.state,questions:[record,...workspace.state.questions]},workspace.revision,{silent:true,onError:showSaveError});
        if(saved&&sameEditor()){
          clearEditorDraft();
          closeEditor();
          toast('已写入本地题库，打印预览已同步。');
        }
      }finally{form.inert=false;savingDraft=false;}
    };
    $('confirm-cancel').onclick=()=>$('confirm-dialog').close();
    $('confirm-ok').onclick=()=>{$('confirm-dialog').close();confirmAction?.();};
    $('paper-size').onchange=e=>setSetting('paper',e.target.value);
    $('single-column').onclick=()=>setSetting('columns',1);
    $('double-column').onclick=()=>setSetting('columns',2);
    $('compact-mode').onchange=e=>setSetting('compact',e.target.checked);
    $('show-answer').onchange=e=>setSetting('answer',e.target.checked);
    $('show-explanation').onchange=e=>setSetting('explanation',e.target.checked);
    $('show-notes').onchange=e=>setSetting('notes',e.target.checked);
  }

export { confirmDelete, draft, editorImages, initializeEditor, openEditor, persistEditorDraft, resetEditor, schedulePreview, showConfirm, syncEditorMasteryLabel, syncSettings, titleFor };
