// 打印预览与保存设置的联动，以及富文本字段的定位工具。
  let previewJob, optimizePrintOrder=false;
  const optimizeButton=$('optimize-print-order');
  const optimizeLabel=optimizeButton.querySelector('span');
  function updatePreview(force=false,showLastPage=false){
    clearTimeout(previewTimer);
    const items=editing?[draft()]:selectedSubject?selectedQuestions():[];
    const optimize=!editing&&items.length>1&&optimizePrintOrder;
    $('print-history-button').hidden=editing||!selectedSubject;
    optimizeButton.disabled=editing||items.length<2;
    optimizeButton.setAttribute('aria-pressed',String(optimize));
    optimizeLabel.textContent=optimize?'恢复勾选顺序':'自动调整顺序';
    const title=editing?subject($('f-subject').value).name+'错题专题集':titleFor();
    const key=JSON.stringify([title,state.settings,optimize,items.map(({id,subject,topic,question,answer,answerType,options,explanation,notes,equation,images})=>[
      id,subject,topic,question,answer,answerType,options,explanation,notes,equation,images
    ])]);
    if(!force&&previewJob?.key===key){
      if(showLastPage){
        if(previewJob.pending)previewJob.showLastPage=true;
        else Printer.last();
      }
      return previewJob.promise;
    }

    const job={
      key,pending:true,
      showLastPage:showLastPage||(previewJob?.key===key&&previewJob.pending&&previewJob.showLastPage)
    };
    previewJob=job;
    job.promise=Printer.render(items,state.settings,title,Object.fromEntries(subjects.map(s=>[s.id,s.name])),optimize).then(questionIds=>{
      job.pending=false;
      if(previewJob===job&&job.showLastPage)Printer.last();
      return questionIds;
    }).catch(error=>{
      if(previewJob!==job)return;
      previewJob=null;
      $('preview-meta').textContent='预览失败：'+error.message;
      $('print-btn').disabled=true;
    });
    return job.promise;
  }
  optimizeButton.onclick=()=>{
    optimizePrintOrder=!optimizePrintOrder;
    updatePreview();
  };
  $('prev-page').onclick=()=>Printer.previous();$('next-page').onclick=()=>Printer.next();window.addEventListener('resize',Printer.scale);window.addEventListener('resize',()=>{if(selectedSubject)renderTopics();});

  const printButton=$('print-btn');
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
    const subjectId=selectedSubject;
    const isDraft=editing;
    const preview=updatePreview();
    const questionIds=await preview;
    if(printButton.disabled||!questionIds?.length||subjectId!==selectedSubject||
      isDraft!==editing||updatePreview()!==preview)return;

    const record=!isDraft&&subjectId?savePrintRecord(subjectId,questionIds):null;
    window.print();
    await record;
  }
  printButton.onclick=()=>{
    if(printRequest)return;
    printRequest=printSelection()
      .catch(()=>toast('无法打开打印窗口。'))
      .finally(()=>{printRequest=null;});
  };

  const printHistoryDialog=$('print-history-dialog');
  const printHistoryList=$('print-history-list');
  const printHistoryStatus=$('print-history-status');
  const printHistoryTime=new Intl.DateTimeFormat('zh-CN',{
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'
  });
  let printHistoryRequest;

  function restorePrintRecord(record){
    if(record.subject!==selectedSubject||editing)return;
    const subjectIds=new Set(state.questions.filter(q=>q.subject===record.subject).map(q=>q.id));
    selectedIds=new Set(record.questionIds.filter(id=>subjectIds.has(id)));
    optimizePrintOrder=false;
    renderList(currentFilteredItems,false);
    updatePreview();
    printHistoryDialog.close();

    const skipped=record.questionIds.length-selectedIds.size;
    if(!selectedIds.size)toast('这条记录的题目在当前学科已全部移除。');
    else toast('已恢复 '+selectedIds.size+' 道题'+(skipped?'，跳过 '+skipped+' 道已移除的题。':'。'));
  }

  function printHistoryRow(record){
    const item=document.createElement('li');
    const button=document.createElement('button');
    button.type='button';
    const time=document.createElement('time');
    time.dateTime=record.createdAt;
    time.textContent=printHistoryTime.format(new Date(record.createdAt));
    const count=document.createElement('span');
    count.textContent=record.questionIds.length+' 道';
    count.insertAdjacentHTML('beforeend',icon('chevron-right'));
    button.append(time,count);
    button.addEventListener('click',()=>restorePrintRecord(record));
    item.append(button);
    return item;
  }

  $('print-history-button').onclick=async()=>{
    if(!selectedSubject||editing||printHistoryDialog.open)return;
    const subjectId=selectedSubject;
    const request=new AbortController();
    printHistoryRequest?.abort();
    printHistoryRequest=request;
    $('print-history-title').textContent=subject(subjectId).name+'打印记录';
    printHistoryStatus.textContent='正在读取打印记录…';
    printHistoryList.replaceChildren();
    printHistoryDialog.showModal();
    try{
      await printRequest;
      const response=await fetch('/api/print-history?subject='+encodeURIComponent(subjectId),{signal:request.signal});
      if(!response.ok)throw Error('无法读取打印记录。');
      const {records}=await response.json();
      if(request.signal.aborted||!printHistoryDialog.open)return;
      printHistoryStatus.textContent=records.length?'点击一条记录，恢复当时的选题。':'本学科暂无打印记录。';
      const rows=document.createDocumentFragment();
      for(const record of records)rows.append(printHistoryRow(record));
      printHistoryList.replaceChildren(rows);
    }catch{
      if(!request.signal.aborted&&printHistoryDialog.open)printHistoryStatus.textContent='打印记录读取失败。请关闭后重试。';
    }
  };
  $('print-history-close').onclick=()=>printHistoryDialog.close();
  printHistoryDialog.addEventListener('close',()=>{
    if(!printHistoryDialog.open)printHistoryRequest?.abort();
  });
  const previewCanvas = $('preview-canvas');
  const previewDialog = $('pdf-preview-dialog');
  const previewDialogBody = $('pdf-preview-dialog-body');
  const closePreviewButton = $('pdf-preview-close');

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

    previousEnlargedPage.addEventListener('click', () => Printer.previous());
    nextEnlargedPage.addEventListener('click', () => Printer.next());
    previewCanvas.addEventListener('printpreviewpagechange', refreshEnlargedPage);

    previewCanvas.addEventListener('click', event => {
      if (event.target.closest('.paper-page') && !event.target.closest('[data-image]')) {
        enlargeCurrentPage();
      }
    });
    closePreviewButton.addEventListener('click', () => previewDialog.close());
    previewDialog.addEventListener('click', event => {
      if (event.target === previewDialog) previewDialog.close();
    });
    previewDialog.addEventListener('close', () => {
      if (!previewDialog.open) previewDialogBody.replaceChildren();
    });
    window.addEventListener('resize', fitEnlargedPage);
  }

    function editorFields(){return ['f-question','f-answer','f-explanation','f-notes'].map(id=>$(id)).filter(Boolean);}
  let lastField=null;
  function lastFocusedField(){
    const fields=editorFields();
    return fields.find(el=>el===document.activeElement)||(lastField&&fields.includes(lastField)?lastField:null)||$('f-question');
  }
  // 图片编辑器会把文字字段替换成 contenteditable 层（#rich-xxx），文字和选区都在那一层里。
  function richEditorFor(field){
    if(!field)return null;
    const name=field.id.replace(/^f-/,'');
    return document.getElementById('rich-'+name);
  }
  function richRangeIn(editor){
    if(!editor)return null;
    const selection=window.getSelection();
    if(!selection||!selection.rangeCount)return null;
    const range=selection.getRangeAt(0);
    if(!editor.contains(range.commonAncestorContainer))return null;
    return range;
  }
  function unwrapRich(editor,range,open,close){
