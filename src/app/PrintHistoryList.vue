<script setup>
defineProps(['records','restoreRecord','formatTime','chevronPath']);
</script>

<template>
<li v-for="record in records" :key="record.id">
  <button type="button" @click="restoreRecord(record)">
    <time :datetime="record.createdAt">{{ formatTime(record.createdAt) }}</time>
    <span>{{ record.questionIds.length }} 道<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"
      stroke-linecap="round" stroke-linejoin="round"><path :d="chevronPath" /></svg></span>
  </button>
</li>
</template>
