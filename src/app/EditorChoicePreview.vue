<script setup>
defineProps(['choices','correctOption']);
</script>

<template>
<div class="question-options">
  <div v-for="choice in choices" :key="choice.key" :class="{'is-correct': choice.key === correctOption}">
    <b>{{ choice.key }}.</b>
    <div v-html="choice.body"></div>
  </div>
</div>
</template>
