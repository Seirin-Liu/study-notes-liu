<script setup>
import { RouterLink } from 'vue-router';
import SubjectNavigation from '../app/SubjectNavigation.vue';
import { libraryConnection } from '../app/library-sync.js';
import { sidebar } from '../app/20-render.js';
</script>

<template>
  <aside class="sidebar">
    <div class="brand"><button id="home-mascot" class="home-mascot" type="button" aria-label="点击表情播放动效"
        title="点我一下"><img id="home-mascot-image" alt=""><span class="home-mascot-effect"
          aria-hidden="true"></span></button></div>
    <nav id="subject-nav" aria-label="学科导航"><SubjectNavigation v-bind="sidebar" /><a id="review-nav" class="nav-item" href="/review"><span><i
            data-icon="book"></i>错题复习</span></a></nav>
    <RouterLink class="guide-link" to="/examples">Codex 问答示例 ↗</RouterLink>
    <div class="sidebar-bottom">
      <div class="save-info"><span class="status-dot"></span>
        <div><span id="local-status" role="status">{{ libraryConnection.status }}</span></div>
      </div>
    </div>
  </aside>
</template>
