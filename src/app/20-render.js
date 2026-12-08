// 题库列表、学科导航与首页概览的 HTML 生成。
import { router } from "../router.js";
import { $, esc, filtered, icon, iconPaths, localDate, renderSelection, subject, subjects, workspace } from "./00-core.js";
import { richQuestion } from "./10-format.js";
import { overviewDashboard } from "./19-overview-vue.js";
import { syncCollectionSelection } from "./21-collection-vue.js";
import { schedulePreview } from "./50-editor.js";
import { reviewAccuracy } from "./65-review.js";
import { scrollToQuestionListEnd } from "./75-scroll.js";
import { NoteSchema } from "./browser-services.js";
import * as Vue from "vue";

  let summarizedQuestions, librarySummary;
  function summarizeLibrary(){
    if(summarizedQuestions===workspace.state.questions)return librarySummary;
    const bySubject=new Map(), wrongBySubject=new Map(), topicCounts=new Map(), byDay=new Map();
    const increment=(map,key)=>map.set(key,(map.get(key)||0)+1);
    for(const q of workspace.state.questions){
      increment(bySubject,q.subject);
      increment(byDay,localDate(q.createdAt));
      if(q.kind==='note')continue;
      increment(wrongBySubject,q.subject);
      const key=q.subject+'|'+q.topic;
      const item=topicCounts.get(key)||{subject:q.subject,topic:NoteSchema.topicName(q.subject,q.topic),count:0};
      item.count++;
      topicCounts.set(key,item);
    }
    const topics=[...topicCounts.values()].sort((a,b)=>b.count-a.count||a.topic.localeCompare(b.topic,'zh-CN')).slice(0,8);
    summarizedQuestions=workspace.state.questions;
    return librarySummary={bySubject,wrongBySubject,topicCounts,topics,byDay};
  }
  export const sidebar=Vue.shallowReactive({courses:[],selected:'',reviewActive:false});

  function renderNav(){
    document.body.classList.toggle('subject-selected',!!workspace.selectedSubject);
    document.body.classList.toggle('overview-mode',!workspace.selectedSubject);
    const course=workspace.selectedSubject?subject(workspace.selectedSubject):null;
    $('page-title').textContent=course?course.name+'错题':'';
    $('page-title-icon').innerHTML=course?icon(course.icon):'';
    const {bySubject}=summarizeLibrary();
    const courses=[
      {id:'',name:'题库总览',icon:iconPaths.book,count:workspace.state.questions.length},
      ...subjects.map(course=>({
        id:course.id,name:course.name,icon:iconPaths[course.icon]||iconPaths.book,
        count:bySubject.get(course.id)||0
      }))
    ];
    Object.assign(sidebar,{courses,selected:workspace.selectedSubject,reviewActive:router.currentRoute.value.name==='review'});
  }

  function dailyUploadData(byDay,localDay){
    const days=Array.from({length:30},(_,index)=>{
      const date=new Date(localDay+'T12:00:00');
      date.setDate(date.getDate()-(29-index));
      const key=localDate(date);
      return {key,count:byDay.get(key)||0,tick:[0,9,19,29].includes(index)?key.slice(5):''};
    });
    const max=Math.max(1,...days.map(day=>day.count));
    const total=days.reduce((sum,day)=>sum+day.count,0);
    return {days,max,total,label:days.map(day=>day.key+'：'+day.count+' 道').join('；')};
  }
  // Two different situations, two different messages: a subject that holds no
  // questions at all needs an entry point, not advice about filters.
  function hasActiveFilter(){
    return !!(workspace.query||workspace.topicFilters.size||workspace.kindFilter||workspace.statusFilter||workspace.dateFrom||workspace.dateTo);
  }
  function emptyStateHTML(){
    const name=workspace.selectedSubject?subject(workspace.selectedSubject).name:'这里';
    if(!workspace.state.questions.some(q=>q.subject===workspace.selectedSubject)){
      return `<div class="empty-state"><div class="empty-icon">${icon('book')}</div><h3>${esc(name)}还没有错题</h3><p>录入第一道题后，可以在这里勾选并打印。</p><button type="button" class="primary empty-cta" data-action="add">${icon('plus')}录入第一道${esc(name)}错题</button></div>`;
    }
    if(hasActiveFilter()){
      return `<div class="empty-state"><div class="empty-icon">${icon('search')}</div><h3>没有符合筛选条件的题目</h3><p>${esc(name)}共有 ${workspace.state.questions.filter(q=>q.subject===workspace.selectedSubject).length} 道题，换个条件或清空筛选再看看。</p><button type="button" class="secondary empty-cta" data-action="reset-filter">${icon('rotate')}重置筛选</button></div>`;
    }
    return `<div class="empty-state"><div class="empty-icon">${icon('book')}</div><h3>还没有错题</h3><p>录入第一道题后，可以在这里勾选并打印。</p><button type="button" class="primary empty-cta" data-action="add">${icon('plus')}录入错题</button></div>`;
  }
  function paginateQuestions(items,page){
    const pageSize=10;
    const pageCount=Math.max(1,Math.ceil(items.length/pageSize));
    const pageNumber=Math.min(page,pageCount);
    return {pageNumber,pageCount,pageItems:items.slice((pageNumber-1)*pageSize,pageNumber*pageSize)};
  }
  function subjectPieData(counts){
    const palette=['#4a89d4','#9ec5ed','#7392b7','#c0d9f0','#acc2d8','#627b99'];
    const rows=subjects.map((course,index)=>({
      name:course.name,count:counts.get(course.id)||0,color:palette[index]
    }));
    const total=rows.reduce((sum,row)=>sum+row.count,0);
    const point=angle=>[50+50*Math.sin(angle),50-50*Math.cos(angle)].join(' ');
    let end=0;
    const slices=[];
    for(const row of rows){
      row.percent=total?(100*row.count/total).toFixed(1)+'%':'0.0%';
      if(!row.count)continue;
      const hint=row.name+' · '+row.count+' 道 · '+row.percent;
      const start=end;
      end+=row.count;
      const path=row.count===total?null:
        `M 50 50 L ${point(2*Math.PI*start/total)} A 50 50 0 ${row.count>total/2?1:0} 1 ${point(2*Math.PI*end/total)} Z`;
      slices.push({...row,hint,path});
    }
    return {rows,total,slices};
  }
  function updateOverviewChartTooltip(event){
    const target=event.type==='pointermove'?event.target.closest('[data-chart-hint]'):null;
    const activePlot=target?.closest('[data-overview-plot]');
    for(const plot of event.currentTarget.querySelectorAll('[data-overview-plot]')){
      const tooltip=plot.querySelector('.overview-chart-tooltip');
      tooltip.hidden=plot!==activePlot;
      if(plot!==activePlot)continue;
      const hint=target.dataset.chartHint;
      if(tooltip.textContent!==hint)tooltip.textContent=hint;
      const gap=12, edge=8;
      const bounds=plot.getBoundingClientRect();
      const width=tooltip.offsetWidth, height=tooltip.offsetHeight;
      const viewportWidth=document.documentElement.clientWidth;
      const viewportHeight=document.documentElement.clientHeight;
      const left=Math.max(edge,Math.min(event.clientX+gap,viewportWidth-width-edge));
      const below=event.clientY+gap;
      const top=below+height<=viewportHeight-edge?below:Math.max(edge,event.clientY-gap-height);
      tooltip.style.left=(left-bounds.left-plot.clientLeft)+'px';
      tooltip.style.top=(top-bounds.top-plot.clientTop)+'px';
    }
  }

  const overviewView=Vue.shallowReactive({visible:false});
  let reviewStatsRequest;

  async function refreshOverviewReview(){
    if(!overviewView.visible||document.hidden||reviewStatsRequest)return;
    const request=new AbortController();
    reviewStatsRequest=request;
    const timeout=setTimeout(()=>request.abort(),10000);
    let text;
    try{
      const response=await fetch('/api/review-stats',{signal:request.signal});
      if(!response.ok)throw Error('读取复习统计失败');
      const totals=await response.json();
      text=`${totals.sessions} 轮复习 · 已作答 ${totals.answered} 道 · ${reviewAccuracy(totals)}`;
    }catch{
      text='暂时无法读取复习记录。';
    }finally{clearTimeout(timeout);}
    if(reviewStatsRequest!==request)return;
    reviewStatsRequest=undefined;
    overviewDashboard.reviewText=text;
  }

  function reviewStatsChanged(){
    reviewStatsRequest?.abort();
    reviewStatsRequest=undefined;
    refreshOverviewReview();
  }

  export function pauseOverview(){overviewView.visible=false;}

  function renderOverview(){
    const entering=!overviewView.visible&&!workspace.selectedSubject;
    overviewView.visible=!workspace.selectedSubject;
    if(!overviewView.visible)return;
    overviewDashboard.library=summarizeLibrary();
    overviewDashboard.day=localDate(new Date());
    if(entering)refreshOverviewReview();
  }
  let stopListEndScroll=()=>{};
  function paginationPages(pageCount,page){
    if(pageCount<=7)return Array.from({length:pageCount},(_,i)=>i+1);
    if(page<=4)return [1,2,3,4,5,null,pageCount];
    if(page>=pageCount-3)return [1,null,pageCount-4,pageCount-3,pageCount-2,pageCount-1,pageCount];
    return [1,null,page-1,page,page+1,null,pageCount];
  }

  // 卡片内展开的解析内容：解析 + 方程式 + 备注
  const solutionCache=new WeakMap();
  function revealCardSolution(panel,question){
    const body=panel.querySelector('.solution-body');
    if(!body.childElementCount){
      if(!solutionCache.has(question))solutionCache.set(question,solutionHTML(question));
      body.innerHTML=solutionCache.get(question);
    }
  }
  function solutionHTML(q){
    const parts=[];
    if(q.explanation)parts.push(`<section><h4>解析</h4><div>${richQuestion(q,'explanation')}</div></section>`);
    if(q.equation)parts.push(`<section><h4>方程式</h4><div>${richQuestion(q,'equation')}</div></section>`);
    if(q.notes)parts.push(`<section><h4>备注</h4><div>${richQuestion(q,'notes')}</div></section>`);
    return parts.length?parts.join(''):'<p class="solution-empty">这道题还没有填写解析。</p>';
  }
  // 页码写入地址栏，刷新或分享链接后可恢复
  function syncPageInURL(){
    if(!workspace.selectedSubject)return;
    const route=router.currentRoute.value;
    const page=workspace.currentPage>1?String(workspace.currentPage):undefined;
    if(route.name==='collection' && route.query.page!==page){
      void router.replace({query:{...route.query,page}});
    }
  }
  function readPageFromURL(){
    const value=Number(router.currentRoute.value.query.page);
    return Number.isFinite(value)&&value>0?Math.floor(value):1;
  }
  const collectionView=Vue.shallowReactive({items:[],pageItems:[],pageCount:1,pages:[],emptyState:''});
  function renderList(items=filtered(),refreshPreview=true){
    stopListEndScroll();
    const {pageNumber,pageCount,pageItems}=paginateQuestions(items,workspace.currentPage);
    // A direct link can target page 2 before the first library response arrives.
    if(workspace.ready)workspace.currentPage=pageNumber;
    Object.assign(collectionView,{items,pageItems,pageCount,pages:paginationPages(pageCount,pageNumber),
      emptyState:workspace.selectedSubject&&!pageItems.length?emptyStateHTML():''});
    renderOverview();
    syncCollectionSelection();
    renderSelection(items);
    if(refreshPreview)schedulePreview();
  }

  export function bindQuestionList(signal){
    signal.addEventListener('abort',()=>{stopListEndScroll();reviewStatsRequest?.abort();reviewStatsRequest=undefined;},{once:true});
    $('overview').addEventListener('pointermove',updateOverviewChartTooltip,{signal});
    $('overview').addEventListener('pointerleave',updateOverviewChartTooltip,{signal});
    document.addEventListener('visibilitychange',refreshOverviewReview,{signal});
    window.addEventListener('pageshow',event=>{
    if(event.persisted)refreshOverviewReview();
  },{signal});
    $('question-pagination').onclick=event=>{
    const button=event.target.closest('[data-page]');
    if(!button||button.disabled)return;
    const page=Number(button.dataset.page);
    if(page===workspace.currentPage)return;
    workspace.currentPage=page;
    renderList(collectionView.items,false);
    syncPageInURL();
    if(event.detail===0){
      const pagination=event.currentTarget;
      Vue.nextTick(()=>pagination.querySelector('[aria-current="page"]')?.focus({preventScroll:true}));
    }
    Vue.nextTick(()=>{if(!signal.aborted)stopListEndScroll=scrollToQuestionListEnd();});
  };
  }

export { collectionView, overviewView, readPageFromURL, renderList, renderNav, revealCardSolution, reviewStatsChanged, syncPageInURL };
export { dailyUploadData, subjectPieData };
