<script setup>
import { icon } from '../app/00-core.js';
import { reviewView } from '../app/65-review.js';
import ReviewHistoryList from '../app/ReviewHistoryList.vue';
</script>

<template>
  <dialog id="review-history-dialog" aria-labelledby="review-history-title">
    <header class="review-heading">
      <h2 id="review-history-title">历史复习记录</h2>
      <div class="review-history-actions">
        <button id="review-history-delete-all" type="button" class="secondary review-history-delete" disabled><i data-icon="trash"></i>全部删除</button>
        <button id="review-history-close" type="button" class="secondary" aria-label="关闭复习记录" title="关闭" autofocus><i data-icon="close"></i></button>
      </div>
    </header>
    <p id="review-history-status" role="status"></p>
    <ul id="review-history-list"><ReviewHistoryList :rows="reviewView.history" :chevron-icon="icon('chevron-right')" :delete-icon="icon('trash')" /></ul>
  </dialog>
</template>
