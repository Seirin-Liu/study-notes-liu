<script setup>
defineProps(['choices','name','showEmpty']);
</script>

<template>
<label v-for="choice in choices" :key="choice.id" class="topic-option">
  <input :name="name" type="checkbox" :value="choice.id">
  <span>{{ choice.label }}</span>
</label>
<span v-if="showEmpty && !choices.length" class="no-topics">暂无题目类别</span>
</template>
