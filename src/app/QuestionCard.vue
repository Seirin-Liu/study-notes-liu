<script setup>
import { computed } from 'vue';
import { icon, style, subject } from './00-core.js';
import { selectionOrder } from './21-collection-vue.js';
import { richQuestion, questionOptionsHTML } from './10-format.js';
import { NoteSchema } from './browser-services.js';

const props=defineProps(['question']);
const q=()=>props.question;
const order=computed(()=>selectionOrder.value.get(q().id));
const courseName=computed(()=>subject(q().subject).name);
const courseStyle=computed(()=>style(subject(q().subject)));
const topic=computed(()=>NoteSchema.topicName(q().subject,q().topic));
const source=computed(()=>NoteSchema.questionSource(q()));
const answerId=computed(()=>'list-answer-'+q().id);
const body=computed(()=>richQuestion(q())+questionOptionsHTML(q()));
const answer=computed(()=>richQuestion(q(),'answer'));
const uploadLabel=computed(()=>(q().demo?'示例题 · ':'')+'上传于 '+
  (q().createdAt?new Date(q().createdAt).toLocaleDateString('zh-CN'):''));
const renderIcon=icon;
</script>

<template>
  <article class="question-card" :class="{selected: !!order}">
    <div class="card-top">
      <label class="question-select">
        <input type="checkbox" :checked="!!order" :data-select-id="question.id" :aria-label="'选择题目：'+topic">
        <span>本次打印</span>
        <em v-if="order" class="selection-order">第 {{ order }} 题</em>
      </label>
      <div class="tags">
        <span class="tag subject" :style="courseStyle">{{ courseName }}</span>
        <span class="tag entry-kind-tag">{{ question.kind==='note'?'笔记':'错题' }}</span>
        <span v-if="source" class="tag entry-kind-tag">{{ source }}</span>
        <span class="topic-tag" :title="topic">{{ topic }}</span>
      </div>
      <span class="card-status" :class="{mastered:question.mastered}">{{ question.mastered?'✓ 已掌握':'○ 待复习' }}</span>
    </div>
    <div class="question-text" v-html="body"></div>
    <div v-if="question.answer" :id="answerId" class="card-answer" tabindex="0">
      <b>答案</b><span class="card-answer-content" v-html="answer"></span><span class="card-answer-placeholder">移到此处查看</span>
    </div>
    <div class="card-bottom">
      <small>{{ uploadLabel }}</small>
      <div class="card-actions">
        <button v-if="question.answer" type="button" class="card-answer-toggle" aria-label="查看本题答案" aria-expanded="false" :aria-controls="answerId" v-html="renderIcon('eye')"></button>
        <button type="button" class="review-toggle" data-action="toggle-solution" :data-id="question.id" aria-expanded="false" :aria-controls="'solution-'+question.id" title="展开或收起解析">
          <span v-html="renderIcon('book')"></span><span>解析</span><i class="chevron" aria-hidden="true"></i>
        </button>
        <label class="mastery-switch" title="点一下切换已掌握">
          <input type="checkbox" role="switch" class="mastery-toggle" :checked="!!question.mastered" :data-mastery-id="question.id" :aria-label="topic+'：已掌握'">
          <span class="mastery-track" aria-hidden="true"></span><span class="mastery-label">{{ question.mastered?'已掌握':'待复习' }}</span>
        </label>
        <button type="button" data-action="edit" :data-id="question.id"><span v-html="renderIcon('edit')"></span>编辑</button>
        <button type="button" class="delete" data-action="delete" :data-id="question.id" aria-label="删除题目" v-html="renderIcon('trash')"></button>
      </div>
    </div>
    <div :id="'solution-'+question.id" class="card-solution" hidden><div class="solution-body"></div></div>
  </article>
</template>
