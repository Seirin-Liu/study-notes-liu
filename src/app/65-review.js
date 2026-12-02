// 复习范围、作答反馈和从本机历史记录续做。
  let refreshReviewPage;
  function renderReviewRoute(){
    const active=location.pathname==='/review';
    $('review-panel').hidden=!active;
    $('library-workbench').hidden=active;
    const nav=$('review-nav');
    nav.classList.toggle('active',active);
    if(active){
      overviewVisible=false;
      nav.setAttribute('aria-current','page');
      $('subject-nav').querySelector('button.active')?.classList.remove('active');
      document.title='错题复习 · 比格多栋';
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

  const reviewNode=Vue.h;
  const paintReview=Vue.render;

  function ReviewQuestion({question,position,response,solutionOpen}){
    const h=reviewNode;
    const choices=reviewAnswerOptions(question);
    const singleChoice=question.answerType==='single-choice';
    const changed=response&&response.correctAnswer!==(choices.length?question.answer:null);
    const fields=[['answer','答案'],['explanation','解析'],['equation','方程式'],['notes','备注']];
    const solution=!choices.length||response?fields.filter(([key])=>question[key]).map(([key,label])=>
      h('div',{key},[h('b',label),h('span',{innerHTML:richQuestion(question,key)})])):[];

    const options=choices.map(key=>{
      const selected=response?.choice===key;
      const correct=!!response&&question.answer===key;
      const descriptionId='review-option-text-'+key;
      return h('div',{key,class:['review-choice',{correct,incorrect:selected&&!correct}],'data-review-option':key},[
        h('button',{type:'button',class:'review-choice-button','aria-pressed':String(selected),
          disabled:!!response,'aria-describedby':singleChoice?descriptionId:null},key),
        singleChoice?h('div',{id:descriptionId,class:'review-choice-text',innerHTML:richContent(question,question.options[key])}):null,
        correct||selected?h('span',{class:'review-choice-label'},correct?'正确答案':'你的选择'):null
      ]);
    });

    let feedback;
    if(response){
      const message=response.correctAnswer===null?(response.correct?'已记录做对。':'已记录做错。'):
        response.correct?'答对了。':(changed?'答错了。当时的正确答案是 ':'答错了。正确答案是 ')+response.correctAnswer+'。';
      feedback=h('p',{class:['review-answer-feedback',response.correct?'correct':'incorrect'],role:'status',tabindex:-1},message);
    }
    const grade=(value,iconName,label)=>h('button',{
      type:'button',class:'secondary','data-review-grade':value,innerHTML:icon(iconName)+label
    });
    return h('article',{class:'question-card review-card','data-review-question':question.id},[
      h('h2',{tabindex:-1},`第 ${position+1} 题 · ${subject(question.subject).name} · ${NoteSchema.topicName(question.subject,question.topic)}`),
      h('div',{class:'question-text',innerHTML:richQuestion(question)}),
      choices.length?h('div',{class:['review-choices',singleChoice?'review-single-choice':'review-judgment'],
        role:'group','aria-label':singleChoice?'单选题':'判断题'},options):null,
      feedback,
      changed?h('p',{class:'review-answer-updated'},'题库中的答案已更新，本次得分保留原作答结果。'):null,
      solution.length?h('details',{class:'review-solution',open:!!solutionOpen},[h('summary','查看答案和解析'),...solution]):null,
      !choices.length&&!response?h('div',{class:'review-self-grade',role:'group','aria-label':'记录本题结果'},[
        grade('right','check','做对了'),grade('wrong','close','做错了')
      ]):null
    ]);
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

  function initReview(){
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
      paintReview(scope?reviewNode(Vue.Fragment,{key:scope},subject(scope).topics.map(topic=>
        reviewNode('label',{class:'topic-option',key:topic},[
          reviewNode('input',{type:'checkbox',value:topic}),
          reviewNode('span',NoteSchema.topicName(scope,topic))
        ])
      )):null,topicOptions);
      for(const input of topicOptions.querySelectorAll('input'))input.checked=false;
    }

    function selectedTopics(){
      return [...topicOptions.querySelectorAll('input:checked')].map(input=>input.value);
    }

    function questionPool(scope,selected){
      return state.questions.filter(question=>question.kind!=='note'&&
        (!scope||question.subject===scope)&&(!selected.length||selected.includes(question.topic)));
    }

    function updateControls(){
      if(!record){
        const selected=selectedTopics();
        $('review-topic-summary').textContent=selected.length?`已选 ${selected.length} 类`:'全部类别';
        const available=questionPool(selector.value,selected).length;
        $('review-status').textContent=!ready?'正在连接本地题库…':available?`符合条件的错题 ${available} 道`:'当前范围暂无错题。';
        start.disabled=busy||!ready||!available;
      }
      historyButton.disabled=busy;
      historyDeleteAll.disabled=busy||!historyList.childElementCount;
      historyList.setAttribute('aria-busy',String(busy));
      prev.disabled=busy||previousPosition===undefined;
      next.disabled=busy||nextPosition===undefined;
      exit.disabled=busy;
      results.inert=busy;
      results.setAttribute('aria-busy',String(busy));
    }

    function indexReviewQuestions(){
      if(indexedQuestions!==state.questions){
        indexedQuestions=state.questions;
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
      renderedQuestions=state.questions;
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
        paintReview(null,results);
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
        paintReview(reviewNode('p',{class:'review-empty'},'本次记录里的题目已全部移除。'),results);
        return;
      }
      const {question,position}=current;
      const response=record.responses.find(entry=>entry.questionId===question.id);
      const previousCard=results.firstElementChild;
      const sameQuestion=previousCard?.dataset.reviewQuestion===question.id;
      const solutionOpen=sameQuestion&&previousCard.querySelector('.review-solution[open]');
      paintReview(reviewNode(ReviewQuestion,{key:question.id,question,position,response,solutionOpen:!!solutionOpen}),results);
      if(!sameQuestion)results.scrollTop=0;
    }

    function openRecord(nextRecord,focus){
      if(record?.id!==nextRecord.id){
        selector.value=nextRecord.subject;
        syncDropdown('review-subject');
        renderReviewTopics();
        for(const input of topicOptions.querySelectorAll('input')){
          input.checked=nextRecord.topics.includes(input.value);
        }
        order.value=nextRecord.order;
        syncDropdown('review-order');
      }
      record=nextRecord;
      const url=new URL(location.href);
      url.searchParams.set('session',record.id);
      history.replaceState(history.state,'',url.pathname+url.search);
      topics.open=false;
      showQuestion();
      results.inert=false;
      if(focus==='feedback')results.querySelector('.review-answer-feedback')?.focus({preventScroll:true});
      if(focus==='question'){
        const heading=results.querySelector('h2');
        heading?.focus({preventScroll:true});
      }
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
        if(!routeChanged)onSuccess(data);
      }catch(error){
        routeChanged=location.href!==page;
        if(!routeChanged){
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
        if(routeChanged&&location.pathname==='/review')refreshReviewPage();
        else{
          if(location.pathname==='/review'&&state.questions!==renderedQuestions)showQuestion();
          updateControls();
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
    });
    prev.onclick=()=>move(previousPosition);
    next.onclick=()=>move(nextPosition);
    exit.onclick=()=>{
      const url=new URL(location.href);
      url.searchParams.delete('session');
      history.replaceState(history.state,'',url.pathname+url.search);
      message.textContent='';
      refreshReviewPage();
      setupHeading.scrollIntoView({block:'start'});
      start.focus({preventScroll:true});
    };

    let displayedHistory=[];
    function openHistory(){
      if(busy)return;
      historyDialog.showModal();
      historyStatus.textContent='正在读取复习记录…';
      displayedHistory=[];
      paintReview(null,historyList);
      perform(()=>reviewRequest(),renderHistory);
    }

    function renderHistory({records}){
      historyStatus.textContent=records.length?'':'还没有复习记录。';
      displayedHistory=records;
      const h=reviewNode;
      paintReview(h(Vue.Fragment,records.map(saved=>{
        const scope=reviewScopeLabel(saved);
        const time=timeFormat.format(new Date(saved.updatedAt));
        const categories=saved.topics.map(id=>NoteSchema.topicName(saved.subject,id)).join('、');
        return h('li',{key:saved.id},[
          h('button',{type:'button',class:'review-history-open','data-review-session':saved.id},[
            h('span',{class:'review-history-description'},[
              h('strong',scope+' · '+saved.total+' 题'),
              h('time',{datetime:saved.updatedAt},time),
              categories?h('small',categories):null,
              h('small',[`第 ${saved.position+1} / ${saved.total} 题 · 已作答 ${saved.answered} 道 `,
                h('span',{class:'review-history-accuracy'},reviewAccuracy(saved))])
            ]),
            h('span',{class:'review-history-continue',innerHTML:(saved.answered===saved.total?'查看':'继续')+icon('chevron-right')})
          ]),
          h('button',{type:'button',class:'secondary review-history-delete','data-review-delete':saved.id,
            'aria-label':'删除复习记录 '+scope+' '+time,innerHTML:icon('trash')+'删除'})
        ]);
      })),historyList);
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
            historyStatus.textContent=historyList.childElementCount?'已删除复习记录。':'还没有复习记录。';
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
    });

    selector.onchange=()=>{renderReviewTopics();updateControls();};
    topicOptions.onchange=updateControls;
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if(busy||!ready)return;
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
    });

    $('review-nav').addEventListener('click',event=>{
      if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      if(editing){toast('请先保存或取消当前编辑。');return;}
      if(location.pathname==='/review')return;
      if(selectedSubject&&selector.value!==selectedSubject){
        selector.value=selectedSubject;
        syncDropdown('review-subject');
        renderReviewTopics();
      }
      history.pushState(null,'','/review');
      selectSubject('',false);
    });

    refreshReviewPage=()=>{
      const requested=new URLSearchParams(location.search).get('session');
      if(ready&&requested&&requested!==record?.id&&!busy){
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
