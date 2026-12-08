// 复习范围、作答反馈和从本机历史记录续做。
import { router } from "../router.js";
import { $, compareByUploadTime, icon, id, subject, subjects, toast, workspace } from "./00-core.js";
import { richContent, richQuestion } from "./10-format.js";
import { syncDropdown } from "./15-dropdowns.js";
import { overviewView } from "./20-render.js";
import { topicChoices } from "./21-collection-vue.js";
import { showConfirm } from "./50-editor.js";
import { NoteSchema } from "./browser-services.js";
import * as Vue from "vue";

  let refreshReviewPage;
  function renderReviewRoute(){
    const active=router.currentRoute.value.name==='review';
    const nav=$('review-nav');
    nav.classList.toggle('active',active);
    if(active){
      overviewView.visible=false;
      nav.setAttribute('aria-current','page');
      refreshReviewPage();
    }else{
      nav.removeAttribute('aria-current');
      document.body.classList.remove('review-in-progress');
      $('review-history-dialog').close();
    }
    return active;
  }

  function reviewAnswerOptions(question){
    if(question.answerType==='judgment')return NoteSchema.judgmentAnswers;
    if(question.answerType==='single-choice')return NoteSchema.optionKeys;
    return [];
  }

  export const reviewView=Vue.shallowReactive({
    topics:[],scope:'',question:null,empty:false,history:[]
  });
  const afterRender=Vue.nextTick;

  function reviewQuestionData({question,position,response,solutionOpen}){
    const keys=reviewAnswerOptions(question);
    const singleChoice=question.answerType==='single-choice';
    const changed=!!response&&response.correctAnswer!==(keys.length?question.answer:null);
    const fields=[['answer','答案'],['explanation','解析'],['equation','方程式'],['notes','备注']];
    const solution=!keys.length||response?fields.filter(([key])=>question[key]).map(([key,label])=>
      ({key,label,body:richQuestion(question,key)})):[];

    const choices=keys.map(key=>({
      key,selected:response?.choice===key,correct:!!response&&question.answer===key,
      body:singleChoice?richContent(question,question.options[key]):''
    }));
    let feedback='';
    if(response){
      feedback=response.correctAnswer===null?(response.correct?'已记录做对。':'已记录做错。'):
        response.correct?'答对了。':(changed?'答错了。当时的正确答案是 ':'答错了。正确答案是 ')+response.correctAnswer+'。';
    }
    return {
      question,response,solutionOpen,singleChoice,changed,solution,choices,feedback,
      heading:`第 ${position+1} 题 · ${subject(question.subject).name} · ${NoteSchema.topicName(question.subject,question.topic)}`,
      body:richQuestion(question),renderIcon:icon
    };
  }

  const reviewPercent=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:1});
  function reviewAccuracy({answered,correct}){
    return answered?`正确率 ${reviewPercent.format(correct/answered)}（${correct}/${answered}）`:'正确率 —';
  }

  function reviewScopeLabel(record){
    return (record.subject?subject(record.subject).name:'全部学科')+' · '+(record.order==='random'?'随机':'按顺序');
  }

  async function reviewRequest(suffix='',method='GET',body){
    const options=method==='GET'?{}:{
      method,headers:{'Content-Type':'application/json','X-Zhixu-Local':'1'},
      body:JSON.stringify(body),keepalive:method==='PATCH'
    };
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const response=await fetch('/api/review-sessions'+suffix,{...options,signal:controller.signal});
      const data=await response.json();
      if(response.status===404&&data.error==='未找到本地文件。')throw Error('本机服务需要更新。');
      if(!response.ok)throw Error(data.error||'无法连接本机复习服务。');
      return data;
    }finally{clearTimeout(timeout);}
  }

  function initReview(signal){
    const setupHeading=$('review-setup-heading');
    const form=$('review-form');
    const selector=$('review-subject');
    const topics=$('review-topics');
    const topicOptions=$('review-topic-options');
    const order=$('review-order');
    const count=$('review-count');
    const start=$('review-start');
    const results=$('review-results');
    const prev=$('review-prev');
    const next=$('review-next');
    const exit=$('review-exit');
    const pagination=$('review-pagination');
    const historyButton=$('review-history-button');
    const historyDialog=$('review-history-dialog');
    const historyStatus=$('review-history-status');
    const historyList=$('review-history-list');
    const historyClose=$('review-history-close');
    const historyDeleteAll=$('review-history-delete-all');
    const message=$('review-message');
    const timeFormat=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
    let record,current,previousPosition,nextPosition,pendingCreate,renderedQuestions;
    let busy=false;
    let indexedQuestions, questionsById, indexedSession;
    let entries=[], indicesByPosition;

    for(const entry of subjects)selector.add(new Option(entry.name,entry.id));

    function renderReviewTopics(){
      const scope=selector.value;
      topics.hidden=!scope;
      topics.open=false;
      reviewView.scope=scope;
      reviewView.topics=scope?topicChoices(subject(scope)):[];
      afterRender(()=>{
        for(const input of topicOptions.querySelectorAll('input'))input.checked=false;
      });
    }

    function selectedTopics(){
      return [...topicOptions.querySelectorAll('input:checked')].map(input=>input.value);
    }

    function questionPool(scope,selected){
      return workspace.state.questions.filter(question=>question.kind!=='note'&&
        (!scope||question.subject===scope)&&(!selected.length||selected.includes(question.topic)));
    }

    function updateControls(){
      if(!record){
        const selected=selectedTopics();
        $('review-topic-summary').textContent=selected.length?`已选 ${selected.length} 类`:'全部类别';
        const available=questionPool(selector.value,selected).length;
        $('review-status').textContent=!workspace.ready?'正在连接本地题库…':available?`符合条件的错题 ${available} 道`:'当前范围暂无错题。';
        start.disabled=busy||!workspace.ready||!available;
      }
      historyButton.disabled=busy;
      historyDeleteAll.disabled=busy||!reviewView.history.length;
      historyList.setAttribute('aria-busy',String(busy));
      prev.disabled=busy||previousPosition===undefined;
      next.disabled=busy||nextPosition===undefined;
      exit.disabled=busy;
      results.inert=busy;
      results.setAttribute('aria-busy',String(busy));
    }

    function indexReviewQuestions(){
      if(indexedQuestions!==workspace.state.questions){
        indexedQuestions=workspace.state.questions;
        questionsById=new Map();
        for(const question of indexedQuestions){
          if(question.kind!=='note')questionsById.set(question.id,question);
        }
        indexedSession=undefined;
      }
      if(indexedSession===record.id)return;
      indexedSession=record.id;
      entries=[];
      indicesByPosition=new Map();
      record.questionIds.forEach((id,position)=>{
        const question=questionsById.get(id);
        if(!question)return;
        indicesByPosition.set(position,entries.length);
        entries.push({question,position});
      });
    }

    function showQuestion(){
      renderedQuestions=workspace.state.questions;
      current=undefined;
      previousPosition=undefined;
      nextPosition=undefined;
      setupHeading.hidden=form.hidden=!!record;
      pagination.hidden=results.hidden=!record;
      document.body.classList.toggle('review-in-progress',!!record);
      if(!record){
        indexedSession=undefined;
        entries=[];
        indicesByPosition=undefined;
        $('review-missing').textContent='';
        reviewView.question=null;
        reviewView.empty=false;
        return;
      }

      indexReviewQuestions();
      let index=indicesByPosition.get(record.position);
      if(index===undefined){
        const firstAtOrAfter=entries.findIndex(entry=>entry.position>record.position);
        index=firstAtOrAfter===-1?entries.length-1:firstAtOrAfter;
      }
      current=entries[index];
      previousPosition=entries[index-1]?.position;
      nextPosition=entries[index+1]?.position;
      $('review-progress-label').textContent=current?`第 ${current.position+1} / ${record.total} 题`:`共 ${record.total} 题`;
      $('review-accuracy').textContent=`已作答 ${record.answered} / ${record.total} 道 · ${reviewAccuracy(record)}`;
      $('review-missing').textContent=entries.length<record.total?`已跳过 ${record.total-entries.length} 道从错题本移除的题。`:'';
      if(!current){
        reviewView.question=null;
        reviewView.empty=true;
        return;
      }
      const {question,position}=current;
      const response=record.responses.find(entry=>entry.questionId===question.id);
      const previousCard=results.firstElementChild;
      const sameQuestion=previousCard?.dataset.reviewQuestion===question.id;
      const solutionOpen=sameQuestion&&previousCard.querySelector('.review-solution[open]');
      reviewView.empty=false;
      reviewView.question=reviewQuestionData({question,position,response,solutionOpen:!!solutionOpen});
      if(!sameQuestion)afterRender(()=>{results.scrollTop=0;});
    }

    function openRecord(nextRecord,focus){
      if(record?.id!==nextRecord.id){
        selector.value=nextRecord.subject;
        syncDropdown('review-subject');
        renderReviewTopics();
        afterRender(()=>{
          for(const input of topicOptions.querySelectorAll('input')){
            input.checked=nextRecord.topics.includes(input.value);
          }
        });
        order.value=nextRecord.order;
        syncDropdown('review-order');
      }
      record=nextRecord;
      const route=router.currentRoute.value;
      if(route.query.session!==record.id)void router.replace({query:{...route.query,session:record.id}});
      topics.open=false;
      showQuestion();
      results.inert=false;
      if(focus)afterRender(()=>{
        const target=focus==='feedback'?'.review-answer-feedback':'h2';
        results.querySelector(target)?.focus({preventScroll:true});
      });
    }

    async function perform(request,onSuccess){
      if(busy)return;
      const page=location.href;
      let routeChanged=false;
      busy=true;
      message.textContent='';
      updateControls();
      try{
        const data=await request();
        routeChanged=location.href!==page;
        if(!routeChanged&&!signal.aborted)onSuccess(data);
      }catch(error){
        routeChanged=location.href!==page;
        if(!routeChanged&&!signal.aborted){
          const detail=error.name==='AbortError'?'连接超时。':error.message;
          const feedback=`复习记录操作失败。${detail}请重试。`;
          if(historyDialog.open)historyStatus.textContent=feedback;
          else{
            message.textContent=feedback;
            toast(feedback);
          }
        }
      }finally{
        busy=false;
        if(!signal.aborted){
          if(routeChanged&&location.pathname==='/review')refreshReviewPage();
          else{
            if(location.pathname==='/review'&&workspace.state.questions!==renderedQuestions)showQuestion();
            updateControls();
          }
        }
      }
    }

    function move(position){
      if(position===undefined||!record)return;
      const endpoint='/'+encodeURIComponent(record.id);
      perform(()=>reviewRequest(endpoint,'PATCH',{position}),saved=>openRecord(saved,'question'));
    }

    results.addEventListener('click',event=>{
      const option=event.target.closest('[data-review-option]');
      const grade=event.target.closest('[data-review-grade]');
      if((!option&&!grade)||!record||!current||event.target.closest('[data-image]'))return;
      const {id:questionId,answerType,answer}=current.question;
      if(record.responses.some(answer=>answer.questionId===questionId))return;
      const choice=option?.dataset.reviewOption??grade.dataset.reviewGrade;
      const endpoint='/'+encodeURIComponent(record.id);
      const correctAnswer=answerType==='text'?null:answer;
      perform(()=>reviewRequest(endpoint,'PATCH',{questionId,choice,answerType,correctAnswer}),saved=>openRecord(saved,'feedback'));
    },{signal});
    prev.onclick=()=>move(previousPosition);
    next.onclick=()=>move(nextPosition);
    exit.onclick=()=>{
      const route=router.currentRoute.value;
      void router.replace({query:{...route.query,session:undefined}});
      record=undefined;
      showQuestion();
      message.textContent='';
      updateControls();
      setupHeading.scrollIntoView({block:'start'});
      start.focus({preventScroll:true});
    };

    let displayedHistory=[];
    function openHistory(){
      if(busy)return;
      historyDialog.showModal();
      historyStatus.textContent='正在读取复习记录…';
      displayedHistory=[];
      reviewView.history=[];
      perform(()=>reviewRequest(),renderHistory);
    }

    function renderHistory({records}){
      historyStatus.textContent=records.length?'':'还没有复习记录。';
      displayedHistory=records;
      const rows=records.map(saved=>({
        ...saved,scope:reviewScopeLabel(saved),time:timeFormat.format(new Date(saved.updatedAt)),
        categories:saved.topics.map(id=>NoteSchema.topicName(saved.subject,id)).join('、'),
        accuracy:reviewAccuracy(saved)
      }));
      reviewView.history=rows;
    }

    function confirmHistoryDelete(button){
      const id=button.dataset.reviewDelete;
      const row=id?button.closest('li'):null;
      const endpoint=id?'/'+encodeURIComponent(id):'';
      showConfirm(
        row?'删除这条复习记录？':'删除全部复习记录？',
        row?'这轮的进度和作答记录将被永久删除。':'所有学科的复习进度和作答记录将被永久删除。',
        row?'删除记录':'全部删除',
        ()=>{
          if(!historyDialog.open)return;
          historyStatus.textContent='';
          perform(()=>reviewRequest(endpoint,'DELETE'),()=>{
            const neighbor=row?.nextElementSibling||row?.previousElementSibling;
            renderHistory({records:row?displayedHistory.filter(item=>item.id!==id):[]});
            historyStatus.textContent=reviewView.history.length?'已删除复习记录。':'还没有复习记录。';
            if(historyDialog.open)(neighbor?.querySelector('[data-review-delete]')||historyClose).focus();
          });
        }
      );
    }

    historyButton.onclick=openHistory;
    historyClose.onclick=()=>historyDialog.close();
    historyDeleteAll.onclick=()=>confirmHistoryDelete(historyDeleteAll);
    historyList.addEventListener('click',event=>{
      if(busy)return;
      const deletion=event.target.closest('[data-review-delete]');
      if(deletion){
        confirmHistoryDelete(deletion);
        return;
      }
      const button=event.target.closest('[data-review-session]');
      if(!button)return;
      const endpoint='/'+encodeURIComponent(button.dataset.reviewSession);
      perform(()=>reviewRequest(endpoint),saved=>{
        historyDialog.close();
        openRecord(saved,'question');
      });
    },{signal});

    selector.onchange=()=>{renderReviewTopics();updateControls();};
    topicOptions.onchange=updateControls;
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(busy||!workspace.ready)return;
      const scope=selector.value;
      const selected=selectedTopics();
      const orderValue=order.value;
      const pool=questionPool(scope,selected).sort(compareByUploadTime);
      const limit=count.value==='all'?pool.length:Math.min(Number(count.value),pool.length);
      if(!limit)return;
      const key=JSON.stringify([scope,selected,orderValue,limit,pool.map(question=>question.id)]);
      if(pendingCreate?.key!==key){
        // Keep the same order and ID if the connection drops before the server replies.
        if(orderValue==='random'){
          for(let index=0;index<limit;index++){
            const choice=index+Math.floor(Math.random()*(pool.length-index));
            [pool[index],pool[choice]]=[pool[choice],pool[index]];
          }
        }
        pendingCreate={key,payload:{id:id(),subject:scope,topics:selected,order:orderValue,
          questionIds:pool.slice(0,limit).map(question=>question.id)}};
      }
      perform(async()=>{
        const saved=await reviewRequest('','POST',pendingCreate.payload);
        pendingCreate=undefined;
        return saved;
      },saved=>openRecord(saved,'question'));
    },{signal});

    $('review-nav').addEventListener('click',event=>{
      if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      if(workspace.editing){toast('请先保存或取消当前编辑。');return;}
      if(location.pathname==='/review')return;
      if(workspace.selectedSubject&&selector.value!==workspace.selectedSubject){
        selector.value=workspace.selectedSubject;
        syncDropdown('review-subject');
        renderReviewTopics();
      }
      void router.push('/review');
    },{signal});

    signal.addEventListener('abort',()=>{
      document.body.classList.remove('review-in-progress');
      Object.assign(reviewView,{topics:[],scope:'',question:null,empty:false,history:[]});
    },{once:true});
    refreshReviewPage=()=>{
      const requested=router.currentRoute.value.query.session;
      if(workspace.ready&&requested&&requested!==record?.id&&!busy){
        record=undefined;
        showQuestion();
        perform(()=>reviewRequest('/'+encodeURIComponent(requested)),saved=>openRecord(saved));
        return;
      }
      if(!busy){
        if(!requested)record=undefined;
        showQuestion();
      }
      updateControls();
    };
  }

export { initReview, renderReviewRoute, reviewAccuracy };
