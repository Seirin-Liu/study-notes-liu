// 打印预览与保存设置的联动，以及富文本字段的定位工具。
import { $, selectedQuestions, subject, subjects, toast, workspace } from "./00-core.js";
import { collectionView, renderList } from "./20-render.js";
import { draft, editorImages, titleFor } from "./50-editor.js";
import { Printer } from "./browser-services.js";
import * as Vue from "vue";

  let previewJob, optimizePrintOrder=false;
  let optimizeButton;
  export const printView=Vue.shallowReactive({optimize:false,canOptimize:false,records:[],deletingId:null});

  function followExplanation(job=previewJob){
    const question=job?.draft;
    if(!workspace.editing||job?.pending||!question||$('f-explanation').value!==question.explanation)return;
    const offset=editorImages.explanationCaret();
    if(offset!==null)Printer.followExplanation(question,offset);
  }

  function updatePreview(force=false,showLastPage=false){
    clearTimeout(workspace.previewTimer);
    const items=workspace.editing?[draft()]:workspace.selectedSubject?selectedQuestions():[];
    const optimize=!workspace.editing&&items.length>1&&optimizePrintOrder;
    printView.canOptimize=!workspace.editing&&items.length>1;
    printView.optimize=optimize;
    const title=workspace.editing?subject($('f-subject').value).name+'错题专题集':titleFor();
    const key=JSON.stringify([workspace.editing,title,workspace.state.settings,optimize,items.map(({id,subject,topic,question,answer,answerType,options,explanation,notes,equation,images,assetVersions})=>[
      id,subject,topic,question,answer,answerType,options,explanation,notes,equation,images,assetVersions
    ])]);
    if(!force&&previewJob?.key===key){
      if(showLastPage){
        if(previewJob.pending)previewJob.showLastPage=true;
        else Printer.last();
      }
      return previewJob.promise;
    }

    const job={
      key,pending:true,draft:workspace.editing?items[0]:null,
      showLastPage:showLastPage||(previewJob?.key===key&&previewJob.pending&&previewJob.showLastPage)
    };
    previewJob=job;
    job.promise=Printer.render(items,workspace.state.settings,title,Object.fromEntries(subjects.map(s=>[s.id,s.name])),optimize,!!job.draft).then(questionIds=>{
      job.pending=false;
      if(previewJob===job){
        if(job.showLastPage)Printer.last();
        else followExplanation(job);
      }
      return questionIds;
    }).catch(error=>{
      if(previewJob!==job)return;
      previewJob=null;
      $('preview-meta').textContent='预览失败：'+error.message;
      $('print-btn').disabled=true;
      Printer.clear();
    });
    return job.promise;
  }

  let printButton;
  let printRequest;

  async function savePrintRecord(subjectId,questionIds){
    try{
      const response=await fetch('/api/print-history',{
        method:'POST',
        headers:{'Content-Type':'application/json','X-Zhixu-Local':'1'},
        body:JSON.stringify({subject:subjectId,questionIds})
      });
      if(!response.ok)throw Error('打印记录保存失败');
    }catch{
      toast('打印记录保存失败。请检查本地服务连接。');
    }
  }

  async function printSelection(){
    const subjectId=workspace.selectedSubject;
    const isDraft=workspace.editing;
    const preview=updatePreview();
    const questionIds=await preview;
    if(printButton.disabled||!questionIds?.length||subjectId!==workspace.selectedSubject||
      isDraft!==workspace.editing||updatePreview()!==preview)return;

    const record=!isDraft&&subjectId?savePrintRecord(subjectId,questionIds):null;
    window.print();
    await record;
  }

  let printHistoryDialog;
  let printHistoryStatus;
  const printHistoryTime=new Intl.DateTimeFormat('zh-CN',{
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'
  });
  let printHistoryRequest;

  function restorePrintRecord(record){
    if(record.subject!==workspace.selectedSubject||workspace.editing)return;
    const subjectIds=new Set(workspace.state.questions.filter(q=>q.subject===record.subject).map(q=>q.id));
    workspace.selectedIds=new Set(record.questionIds.filter(id=>subjectIds.has(id)));
    optimizePrintOrder=false;
    renderList(collectionView.items,false);
    updatePreview();
    printHistoryDialog.close();

    const skipped=record.questionIds.length-workspace.selectedIds.size;
    if(!workspace.selectedIds.size)toast('这条记录的题目在当前学科已全部移除。');
    else toast('已恢复 '+workspace.selectedIds.size+' 道题'+(skipped?'，跳过 '+skipped+' 道已移除的题。':'。'));
  }

  export const formatPrintTime=date=>printHistoryTime.format(new Date(date));
  export async function deletePrintRecord(record){
    if(printView.deletingId||record.subject!==workspace.selectedSubject||
       !window.confirm('删除 '+formatPrintTime(record.createdAt)+' 的打印记录？'))return;
    const request=printHistoryRequest;
    printView.deletingId=record.id;
    try{
      const query=new URLSearchParams({subject:record.subject,id:record.id});
      const response=await fetch('/api/print-history?'+query,{
        method:'DELETE',headers:{'Content-Type':'application/json','X-Zhixu-Local':'1'}
      });
      if(!response.ok)throw Error('删除打印记录失败，请重试。');
      if(request!==printHistoryRequest||!printHistoryDialog.open)return;
      printView.records=printView.records.filter(item=>item.id!==record.id);
      printHistoryStatus.textContent=printView.records.length?'打印记录已删除。':'本学科暂无打印记录。';
      $('print-history-close').focus();
    }catch(error){
      if(request===printHistoryRequest&&printHistoryDialog.open)printHistoryStatus.textContent=error.message;
    }finally{printView.deletingId=null;}
  }
  export { restorePrintRecord };
  export function bindPrinting(signal){
    let caretFrame;
    document.addEventListener('selectionchange',()=>{
      if(document.activeElement?.id!=='rich-explanation'||caretFrame!==undefined)return;
      caretFrame=requestAnimationFrame(()=>{
        caretFrame=undefined;
        if(!signal.aborted)followExplanation();
      });
    },{signal});
    signal.addEventListener('abort',()=>{printHistoryRequest?.abort();Printer.cancel();previewJob=null;},{once:true});
    optimizeButton=$('optimize-print-order');
    printButton=$('print-btn');
    printHistoryDialog=$('print-history-dialog');
    printHistoryStatus=$('print-history-status');
    optimizeButton.onclick=()=>{
    optimizePrintOrder=!optimizePrintOrder;
    updatePreview();
  };
    $('prev-page').onclick=()=>Printer.previous();
    $('next-page').onclick=()=>Printer.next();
    window.addEventListener('resize',Printer.scale,{signal});
    printButton.onclick=()=>{
    if(printRequest)return;
    printRequest=printSelection()
      .catch(()=>toast('无法打开打印窗口。'))
      .finally(()=>{printRequest=null;});
  };
    $('print-history-button').onclick=async()=>{
    if(!workspace.selectedSubject||workspace.editing||printHistoryDialog.open)return;
    const subjectId=workspace.selectedSubject;
    const request=new AbortController();
    printHistoryRequest?.abort();
    printHistoryRequest=request;
    $('print-history-title').textContent=subject(subjectId).name+'打印记录';
    printHistoryStatus.textContent='正在读取打印记录…';
    printView.records=[];
    printHistoryDialog.showModal();
    try{
      await printRequest;
      const response=await fetch('/api/print-history?subject='+encodeURIComponent(subjectId),{signal:request.signal});
      if(!response.ok)throw Error('无法读取打印记录。');
      const {records}=await response.json();
      if(request.signal.aborted||!printHistoryDialog.open)return;
      printHistoryStatus.textContent=records.length?'点击一条记录，恢复当时的选题。':'本学科暂无打印记录。';
      printView.records=records;
    }catch{
      if(!request.signal.aborted&&printHistoryDialog.open)printHistoryStatus.textContent='打印记录读取失败。请关闭后重试。';
    }
  };
    $('print-history-close').onclick=()=>printHistoryDialog.close();
    printHistoryDialog.addEventListener('close',()=>{
    if(!printHistoryDialog.open)printHistoryRequest?.abort();
  },{signal});
    const previewCanvas=$('preview-canvas');
    const previewDialog=$('pdf-preview-dialog');
    const previewDialogBody=$('pdf-preview-dialog-body');
    const closePreviewButton=$('pdf-preview-close');
    if (previewCanvas && previewDialog && previewDialogBody && closePreviewButton) {
    function fitEnlargedPage() {
      const holder = previewDialogBody.firstElementChild;
      if (!previewDialog.open || !holder) return;

      const paper = holder.firstElementChild;
      const width = Math.min(paper.offsetWidth, previewDialogBody.clientWidth);
      const scale = width / paper.offsetWidth;
      holder.style.width = width + 'px';
      holder.style.height = Math.ceil(paper.offsetHeight * scale) + 'px';
      paper.style.transform = 'scale(' + scale + ')';
    }

    const previousEnlargedPage = $('pdf-preview-prev');
    const nextEnlargedPage = $('pdf-preview-next');

    function refreshEnlargedPage() {
      if (!previewDialog.open) return;
      const paper = previewCanvas.querySelector('.paper-page');
      if (!paper) { previewDialog.close(); return; }

      const holder = document.createElement('div');
      holder.className = 'pdf-preview-sheet';
      holder.append(paper.cloneNode(true));
      previewDialogBody.replaceChildren(holder);
      $('pdf-preview-page').textContent = $('page-indicator').textContent;
      previousEnlargedPage.disabled = $('prev-page').disabled;
      nextEnlargedPage.disabled = $('next-page').disabled;
      fitEnlargedPage();
      previewDialogBody.scrollTop = 0;
    }

    function enlargeCurrentPage() {
      if (previewDialog.open || !previewCanvas.querySelector('.paper-page')) return;
      previewDialog.showModal();
      refreshEnlargedPage();
    }

    previousEnlargedPage.addEventListener('click', () => Printer.previous(),{signal});
    nextEnlargedPage.addEventListener('click', () => Printer.next(),{signal});
    previewCanvas.addEventListener('printpreviewpagechange', refreshEnlargedPage,{signal});

    previewCanvas.addEventListener('click', event => {
      if (event.target.closest('.paper-page') && !event.target.closest('[data-image]')) {
        enlargeCurrentPage();
      }
    },{signal});
    closePreviewButton.addEventListener('click', () => previewDialog.close(),{signal});
    previewDialog.addEventListener('click', event => {
      if (event.target === previewDialog) previewDialog.close();
    },{signal});
    previewDialog.addEventListener('close', () => {
      if (!previewDialog.open) previewDialogBody.replaceChildren();
    },{signal});
    window.addEventListener('resize', fitEnlargedPage,{signal});
  }
  }

export { updatePreview };
