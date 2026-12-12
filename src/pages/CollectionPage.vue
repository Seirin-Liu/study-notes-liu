<script setup>
import { computed } from 'vue';
import { defaultKindFilter, icon, workspace } from '../app/00-core.js';
import { filterView, setCollectionKind } from '../app/40-selection.js';
import { collectionView, overviewView } from '../app/20-render.js';
import OverviewDashboard from '../app/OverviewDashboard.vue';
import QuestionCard from '../app/QuestionCard.vue';
import QuestionPagination from '../app/QuestionPagination.vue';

const filterCount=computed(()=>workspace.topicFilters.size+Number(workspace.kindFilter!==defaultKindFilter)
  +Number(!!workspace.statusFilter)+Number(workspace.datePreset!=='all'));
const heading = computed(() => workspace.selectedSubject
  ? {question:'错题',note:'笔记'}[workspace.kindFilter] || '全部题目'
  : '题库概况 · ' + workspace.state.questions.length + ' 条记录');
const nextKind = computed(() => workspace.kindFilter === 'note' ? defaultKindFilter : 'note');
const switchLabel = computed(() => nextKind.value === 'note' ? '切换到笔记' : '切换到错题');
</script>

<template>
  <section class="collection-panel" id="collection-panel">


    <div class="section-heading">
      <div>
        <h2 id="collection-title">{{ heading }}</h2>
        <button id="collection-kind-toggle" type="button" class="secondary"
          :hidden="!workspace.selectedSubject" :aria-label="switchLabel" :title="switchLabel"
          aria-controls="question-list" @click="setCollectionKind(nextKind)">
          <i data-icon="switch"></i>
        </button>
        <span id="collection-count">{{ workspace.selectedSubject ? collectionView.items.length + ' 道' : '' }}</span>
      </div>
      <button id="collection-filter-open" type="button" class="dropdown-control" aria-haspopup="dialog"
        aria-controls="collection-filter-dialog" :aria-expanded="filterView.open" :hidden="!workspace.selectedSubject"
        :aria-label="filterCount ? `筛选，已选 ${filterCount} 项` : '筛选'">
        <i data-icon="filter"></i>筛选<span id="collection-filter-count" aria-hidden="true" :hidden="!filterCount">{{ filterCount }}</span><span
          class="dropdown-chevron" aria-hidden="true"></span>
      </button>
    </div>
    <div class="selection-bar"><span id="selection-summary">已选 0 道</span>
      <div id="batch-selection-tools"><button id="mark-mastered" type="button" disabled>标为已掌握</button><button id="mark-review"
          type="button" disabled>标为未掌握</button><button id="select-visible" type="button">全选当前结果</button>
        <button id="select-by-date" type="button" aria-haspopup="dialog" aria-controls="upload-date-dialog" disabled><i data-icon="calendar"></i><span>按日期选择</span></button><button
          id="clear-selection" type="button">清空选择</button><button id="list-answer-toggle" type="button"
            aria-label="在题目列表中显示答案" aria-pressed="true" aria-controls="question-list"></button></div>
    </div>
    <div id="overview" class="overview" :hidden="!overviewView.visible"><OverviewDashboard v-if="overviewView.visible" /></div>
    <div id="question-list" class="question-list">
      <template v-if="workspace.selectedSubject">
        <QuestionCard v-for="question in collectionView.pageItems" :key="question.id + '|' + (question.editVersion || question.updatedAt) + '|' + JSON.stringify(question.assetVersions)" :question="question" />
        <div v-if="!collectionView.pageItems.length" class="collection-empty" v-html="collectionView.emptyState"></div>
      </template>
    </div>
    <nav id="question-pagination" class="question-pagination" aria-label="题目分页">
      <QuestionPagination v-if="workspace.selectedSubject && collectionView.items.length"
        :page="workspace.currentPage" :page-count="collectionView.pageCount" :pages="collectionView.pages"
        :item-count="collectionView.items.length" :render-icon="icon" />
    </nav>
    <div class="collection-bottom"><i data-icon="info"></i><span>题目保存到本地 JSON；初始内容为示例。公式组件检查语法，解题结论仍需核对。</span>
    </div>
  </section>
</template>
