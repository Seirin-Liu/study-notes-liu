// Vue owns the question cards, pagination and subject-specific filter choices.
  const {h:collectionNode,render:renderCollection}=Vue;
  const selectionOrder=Vue.shallowRef(new Map());

  function syncCollectionSelection(){
    selectionOrder.value=new Map([...selectedIds].map((id,index)=>[id,index+1]));
  }

  const collectionIcon=name=>collectionNode('span',{innerHTML:icon(name)});
  const QuestionCard={
    props:['question'],
    setup(props){
      const {h,computed}=Vue;
      const body=computed(()=>richQuestion(props.question)+questionOptionsHTML(props.question));
      const answer=computed(()=>richQuestion(props.question,'answer'));
      return ()=>{
        const q=props.question;
        const order=selectionOrder.value.get(q.id);
        const course=subject(q.subject);
        const topic=NoteSchema.topicName(q.subject,q.topic);
        const source=NoteSchema.questionSource(q);
        const answerId='list-answer-'+q.id;
        const action=(name,label,children,attrs={})=>h('button',{
          type:'button','data-action':name,'data-id':q.id,...attrs
        },children||label);

        return h('article',{class:['question-card',{selected:!!order}]},[
          h('div',{class:'card-top'},[
            h('label',{class:'question-select'},[
              h('input',{type:'checkbox',checked:!!order,'data-select-id':q.id,'aria-label':'选择题目：'+topic}),
              h('span','本次打印'),
              order?h('em',{class:'selection-order'},'第 '+order+' 题'):null
            ]),
            h('div',{class:'tags'},[
              h('span',{class:'tag subject',style:style(course)},course.name),
              h('span',{class:'tag entry-kind-tag'},q.kind==='note'?'笔记':'错题'),
              source?h('span',{class:'tag entry-kind-tag'},source):null,
              h('span',{class:'topic-tag',title:topic},topic)
            ]),
            h('span',{class:['card-status',{mastered:q.mastered}]},q.mastered?'✓ 已掌握':'○ 待复习')
          ]),
          h('div',{class:'question-text',innerHTML:body.value}),
          q.answer?h('div',{class:'card-answer',id:answerId,tabindex:0},[
            h('b','答案'),h('span',{class:'card-answer-content',innerHTML:answer.value}),
            h('span',{class:'card-answer-placeholder'},'移到此处查看')
          ]):null,
          h('div',{class:'card-bottom'},[
            h('small',(q.demo?'示例题 · ':'')+'上传于 '+(q.createdAt?new Date(q.createdAt).toLocaleDateString('zh-CN'):'')),
            h('div',{class:'card-actions'},[
              q.answer?h('button',{type:'button',class:'card-answer-toggle','aria-label':'查看本题答案',
                'aria-expanded':'false','aria-controls':answerId,innerHTML:icon('eye')}):null,
              action('toggle-solution','解析',[collectionIcon('book'),h('span','解析'),h('i',{class:'chevron','aria-hidden':'true'})],
                {class:'review-toggle','aria-expanded':'false','aria-controls':'solution-'+q.id,title:'展开或收起解析'}),
              h('label',{class:'mastery-switch',title:'点一下切换已掌握'},[
                h('input',{type:'checkbox',role:'switch',checked:!!q.mastered,'data-mastery-id':q.id,'aria-label':topic+'：已掌握'}),
                h('span',{class:'mastery-track','aria-hidden':'true'}),
                h('span',{class:'mastery-label'},q.mastered?'已掌握':'待复习')
              ]),
              action('edit','编辑',[collectionIcon('edit'),'编辑']),
              action('delete','删除题目',[collectionIcon('trash')],{class:'delete','aria-label':'删除题目'})
            ])
          ]),
          h('div',{class:'card-solution',id:'solution-'+q.id,hidden:true},[h('div',{class:'solution-body'})])
        ]);
      };
    }
  };

  function renderFilterTopics({id,topics}){
    const h=collectionNode;
    const choices=topics.map(topic=>h('label',{class:'topic-option',key:topic},[
      h('input',{name:'topic',type:'checkbox',value:topic}),
      h('span',NoteSchema.topicName(id,topic))
    ]));
    renderCollection(h(Vue.Fragment,choices.length?choices:[h('span',{class:'no-topics'},'暂无题目类别')]),$('topic-options-filter'));
    // The native form owns edits until Apply. Reopen with the applied values.
    for(const input of $('topic-options-filter').querySelectorAll('input'))input.checked=topicFilters.has(input.value);
  }
