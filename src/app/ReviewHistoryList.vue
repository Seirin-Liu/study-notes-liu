<script setup>
defineProps(['rows','chevronIcon','deleteIcon']);
</script>

<template>
<li v-for="row in rows" :key="row.id">
  <button type="button" class="review-history-open" :data-review-session="row.id">
    <span class="review-history-description">
      <strong>{{ row.scope }} · {{ row.total }} 题</strong>
      <time :datetime="row.updatedAt">{{ row.time }}</time>
      <small v-if="row.categories">{{ row.categories }}</small>
      <small>第 {{ row.position + 1 }} / {{ row.total }} 题 · 已作答 {{ row.answered }} 道 <span class="review-history-accuracy">{{ row.accuracy }}</span></small>
    </span>
    <span class="review-history-continue" v-html="(row.answered === row.total ? '查看' : '继续') + chevronIcon"></span>
  </button>
  <button type="button" class="secondary review-history-delete" :data-review-delete="row.id"
    :aria-label="'删除复习记录 ' + row.scope + ' ' + row.time" v-html="deleteIcon + '删除'"></button>
</li>
</template>
