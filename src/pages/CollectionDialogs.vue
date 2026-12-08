<script setup>
import { computed, reactive, watch } from 'vue';
import { defaultKindFilter, subject, workspace } from '../app/00-core.js';
import { topicChoices } from '../app/21-collection-vue.js';
import { applyCollectionFilter, calendarView, filterView, positionFilterDialog } from '../app/40-selection.js';
import TopicChoices from '../app/TopicChoices.vue';
import UploadCalendar from '../app/UploadCalendar.vue';

const filterTopics=computed(()=>workspace.selectedSubject?topicChoices(subject(workspace.selectedSubject)):[]);
const fields=reactive({kind:defaultKindFilter,mastery:'',period:'all',from:'',to:'',topics:[]});

function reset(){
  Object.assign(fields,{kind:defaultKindFilter,mastery:'',period:'all',from:'',to:'',topics:[]});
}
watch(()=>filterView.open,open=>{
  if(!open)return;
  Object.assign(fields,{
    kind:workspace.kindFilter,mastery:workspace.statusFilter,period:workspace.datePreset,
    from:workspace.datePreset==='custom'?workspace.dateFrom:'',
    to:workspace.datePreset==='custom'?workspace.dateTo:'',
    topics:[...workspace.topicFilters]
  });
},{flush:'sync'});
watch(()=>fields.period,positionFilterDialog,{flush:'post'});
</script>

<template>
  <dialog id="collection-filter-dialog" aria-labelledby="collection-filter-title">
    <form id="collection-filter-form" method="dialog" @submit.prevent="applyCollectionFilter(fields)">
      <header class="collection-filter-header">
        <h2 id="collection-filter-title">筛选题目</h2>
        <button id="collection-filter-close" class="secondary" type="button" aria-label="关闭筛选" autofocus><i data-icon="close"></i></button>
      </header>
      <div class="collection-filter-content">
        <fieldset>
          <legend>条目类型</legend>
          <div class="topic-options">
            <label class="topic-option"><input name="kind" type="radio" v-model="fields.kind" value="question"><span>错题</span></label>
            <label class="topic-option"><input name="kind" type="radio" v-model="fields.kind" value="note"><span>笔记</span></label>
            <label class="topic-option"><input name="kind" type="radio" v-model="fields.kind" value=""><span>全部</span></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>掌握状态</legend>
          <div class="topic-options">
            <label class="topic-option"><input name="mastery" type="radio" v-model="fields.mastery" value=""><span>全部</span></label>
            <label class="topic-option"><input name="mastery" type="radio" v-model="fields.mastery" value="review"><span>待复习</span></label>
            <label class="topic-option"><input name="mastery" type="radio" v-model="fields.mastery" value="mastered"><span>已掌握</span></label>
          </div>
        </fieldset>
        <fieldset class="collection-filter-wide">
          <legend>上传时间</legend>
          <div class="topic-options">
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="all"><span>全部时间</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="today"><span>今天</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="yesterday"><span>昨天</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="week"><span>近 7 天</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="month30"><span>近 30 天</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="this-month"><span>本月</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="last-month"><span>上月</span></label>
            <label class="topic-option"><input name="period" type="radio" v-model="fields.period" value="custom"><span>自定义</span></label>
          </div>
          <div id="custom-dates" class="collection-filter-dates" :hidden="fields.period!=='custom'">
            <label>从 <input id="date-from" name="date-from" type="date" v-model="fields.from" aria-label="上传开始日期"></label>
            <label>至 <input id="date-to" name="date-to" type="date" v-model="fields.to" aria-label="上传结束日期"></label>
          </div>
        </fieldset>
        <fieldset class="collection-filter-wide">
          <legend>题目类别 <span>可多选</span></legend>
          <div id="topic-options-filter" class="topic-options">
            <TopicChoices :choices="filterTopics" v-model="fields.topics" name="topic" show-empty />
          </div>
        </fieldset>
      </div>
      <footer class="collection-filter-footer">
        <button id="reset-filter" type="button" class="secondary" @click="reset"><i data-icon="rotate"></i>重置</button>
        <button id="collection-filter-apply" type="submit" class="primary">应用筛选</button>
      </footer>
    </form>
  </dialog>
  <dialog id="upload-date-dialog" class="upload-date-dialog" aria-labelledby="upload-date-title" aria-describedby="upload-date-scope">
    <header>
      <h3 id="upload-date-title">按上传日期选择</h3>
      <p id="upload-date-scope"></p>
    </header>
    <section aria-label="上传日历">
      <div class="upload-calendar-nav">
        <button id="upload-calendar-prev" type="button" class="secondary" aria-label="上个月"><i data-icon="chevron-left"></i></button>
        <strong id="upload-calendar-month" aria-live="polite"></strong>
        <button id="upload-calendar-next" type="button" class="secondary" aria-label="下个月"><i data-icon="chevron-right"></i></button>
      </div>
      <div class="upload-calendar-weekdays" aria-hidden="true">
        <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
      </div>
      <div id="upload-calendar-days" class="upload-calendar-days" role="group" aria-labelledby="upload-calendar-month">
        <UploadCalendar v-bind="calendarView" />
      </div>
    </section>
    <footer>
      <p id="upload-date-summary" role="status"></p>
      <div>
        <button id="upload-date-cancel" type="button" class="secondary" autofocus><i data-icon="close"></i><span>取消</span></button>
        <button id="upload-date-apply" type="button" class="primary" disabled><i data-icon="check"></i><span>勾选题目</span></button>
      </div>
    </footer>
  </dialog>
</template>
