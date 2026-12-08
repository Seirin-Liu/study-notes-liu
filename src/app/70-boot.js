// 启动工作台控制器并将路由接入本地错题库。
import { nextTick, watch } from 'vue';
import { router } from "../router.js";
import { $, icons, stopToast, subject, subjects, workspace } from "./00-core.js";
import { libraryConnection, startLibrarySync } from "./library-sync.js";
import { initDropdowns } from "./15-dropdowns.js";
import { bindQuestionList, pauseOverview, readPageFromURL, reviewStatsChanged, syncPageInURL } from "./20-render.js";
import { initHomeMascot } from "./30-mascot.js";
import { bindSelection, changeSubject, closeWorkspaceDialogs, renderAll } from "./40-selection.js";
import { bindEditor, deletedEditorQuestion, editorImages, initializeEditor, persistEditorDraft, resetEditor, syncEditorMasteryLabel, syncSettings } from "./50-editor.js";
import { initImageProcessing } from "./52-image-processing.js";
import { bindPrinting, updatePreview } from "./55-preview.js";
import { bindRichText } from "./60-rich-text.js";
import { initReview } from "./65-review.js";
import { watchScrollPosition } from "./75-scroll.js";
import { initMobileLayout } from "./76-mobile.js";

  function bindFormulaTools(signal){
    const snippets={fraction:'\\(\\frac{a}{b}\\)',power:'\\(a_n^2\\)',chem:'\\(\\ce{H2O}\\)'};
    for(const button of document.querySelectorAll('[data-insert]')){
      button.addEventListener('click',()=>{
        const field=button.closest('[data-tool-field]')?.dataset.toolField;
        if(field)editorImages.focusField(field);
        editorImages.insertText(snippets[button.dataset.insert]);
      },{signal});
    }
  }

  function activateEditorRoute(restored){
    const route=router.currentRoute.value;
    if(route.name!=='editor'||!workspace.ready||workspace.editing)return;
    const question=workspace.state.questions.find(q=>q.id===route.params.id&&q.subject===route.params.subject);
    if(route.params.id==='new'||question)void initializeEditor(question,restored);
    else{
      const deleted=deletedEditorQuestion(route.path,route.params.id);
      if(deleted)void initializeEditor(deleted,restored,true);
    }
  }

  function applyRoute(to,from){
    if(to.path===from?.path)return;
    if(workspace.editing){
      persistEditorDraft();
      resetEditor();
    }
    const subjectId=to.params.subject||'';
    document.title=({
      review:'错题复习',
      examples:'Codex 问答示例',
      editor:to.params.id==='new'?'录入新题':'编辑题目'
    })[to.name]||(subjectId?subject(subjectId).name+'错题':'错题本');
    document.title+=' · 比格多栋';
    if(to.name==='examples'){
      closeWorkspaceDialogs();
      pauseOverview();
      return;
    }
    if(to.name==='editor'&&subjectId===workspace.selectedSubject)activateEditorRoute(!from);
    else{
      changeSubject(subjectId,readPageFromURL());
      activateEditorRoute(!from);
    }
  }

  export function startWorkspace(){
    const lifecycle=new AbortController();
    const {signal}=lifecycle;
    bindQuestionList(signal);
    bindSelection(signal);
    bindEditor(signal);
    bindPrinting(signal);
    bindRichText(signal);
    initImageProcessing(signal);
    bindFormulaTools(signal);
    $('f-subject').replaceChildren(...subjects.map(course=>new Option(course.name,course.id)));
    $('f-mastered').addEventListener('change',syncEditorMasteryLabel,{signal});
    syncEditorMasteryLabel();
    initHomeMascot(signal);
    initReview(signal);
    initDropdowns(signal);
    icons();
    syncSettings();
    const stopRoute=router.afterEach((to,from,failure)=>{
      if(!failure)void nextTick(()=>{if(!signal.aborted)applyRoute(to,from);});
    });
    applyRoute(router.currentRoute.value);
    if(workspace.ready){activateEditorRoute(true);syncPageInURL();}
    initMobileLayout(signal);
    watchScrollPosition(signal);
    const stopSyncView=watch(()=>libraryConnection.refreshCount,(_count,previous)=>{
      syncSettings();
      renderAll();
      if(!previous){activateEditorRoute(true);syncPageInURL();}
    });
    const stopReviewStats=watch(()=>libraryConnection.reviewRevision,(revision,previous)=>{
      if(previous&&previous!==revision)reviewStatsChanged();
    });
    startLibrarySync(signal);
    const updateFontLayout=()=>{if(!signal.aborted)updatePreview(true);};
    document.fonts.ready.then(updateFontLayout);
    document.fonts.addEventListener('loadingdone',updateFontLayout,{signal});
    return ()=>{
      lifecycle.abort();
      stopRoute();
      stopSyncView();
      stopReviewStats();
      clearTimeout(workspace.previewTimer);
      stopToast();
    };
  }

export { activateEditorRoute };
