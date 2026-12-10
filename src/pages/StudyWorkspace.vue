<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import CollectionDialogs from './CollectionDialogs.vue';
import CollectionPage from './CollectionPage.vue';
import FormatGuidePage from './FormatGuidePage.vue';
import FormulaEditorDialog from './FormulaEditorDialog.vue';
import ImageDialogs from './ImageDialogs.vue';
import PrintDialogs from './PrintDialogs.vue';
import PrintPreviewPanel from './PrintPreviewPanel.vue';
import QuestionEditorPage from './QuestionEditorPage.vue';
import ReviewHistoryDialog from './ReviewHistoryDialog.vue';
import ReviewPage from './ReviewPage.vue';
import WorkspaceSidebar from './WorkspaceSidebar.vue';
import { workspace } from '../app/00-core.js';
import { libraryConnection } from '../app/library-sync.js';
import { startWorkspace } from '../app/70-boot.js';

const route = useRoute();
let stopWorkspace;
onMounted(()=>{stopWorkspace=startWorkspace();});
onBeforeUnmount(()=>stopWorkspace?.());
const reviewing = computed(() => route.name === 'review');
const showingExamples = computed(() => route.name === 'examples');
</script>

<template>
  <div class="app-shell" :hidden="showingExamples">
    <WorkspaceSidebar />
    <main>
      <div class="workspace">

        <div id="sync-error" role="alert" :hidden="!libraryConnection.message">{{ libraryConnection.message }}</div>
        <ReviewPage :hidden="!reviewing" />
        <div id="library-workbench" class="workbench" :hidden="reviewing">
          <div class="collection-header">
            <div class="sidebar-title"><span id="page-title-icon" class="page-title-icon"></span>
              <h1 id="page-title"></h1>
            </div>
          </div>
          <div id="mobile-toolbar">
            <div id="mobile-primary-tools"></div>
            <details id="mobile-more">
              <summary class="dropdown-control">更多<span class="dropdown-chevron" aria-hidden="true"></span></summary>
              <div class="mobile-more-panel">
                <div id="mobile-batch-tools"></div>
                <button id="mobile-show-preview" type="button" aria-controls="mobile-print-panel" aria-expanded="false"><i data-icon="layout"></i><span>打印预览与设置</span></button>
                <RouterLink to="/examples">Codex 问答示例</RouterLink>
              </div>
            </details>
          </div>
          <CollectionPage :hidden="workspace.editing" />
          <QuestionEditorPage :hidden="!workspace.editing" />
          <div class="right-rail">
            <div class="heading-tools">
              <div class="top-search"><label class="search"><i data-icon="search"></i><input id="search-input"
                    placeholder="搜索题目、解析、来源…" aria-label="搜索错题"></label></div><button id="add-btn" class="primary"><i
                  data-icon="plus"></i> 录入新题</button>
            </div>
            <PrintPreviewPanel />
          </div>
        </div>
      </div>
    </main>
  </div>
  <FormatGuidePage v-if="showingExamples" />
  <div id="print-root" aria-hidden="true"></div>
  <div id="measure-root" aria-hidden="true"></div>
  <div id="toast" role="status" aria-live="polite"></div>
  <CollectionDialogs />
  <ReviewHistoryDialog />
  <PrintDialogs />
  <ImageDialogs />
  <FormulaEditorDialog />
  <dialog id="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-message">
    <h3 id="confirm-title">删除这道题？</h3>
    <p id="confirm-message">删除后无法恢复，建议先导出备份。</p>
    <div><button id="confirm-cancel" class="secondary">取消</button><button id="confirm-ok" class="danger">删除</button>
    </div>
  </dialog>
  <div id="dropdown-menu" class="dropdown-menu" role="menu" hidden></div>
</template>
