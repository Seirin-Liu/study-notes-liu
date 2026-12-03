// 状态/日期/类别筛选，以及逐题勾选与批量标记已掌握。
import { nextTick, shallowReactive } from 'vue';
import { router } from "../router.js";
import { $, commitMastery, compareByUploadTime, defaultKindFilter, filtered, icon, localDate, renderSelection, subject, toast, workspace } from "./00-core.js";
import { closeDropdown } from "./15-dropdowns.js";
import { collectionView, renderList, renderNav, revealCardSolution, syncPageInURL } from "./20-render.js";
import { syncCollectionSelection } from "./21-collection-vue.js";
import { confirmDelete, openEditor } from "./50-editor.js";
import { updatePreview } from "./55-preview.js";
import { renderReviewRoute } from "./65-review.js";
import { restoreScrollPosition } from "./75-scroll.js";
import { mobileLayout } from "./76-mobile.js";


  function renderAll(){
    const validIds=new Set(workspace.state.questions.filter(q=>q.subject===workspace.selectedSubject).map(q=>q.id));
    workspace.selectedIds=new Set([...workspace.selectedIds].filter(id=>validIds.has(id)));
    renderNav();
    if(renderReviewRoute()||router.currentRoute.value.name==='examples')return;
    renderList();
    if(uploadDateDialog.open)refreshUploadCalendar();
  }
  export function closeWorkspaceDialogs(){
    closeDropdown();
    filterDialog.close();
    uploadDateDialog.close();
    $('print-history-dialog').close();
    $('review-history-dialog').close();
  }
  function changeSubject(s,page=1){
    closeWorkspaceDialogs();
    if(workspace.selectedSubject!==s)workspace.selectedIds.clear();
    workspace.selectedSubject=s;
    workspace.currentPage=page;
    workspace.topicFilters.clear();
    renderAll();
    restoreScrollPosition();
  }

  function selectSubject(subject){
    if(workspace.editing){toast('请先保存或取消当前编辑。');return;}
    const path=subject?'/'+subject:'/overview';
    if(router.currentRoute.value.path===path){changeSubject(subject);syncPageInURL();}
    else void router.push(path);
  }

  let filterTrigger;
  let filterDialog;
  let filterForm;

  function renderFilterSummary(){
    const count=workspace.topicFilters.size+Number(workspace.kindFilter!==defaultKindFilter)+Number(!!workspace.statusFilter)+Number(workspace.datePreset!=='all');
    const badge=$('collection-filter-count');
    filterTrigger.hidden=!workspace.selectedSubject;
    badge.hidden=!count;
    badge.textContent=count;
    filterTrigger.setAttribute('aria-label',count?`筛选，已选 ${count} 项`:'筛选');
  }

  function positionFilterDialog(){
    if(!filterDialog.open||mobileLayout.matches)return;
    const anchor=filterTrigger.getBoundingClientRect();
    const margin=10;
    const top=Math.max(margin,Math.min(anchor.bottom+6,innerHeight-filterDialog.offsetHeight-margin));
    const left=Math.max(margin,Math.min(anchor.right-filterDialog.offsetWidth,document.documentElement.clientWidth-filterDialog.offsetWidth-margin));
    filterDialog.style.setProperty('--filter-top',top+'px');
    filterDialog.style.setProperty('--filter-left',left+'px');
  }

  function showCustomDates(){
    $('custom-dates').hidden=filterForm.elements.period.value!=='custom';
    positionFilterDialog();
  }

  function refreshFilteredList(){
    workspace.currentPage=1;
    renderList();
    syncPageInURL();
  }

  function setDateFilter(preset,from='',to=''){
    workspace.datePreset=preset;
    if(preset==='custom'){
      workspace.dateFrom=from;
      workspace.dateTo=to;
      if(!from&&!to)workspace.datePreset='all';
      return;
    }
    if(preset==='all'){
      workspace.dateFrom=workspace.dateTo='';
      return;
    }
    const now=new Date();
    const start=new Date(now);
    const end=new Date(now);
    if(preset==='today'&&now.getHours()<6)start.setDate(start.getDate()-1);
    else if(preset==='yesterday'){
      start.setDate(start.getDate()-1);
      end.setDate(end.getDate()-1);
    }else if(preset==='week')start.setDate(start.getDate()-6);
    else if(preset==='month30')start.setDate(start.getDate()-29);
    else if(preset==='this-month')start.setDate(1);
    else if(preset==='last-month'){
      start.setMonth(start.getMonth()-1,1);
      end.setDate(0);
    }
    workspace.dateFrom=localDate(start);
    workspace.dateTo=localDate(end);
  }

  let uploadDateDialog;
  let uploadCalendarDays;
  const selectedUploadDates=new Set();
  let uploadCalendarMonth, uploadsByDate;
  export const calendarView=shallowReactive({offset:0,days:[]});

  function groupSubjectUploads(){
    const groups=new Map();
    for(const q of workspace.state.questions){
      if(q.subject!==workspace.selectedSubject)continue;
      const date=localDate(q.createdAt);
      if(!date)continue;
      if(!groups.has(date))groups.set(date,[]);
      groups.get(date).push(q);
    }
    return groups;
  }

  function renderUploadDateSummary(){
    let count=0;
    for(const date of selectedUploadDates)count+=uploadsByDate.get(date).length;
    $('upload-date-summary').textContent=selectedUploadDates.size
      ?`已选 ${selectedUploadDates.size} 天 · 共 ${count} 道`
      :(uploadsByDate.size?'可选择多个日期':'本学科暂无上传记录');
    $('upload-date-apply').disabled=!count;
  }

  function updateUploadCalendar(){
    const year=uploadCalendarMonth.getFullYear(), month=uploadCalendarMonth.getMonth();
    const heading=`${year} 年 ${month+1} 月`;
    const monthLabel=$('upload-calendar-month');
    if(monthLabel.textContent!==heading)monthLabel.textContent=heading;
    const offset=(uploadCalendarMonth.getDay()+6)%7;
    const dayCount=new Date(year,month+1,0).getDate();
    const focusedDate=uploadCalendarDays.contains(document.activeElement)
      ?document.activeElement.dataset.uploadDate
      :null;
    const days=Array.from({length:dayCount},(_,index)=>{
      const number=index+1;
      const date=localDate(new Date(year,month,number,12));
      const count=uploadsByDate.get(date)?.length||0;
      return {number,date,count,label:`${year}年${month+1}月${number}日，${count} 道`,
        selected:selectedUploadDates.has(date)};
    });
    Object.assign(calendarView,{offset,days});
    if(focusedDate)void nextTick(()=>{
      uploadCalendarDays.querySelector(`[data-upload-date="${focusedDate}"]:enabled`)?.focus({preventScroll:true});
    });
    renderUploadDateSummary();
  }

  function refreshUploadCalendar(){
    uploadsByDate=groupSubjectUploads();
    for(const date of selectedUploadDates)if(!uploadsByDate.has(date))selectedUploadDates.delete(date);
    updateUploadCalendar();
  }

  function moveUploadCalendarMonth(offset){
    uploadCalendarMonth.setMonth(uploadCalendarMonth.getMonth()+offset);
    updateUploadCalendar();
  }

  const listAnswersPreference='zhixu-show-list-answers';
  let listAnswerToggle;

  function setListAnswersVisible(visible){
    const list=$('question-list');
    list.classList.toggle('list-answers-hidden',!visible);
    listAnswerToggle.setAttribute('aria-pressed',String(visible));
    listAnswerToggle.title=visible?'隐藏列表答案':'显示列表答案';
    listAnswerToggle.innerHTML=icon(visible?'eye':'eye-off')+'<span>答案</span>';
    if(visible){
      for(const button of list.querySelectorAll('.card-answer-toggle[aria-expanded="true"]')){
        button.setAttribute('aria-expanded','false');
        button.setAttribute('aria-label','查看本题答案');
      }
    }
  }

  let listAnswersVisible=true;

  async function markSelected(mastered){if(!workspace.selectedIds.size){toast('请先勾选要标记的题目。');return;}const ids=[...workspace.selectedIds].filter(id=>workspace.state.questions.some(q=>q.id===id));const targets=ids.filter(id=>{const q=workspace.state.questions.find(x=>x.id===id);return !!q.mastered!==mastered;});if(!targets.length){toast(`已勾选的 ${ids.length} 道题已经是${mastered?'已掌握':'待复习'}状态`);return;}if(await commitMastery(targets,mastered)){renderAll();toast(`已将 ${targets.length} 道题标为${mastered?'已掌握':'待复习'}`+(ids.length>targets.length?`，其余 ${ids.length-targets.length} 道原本就是该状态。`:'。'));}}

  function selectQuestions(items,visibleItems=collectionView.items){
    const previousCount=workspace.selectedIds.size;
    for(const {id} of items)workspace.selectedIds.add(id);
    renderList(visibleItems,false);
    updatePreview(false,workspace.selectedIds.size>previousCount);
  }

  function resetFilters(){
    workspace.query=$('search-input').value='';
    workspace.kindFilter=defaultKindFilter;
    workspace.statusFilter='';
    workspace.topicFilters.clear();
    setDateFilter('all');
    refreshFilteredList();
  }

  export function bindSelection(){
    filterTrigger=$('collection-filter-open');
    filterDialog=$('collection-filter-dialog');
    filterForm=$('collection-filter-form');
    uploadDateDialog=$('upload-date-dialog');
    uploadCalendarDays=$('upload-calendar-days');
    listAnswerToggle=$('list-answer-toggle');
    document.addEventListener('click',async e=>{const s=e.target.closest('[data-subject]');if(s)selectSubject(s.dataset.subject);const a=e.target.closest('[data-action]');if(!a)return;const q=workspace.state.questions.find(q=>q.id===a.dataset.id);if(a.dataset.action==='add')openEditor();if(a.dataset.action==='toggle-solution'){const card=a.closest('.question-card');const panel=card?.querySelector('.card-solution');if(panel&&q){const open=panel.hidden;if(open)revealCardSolution(panel,q);panel.hidden=!open;a.setAttribute('aria-expanded',String(open));}return;}if(a.dataset.action==='reset-filter')resetFilters();if(a.dataset.action==='edit'&&q)openEditor(q);if(a.dataset.action==='mastery'&&q){if(await commitMastery([q.id],!q.mastered)){renderAll();toast(q.mastered?'已标记为待复习':'已标记为已掌握');}}if(a.dataset.action==='delete'&&q)confirmDelete(q);});
    document.addEventListener('click',e=>{const b=e.target.closest('[data-image]');if(!b)return;$('image-large').src=b.dataset.image;$('image-large').alt=b.dataset.alt;$('image-caption').textContent=b.dataset.alt;$('image-dialog').showModal();});
    $('image-close').onclick=()=>$('image-dialog').close();
    filterTrigger.onclick=()=>{
    const applied={kind:workspace.kindFilter,mastery:workspace.statusFilter,period:workspace.datePreset};
    for(const input of filterForm.querySelectorAll('input[type="radio"]')){
      input.checked=input.value===applied[input.name];
    }
    $('date-from').value=workspace.datePreset==='custom'?workspace.dateFrom:'';
    $('date-to').value=workspace.datePreset==='custom'?workspace.dateTo:'';
    for(const input of $('topic-options-filter').querySelectorAll('input')){
      input.checked=workspace.topicFilters.has(input.value);
    }
    filterDialog.showModal();
    filterTrigger.setAttribute('aria-expanded','true');
    filterForm.querySelector('.collection-filter-content').scrollTop=0;
    showCustomDates();
  };
    $('collection-filter-close').onclick=()=>filterDialog.close();
    filterDialog.addEventListener('click',event=>{
    if(event.target===filterDialog)filterDialog.close();
  });
    filterDialog.addEventListener('close',()=>{
    filterTrigger.setAttribute('aria-expanded','false');
  });
    window.addEventListener('resize',positionFilterDialog);
    filterForm.addEventListener('change',event=>{
    if(event.target.name==='period')showCustomDates();
  });
    $('reset-filter').onclick=()=>{
    filterForm.reset();
    showCustomDates();
  };
    filterForm.addEventListener('submit',event=>{
    event.preventDefault();
    const fields=new FormData(filterForm);
    workspace.kindFilter=fields.get('kind');
    workspace.statusFilter=fields.get('mastery');
    workspace.topicFilters=new Set(fields.getAll('topic'));
    setDateFilter(fields.get('period'),fields.get('date-from'),fields.get('date-to'));
    filterDialog.close();
    refreshFilteredList();
  });
    $('search-input').addEventListener('input',event=>{
    workspace.query=event.target.value;
    refreshFilteredList();
  });
    $('select-by-date').onclick=()=>{
    uploadsByDate=groupSubjectUploads();
    selectedUploadDates.clear();
    const latest=[...uploadsByDate.keys()].sort().at(-1);
    uploadCalendarMonth=latest?new Date(latest+'T12:00:00'):new Date();
    uploadCalendarMonth.setDate(1);
    $('upload-date-scope').textContent=subject(workspace.selectedSubject).name+' · 含错题与笔记';
    updateUploadCalendar();
    uploadDateDialog.showModal();
  };
    $('upload-calendar-prev').onclick=()=>moveUploadCalendarMonth(-1);
    $('upload-calendar-next').onclick=()=>moveUploadCalendarMonth(1);
    uploadCalendarDays.onclick=event=>{
    const button=event.target.closest('button[data-upload-date]');
    if(!button||button.disabled)return;
    const date=button.dataset.uploadDate;
    if(selectedUploadDates.has(date))selectedUploadDates.delete(date);
    else selectedUploadDates.add(date);
    updateUploadCalendar();
  };
    $('upload-date-cancel').onclick=()=>uploadDateDialog.close();
    uploadDateDialog.addEventListener('close',()=>{
    if(mobileLayout.matches)$('mobile-more').querySelector('summary').focus({preventScroll:true});
  });
    $('upload-date-apply').onclick=()=>{
    const items=[...selectedUploadDates].flatMap(date=>uploadsByDate.get(date)).sort(compareByUploadTime);
    if(!items.length)return;
    setDateFilter('all');
    workspace.currentPage=1;
    syncPageInURL();
    selectQuestions(items,filtered());
    uploadDateDialog.close();
  };
    try{listAnswersVisible=localStorage.getItem(listAnswersPreference)!=='false';}catch{}
    setListAnswersVisible(listAnswersVisible);
    listAnswerToggle.onclick=()=>{
    listAnswersVisible=!listAnswersVisible;
    setListAnswersVisible(listAnswersVisible);
    try{localStorage.setItem(listAnswersPreference,String(listAnswersVisible));}catch{}
  };
    $('question-list').addEventListener('click',event=>{
    const button=event.target.closest('.card-answer-toggle');
    if(!button)return;
    const show=button.getAttribute('aria-expanded')!=='true';
    button.setAttribute('aria-expanded',String(show));
    button.setAttribute('aria-label',show?'隐藏本题答案':'查看本题答案');
  });
    $('question-list').onchange=async e=>{const masteryId=e.target.dataset.masteryId;if(masteryId){const q=workspace.state.questions.find(q=>q.id===masteryId);if(!q)return;const mastered=e.target.checked;e.target.disabled=true;const ok=await commitMastery([masteryId],mastered);e.target.disabled=false;if(!ok){e.target.checked=!mastered;renderAll();return;}renderAll();toast(mastered?'已标记为已掌握':'已改回待复习');return;}const id=e.target.dataset.selectId;if(!id)return;e.target.checked?workspace.selectedIds.add(id):workspace.selectedIds.delete(id);syncCollectionSelection();renderSelection(collectionView.items);updatePreview(false,e.target.checked);};
    $('mark-mastered').onclick=()=>markSelected(true);
    $('mark-review').onclick=()=>markSelected(false);
    $('select-visible').onclick=()=>selectQuestions(collectionView.items);
    $('clear-selection').onclick=()=>{workspace.selectedIds.clear();renderList(collectionView.items);};
  }

export { changeSubject, renderAll, renderFilterSummary };
