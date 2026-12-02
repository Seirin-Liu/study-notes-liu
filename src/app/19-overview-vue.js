// The dashboard owns its DOM. Shared library state and navigation stay in the existing app.
  const overviewDashboard=Vue.shallowReactive({
    library:null,
    day:'',
    reviewText:'正在读取复习记录…'
  });

  let overviewDashboardApp;
  function mountOverviewDashboard(container){
    if(overviewDashboardApp)return;
    const {h,computed}=Vue;
    const statHeading=(title,description,extra)=>
      h('div',{class:'chart-heading'},[
        h('div',[h('h3',title),description&&h('p',description)]),
        extra
      ]);

    const ReviewStatistics={
      setup(){
        return ()=>h('section',{class:'category-chart overview-review'},[
          statHeading('复习统计',null,h('a',{href:'/review'},'前往复习 →')),
          h('p',{role:'status','data-overview-review':''},overviewDashboard.reviewText)
        ]);
      }
    };

    const DailyUploads={
      setup(){
        const markup=computed(()=>{
          // Include the local day so the rolling chart advances after midnight.
          return dailyUploadChart(overviewDashboard.library.byDay,overviewDashboard.day);
        });
        return ()=>h('div',{class:'overview-chart-host',innerHTML:markup.value});
      }
    };

    const SubjectDistribution={
      setup(){
        const markup=computed(()=>subjectPieChart(overviewDashboard.library.wrongBySubject));
        return ()=>h('div',{class:'overview-chart-host',innerHTML:markup.value});
      }
    };

    const TopicStatistics={
      setup(){
        return ()=>{
          const {topics,topicCounts}=overviewDashboard.library;
          const maximum=topics[0]?.count||1;
          const rows=topics.map(({subject:subjectId,topic,count})=>h('div',{
            class:'chart-row',key:subjectId+'|'+topic
          },[
            h('span',{class:'chart-subject'},subject(subjectId).name),
            h('span',{class:'chart-topic',title:topic},topic),
            h('span',{class:'chart-track'},[h('i',{style:{width:Math.max(8,Math.round(count/maximum*100))+'%'}})]),
            h('b',count)
          ]));
          return h('section',{class:'category-chart'},[
            statHeading('错题类别','按专题统计错题数量',h('span',topicCounts.size+' 个类别')),
            rows.length?h('div',{class:'chart-rows'},rows):
              h('p',{class:'chart-empty'},'录入题目后会显示类别统计')
          ]);
        };
      }
    };

    const SubjectLinks={
      setup(){
        return ()=>h('div',{class:'overview-grid'},subjects.map(({id,name,icon:iconName})=>
          h('button',{key:id,type:'button','data-subject':id,class:'overview-card'},[
            h('span',[h('span',{innerHTML:icon(iconName)}),' '+name]),
            h('strong',overviewDashboard.library.bySubject.get(id)||0),
            h('small','查看题目 →')
          ])
        ));
      }
    };

    overviewDashboardApp=Vue.createApp({
      render(){
        if(!overviewDashboard.library)return null;
        return [
          h(ReviewStatistics),
          h(DailyUploads),
          h('div',{class:'overview-breakdown'},[h(TopicStatistics),h(SubjectDistribution)]),
          h(SubjectLinks)
        ];
      }
    });
    overviewDashboardApp.mount(container);
  }
