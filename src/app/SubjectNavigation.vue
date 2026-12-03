<script setup>
defineProps(['courses', 'selected', 'reviewActive']);
</script>

<template>
  <button v-for="course in courses" :key="course.id" type="button" class="nav-item"
    :class="{active: !reviewActive && course.id === selected}" :data-subject="course.id">
    <span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"
      stroke-linecap="round" stroke-linejoin="round"><path :d="course.icon" /></svg>{{ course.name }}</span>
    <small>{{ course.count }}</small>
  </button>
</template>
