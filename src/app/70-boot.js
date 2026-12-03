// 启动工作台控制器并将路由接入本地错题库。
import { nextTick } from 'vue';
import { router } from "../router.js";
import { $, icons, loadLocal, subject, subjects, workspace } from "./00-core.js";
import { initDropdowns } from "./15-dropdowns.js";
import { bindQuestionList, pauseOverview, readPageFromURL } from "./20-render.js";
import { initHomeMascot } from "./30-mascot.js";
import { bindSelection, changeSubject, closeWorkspaceDialogs } from "./40-selection.js";
import { bindEditor, editorImages, initializeEditor, persistEditorDraft, resetEditor, syncEditorMasteryLabel, syncSettings } from "./50-editor.js";
import { initImageProcessing } from "./52-image-processing.js";
import { bindPrinting, updatePreview } from "./55-preview.js";
import { bindRichText } from "./60-rich-text.js";
import { initReview } from "./65-review.js";
import { watchScrollPosition } from "./75-scroll.js";
import { initMobileLayout } from "./76-mobile.js";

  function bindFormulaTools(){
    const snippets={fraction:'\\(\\frac{a}{b}\\)',power:'\\(a_n^2\\)',chem:'\\(\\ce{H2O}\\)'};
    for(const button of document.querySelectorAll('[data-insert]')){
      button.onclick=()=>{
        const field=button.closest('[data-tool-field]')?.dataset.toolField;
        if(field)editorImages.focusField(field);
        editorImages.insertText(snippets[button.dataset.insert]);
      };
    }
  }

  function activateEditorRoute(restored){
    const route=router.currentRoute.value;
    if(route.name!=='editor'||!workspace.ready||workspace.editing)return;
    const question=workspace.state.questions.find(q=>q.id===route.params.id&&q.subject===route.params.subject);
    if(route.params.id==='new'||question)void initializeEditor(question,restored);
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
    bindQuestionList();
    bindSelection();
    bindEditor();
    bindPrinting();
    bindRichText();
    initImageProcessing();
    bindFormulaTools();
    $('f-subject').replaceChildren(...subjects.map(course=>new Option(course.name,course.id)));
    $('f-mastered').addEventListener('change',syncEditorMasteryLabel);
    syncEditorMasteryLabel();
    initHomeMascot();
    initReview();
    initDropdowns();
    icons();
    syncSettings();
    router.afterEach((to,from,failure)=>{if(!failure)void nextTick(()=>applyRoute(to,from));});
    applyRoute(router.currentRoute.value);
    initMobileLayout();
    watchScrollPosition();
    void loadLocal();
    setInterval(()=>loadLocal(),2000);
    document.fonts.ready.then(()=>updatePreview(true));
    document.fonts.addEventListener('loadingdone',()=>updatePreview(true));
  }

export { activateEditorRoute };
