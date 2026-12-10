<script setup>
import { iconPaths } from '../app/00-core.js';
import { deletePrintRecord, formatPrintTime, printView, restorePrintRecord } from '../app/55-preview.js';
import PrintHistoryList from '../app/PrintHistoryList.vue';
</script>

<template>
  <dialog id="print-history-dialog" class="print-history-dialog" aria-labelledby="print-history-title">
    <header>
      <h3 id="print-history-title">打印记录</h3>
      <button id="print-history-close" type="button" class="secondary" autofocus><i data-icon="close"></i><span>关闭</span></button>
    </header>
    <p id="print-history-status" role="status"></p>
    <ul id="print-history-list">
      <PrintHistoryList :records="printView.records" :restore-record="restorePrintRecord"
        :delete-record="deletePrintRecord" :deleting-id="printView.deletingId" :format-time="formatPrintTime" :chevron-path="iconPaths['chevron-right']" />
    </ul>
  </dialog>
  <dialog id="pdf-preview-dialog" class="pdf-preview-dialog" aria-labelledby="pdf-preview-title">
    <header>
      <h3 id="pdf-preview-title">打印预览</h3>
      <span id="pdf-preview-page" aria-live="polite"></span>
      <button id="pdf-preview-close" type="button" aria-label="关闭打印大图" autofocus>×</button>
    </header>
    <div class="pdf-preview-navigation" role="group" aria-label="放大预览翻页">
      <button id="pdf-preview-prev" type="button" class="secondary" aria-label="上一页"><i data-icon="chevron-left"></i></button>
      <section id="pdf-preview-dialog-body" class="pdf-preview-dialog-body" aria-label="放大的打印页" tabindex="0"></section>
      <button id="pdf-preview-next" type="button" class="secondary" aria-label="下一页"><i data-icon="chevron-right"></i></button>
    </div>
  </dialog>
</template>
