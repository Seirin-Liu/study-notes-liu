<script setup>
defineProps(['page','pageCount','pages','itemCount','renderIcon']);
</script>

<template>
<div class="pagination-pages">
  <button type="button" :data-page="page - 1" aria-label="上一页" title="上一页" :disabled="page === 1"
    v-html="renderIcon('chevron-left')"></button>
  <template v-for="(number, index) in pages" :key="number ?? 'gap-' + index">
    <span v-if="number === null" class="pagination-gap" aria-hidden="true">…</span>
    <button v-else type="button" :data-page="number" :aria-label="'第 ' + number + ' 页'"
      :aria-current="number === page ? 'page' : null">{{ number }}</button>
  </template>
  <button type="button" :data-page="page + 1" aria-label="下一页" title="下一页" :disabled="page === pageCount"
    v-html="renderIcon('chevron-right')"></button>
</div>
<span>共 {{ itemCount }} 道</span>
</template>
