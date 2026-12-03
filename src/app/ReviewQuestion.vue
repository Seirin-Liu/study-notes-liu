<script setup>
defineProps(['question','heading','body','choices','singleChoice','response','changed','feedback','solution','solutionOpen','renderIcon']);
</script>

<template>
  <article class="question-card review-card" :data-review-question="question.id">
    <h2 tabindex="-1">{{ heading }}</h2>
    <div class="question-text" v-html="body"></div>
    <div v-if="choices.length" class="review-choices" :class="singleChoice?'review-single-choice':'review-judgment'" role="group" :aria-label="singleChoice?'单选题':'判断题'">
      <div v-for="option in choices" :key="option.key" class="review-choice" :class="{correct:option.correct,incorrect:option.selected&&!option.correct}" :data-review-option="option.key">
        <button type="button" class="review-choice-button" :aria-pressed="String(option.selected)" :disabled="!!response" :aria-describedby="singleChoice?'review-option-text-'+option.key:null">{{ option.key }}</button>
        <div v-if="singleChoice" :id="'review-option-text-'+option.key" class="review-choice-text" v-html="option.body"></div>
        <span v-if="option.correct||option.selected" class="review-choice-label">{{ option.correct?'正确答案':'你的选择' }}</span>
      </div>
    </div>
    <p v-if="response" class="review-answer-feedback" :class="response.correct?'correct':'incorrect'" role="status" tabindex="-1">{{ feedback }}</p>
    <p v-if="changed" class="review-answer-updated">题库中的答案已更新，本次得分保留原作答结果。</p>
    <details v-if="solution.length" class="review-solution" :open="solutionOpen">
      <summary>查看答案和解析</summary>
      <div v-for="field in solution" :key="field.key"><b>{{ field.label }}</b><span v-html="field.body"></span></div>
    </details>
    <div v-if="!choices.length&&!response" class="review-self-grade" role="group" aria-label="记录本题结果">
      <button type="button" class="secondary" data-review-grade="right"><span v-html="renderIcon('check')"></span>做对了</button>
      <button type="button" class="secondary" data-review-grade="wrong"><span v-html="renderIcon('close')"></span>做错了</button>
    </div>
  </article>
</template>
