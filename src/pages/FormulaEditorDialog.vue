<template>
  <dialog id="editor-formula-dialog" class="editor-image-dialog formula-editor-dialog" aria-labelledby="editor-formula-title">
    <form id="editor-formula-form">
      <header><h3 id="editor-formula-title">编辑公式</h3></header>
      <label for="editor-formula-source">LaTeX 公式</label>
      <textarea id="editor-formula-source" rows="4" spellcheck="false" autocapitalize="off"
        aria-describedby="editor-formula-message" placeholder="例如 \frac{a}{b} 或 \ce{H2O}"></textarea>
      <label class="formula-editor-layout">
        <input type="checkbox" id="editor-formula-display"> 独立成行
      </label>
      <div id="editor-formula-preview" class="formula-editor-preview" aria-label="公式预览"></div>
      <p id="editor-formula-message" role="status"></p>
      <footer>
        <button id="editor-formula-cancel" type="button" class="secondary">取消</button>
        <button id="editor-formula-apply" type="submit" class="primary" disabled>应用公式</button>
      </footer>
    </form>
  </dialog>
</template>
