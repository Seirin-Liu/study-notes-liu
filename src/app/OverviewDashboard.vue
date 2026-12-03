<script setup>
import { computed } from 'vue';
import { icon as renderIcon, subject, subjects as courses } from './00-core.js';
import { overviewDashboard } from './19-overview-vue.js';
import { dailyUploadData, subjectPieData } from './20-render.js';

const library=computed(()=>overviewDashboard.library);
const reviewText=computed(()=>overviewDashboard.reviewText);
const daily=computed(()=>dailyUploadData(library.value.byDay,overviewDashboard.day));
const distribution=computed(()=>subjectPieData(library.value.wrongBySubject));
const subjectName=id=>subject(id).name;
const barWidth=count=>Math.max(8,Math.round(count/(library.value.topics[0]?.count||1)*100))+'%';
</script>

<template>
  <template v-if="library">
    <section class="category-chart overview-review">
      <div class="chart-heading"><div><h3>复习统计</h3></div><a href="/review">前往复习 →</a></div>
      <p role="status" data-overview-review>{{ reviewText }}</p>
    </section>
    <section class="daily-chart" aria-label="近 30 天每日上传记录数量">
      <div class="chart-heading">
        <div><h3>每日上传</h3><p>近 30 天 · 含错题与笔记</p></div>
        <span>{{ daily.total }} 条新记录</span>
      </div>
      <div class="daily-bars" data-overview-plot role="img" :aria-label="daily.label">
        <div v-for="day in daily.days" :key="day.key" class="daily-day" :data-chart-hint="day.key + ' · ' + day.count + ' 条'">
          <div class="daily-bar-track">
            <span class="daily-bar" :class="{'has-data': day.count > 0}"
              :style="{height: (day.count ? Math.max(8, Math.round(day.count / daily.max * 100)) : 3) + '%'}"></span>
          </div>
          <span class="daily-tick">{{ day.tick }}</span>
        </div>
        <span class="overview-chart-tooltip" aria-hidden="true" hidden></span>
      </div>
    </section>
    <div class="overview-breakdown">
      <section class="category-chart">
        <div class="chart-heading">
          <div><h3>错题类别</h3><p>按专题统计错题数量</p></div>
          <span>{{ library.topicCounts.size }} 个类别</span>
        </div>
        <div v-if="library.topics.length" class="chart-rows">
          <div v-for="row in library.topics" :key="row.subject + '|' + row.topic" class="chart-row">
            <span class="chart-subject">{{ subjectName(row.subject) }}</span>
            <span class="chart-topic" :title="row.topic">{{ row.topic }}</span>
            <span class="chart-track"><i :style="{width: barWidth(row.count)}"></i></span>
            <b>{{ row.count }}</b>
          </div>
        </div>
        <p v-else class="chart-empty">录入题目后会显示类别统计</p>
      </section>
      <section class="category-chart">
        <div class="chart-heading"><div><h3>按学科统计</h3><p>各学科错题数量与占比</p></div></div>
        <template v-if="distribution.total">
          <div class="subject-pie-plot" data-overview-plot>
            <svg class="subject-pie" viewBox="0 0 100 100" aria-hidden="true">
              <template v-for="slice in distribution.slices" :key="slice.name">
                <path v-if="slice.path" :d="slice.path" :fill="slice.color" :data-chart-hint="slice.hint" />
                <circle v-else cx="50" cy="50" r="50" :fill="slice.color" :data-chart-hint="slice.hint" />
              </template>
            </svg>
            <span class="overview-chart-tooltip" aria-hidden="true" hidden></span>
          </div>
          <ul class="subject-pie-legend">
            <li v-for="row in distribution.rows" :key="row.name">
              <i aria-hidden="true" :style="{background: row.color}"></i><span>{{ row.name }}</span>
              <b>{{ row.count }} 道</b><span class="subject-pie-percent">{{ row.percent }}</span>
            </li>
          </ul>
        </template>
        <p v-else class="chart-empty">录入错题后会显示学科统计</p>
      </section>
    </div>
    <div class="overview-grid">
      <button v-for="course in courses" :key="course.id" type="button" :data-subject="course.id" class="overview-card">
        <span><span v-html="renderIcon(course.icon)"></span> {{ course.name }}</span>
        <strong>{{ library.bySubject.get(course.id) || 0 }}</strong>
        <small>查看题目 →</small>
      </button>
    </div>
  </template>
</template>
