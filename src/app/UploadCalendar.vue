<script setup>
defineProps(['offset','days']);
</script>

<template>
<span v-for="space in offset" :key="'blank-' + space" aria-hidden="true"></span>
<button v-for="day in days" :key="day.date" type="button" :data-upload-date="day.date"
  :aria-label="day.label" :aria-pressed="day.selected" :disabled="!day.count">
  <span>{{ day.number }}</span><small>{{ day.count }} 道</small>
</button>
</template>
