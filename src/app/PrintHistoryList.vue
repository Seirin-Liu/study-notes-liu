<script setup>
defineProps(['records','restoreRecord','formatTime','chevronPath','deleteRecord','deletingId']);
</script>

<template>
<li v-for="record in records" :key="record.id">
  <button type="button" @click="restoreRecord(record)">
    <time :datetime="record.createdAt">{{ formatTime(record.createdAt) }}</time>
    <span>{{ record.questionIds.length }} 道<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"
      stroke-linecap="round" stroke-linejoin="round"><path :d="chevronPath" /></svg></span>
  </button>
  <button type="button" class="print-history-delete" :disabled="!!deletingId"
    :aria-label="'删除 '+formatTime(record.createdAt)+' 的打印记录'" @click="deleteRecord(record)">
    {{ deletingId === record.id ? '删除中…' : '删除' }}
  </button>
</li>
</template>
