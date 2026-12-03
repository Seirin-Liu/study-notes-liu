<script setup>
import { printView } from '../app/55-preview.js';
</script>

<template>
  <aside class="preview-panel" id="mobile-print-panel">
    <div class="section-heading">
      <div><i data-icon="layout"></i>
        <h2>打印预览</h2>
      </div>
      <div class="print-heading-actions">
        <button id="print-history-button" type="button" class="secondary" aria-haspopup="dialog"
          aria-controls="print-history-dialog"><i data-icon="history"></i><span>打印记录</span></button>
        <button id="mobile-close-preview" type="button" class="secondary"><i data-icon="chevron-up"></i><span>收起</span></button>
      </div>
    </div>
    <div class="print-controls">
      <div class="paper-select"><select id="paper-size" aria-label="纸张尺寸">
          <option value="B5">B5 纸张</option>
          <option value="A4">A4 纸张</option>
        </select></div>
      <div class="segmented" aria-label="栏数"><button id="single-column"
          aria-pressed="false">单栏</button><button id="double-column" class="active"
          aria-pressed="true">双栏</button></div>
    </div>
    <div class="print-options"><label class="checkbox"><input type="checkbox" id="compact-mode"
          checked>紧凑排版</label><label class="checkbox"><input type="checkbox" id="show-answer"
          checked>答案</label><label class="checkbox"><input type="checkbox" id="show-explanation"
          checked>解析</label><label class="checkbox"><input type="checkbox" id="show-notes" checked>备注</label>
    </div>
    <div class="preview-stage" id="preview-stage">
      <div id="preview-canvas"></div>
      <div id="preview-empty" hidden><i data-icon="file"></i>
        <p>勾选题目后显示打印预览</p><small>可在左侧全选当前结果</small>
      </div>
    </div>
    <div class="preview-pagination"><span id="preview-meta">B5 · 双栏 · 约 9 pt</span>
      <div><button id="prev-page" class="icon-button" aria-label="预览上一页"><i
            data-icon="chevron-left"></i></button><span id="page-indicator">1 / 1</span><button id="next-page"
          class="icon-button" aria-label="预览下一页"><i data-icon="chevron-right"></i></button></div>
    </div>
    <div class="print-actions">
      <button id="optimize-print-order" type="button" class="secondary" :aria-pressed="printView.optimize"
        title="按当前排版的题目高度减少页末留白" :disabled="!printView.canOptimize"><i data-icon="sort-order"></i><span>{{ printView.optimize ? '恢复勾选顺序' : '自动调整顺序' }}</span></button>
      <button id="print-btn" class="print-button"><i data-icon="printer"></i>导出 PDF <span
        id="print-count"></span></button>
    </div>
  </aside>
</template>
