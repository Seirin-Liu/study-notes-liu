<script setup>
import { reviewView } from '../app/65-review.js';
import ReviewQuestion from '../app/ReviewQuestion.vue';
import TopicChoices from '../app/TopicChoices.vue';
</script>

<template>
  <section id="review-panel" class="collection-panel" aria-labelledby="review-title">
    <header id="review-setup-heading" class="review-heading">
      <h1 id="review-title">错题复习</h1>
      <button id="review-history-button" type="button" class="secondary" aria-haspopup="dialog" aria-controls="review-history-dialog"><i data-icon="history"></i>历史复习记录</button>
    </header>
    <form id="review-form" class="review-options">
      <div class="review-fields">
        <label>学科 <select id="review-subject" aria-label="学科">
            <option value="">全部学科</option>
          </select></label>
        <label>复习顺序 <select id="review-order" aria-label="复习顺序">
            <option value="sequential">按顺序</option>
            <option value="random">随机</option>
          </select></label>
        <label>题目数量 <select id="review-count" aria-label="题目数量">
            <option value="all">全部</option>
            <option value="5">5 道</option>
            <option value="10">10 道</option>
            <option value="15">15 道</option>
            <option value="20">20 道</option>
          </select></label>
      </div>
      <details id="review-topics" class="review-topics" hidden>
        <summary class="dropdown-control"><span>题目类别</span><span id="review-topic-summary">全部类别</span><span class="dropdown-chevron" aria-hidden="true"></span></summary>
        <div id="review-topic-options" role="group" aria-label="选择复习类别"><TopicChoices v-if="reviewView.scope" :key="reviewView.scope" :choices="reviewView.topics" /></div>
      </details>
      <div class="review-start-row">
        <p id="review-status" role="status">正在连接本地题库…</p>
        <button id="review-start" type="submit" class="primary" disabled><i data-icon="book"></i>开始复习</button>
      </div>
    </form>
    <p id="review-message" class="review-message" role="alert"></p>
    <p id="review-missing"></p>
    <div id="review-results" class="question-list" role="region" aria-label="当前复习题目" tabindex="0" hidden>
      <ReviewQuestion v-if="reviewView.question" :key="reviewView.question.question.id" v-bind="reviewView.question" />
      <p v-else-if="reviewView.empty" class="review-empty">本次记录里的题目已全部移除。</p>
    </div>
    <nav id="review-pagination" aria-label="复习题目切换" hidden>
      <div id="review-progress">
        <span id="review-progress-label"></span>
        <span id="review-accuracy" role="status"></span>
      </div>
      <div class="review-navigation-controls">
        <button id="review-next" type="button" class="primary">下一题</button>
        <button id="review-prev" type="button" class="secondary">上一题</button>
        <button id="review-exit" type="button" class="secondary">返回选题</button>
      </div>
    </nav>
  </section>
</template>
