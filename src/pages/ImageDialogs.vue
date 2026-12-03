<template>
  <dialog id="image-dialog" class="image-dialog" aria-label="题图大图"><button id="image-close" class="image-close"
      aria-label="关闭大图">×</button><img id="image-large" alt="">
    <p id="image-caption"></p>
  </dialog>
  <dialog id="image-picker" class="editor-image-dialog" aria-labelledby="image-picker-title">
    <header>
      <div>
        <h3 id="image-picker-title">插入图片</h3>
        <p id="image-picker-target">选择本题的一张图片</p>
      </div><button id="image-picker-close" type="button" class="dialog-close" aria-label="关闭图片选择">×</button>
    </header>
    <div id="image-picker-list"></div>
    <footer><button id="image-picker-upload" type="button" class="secondary">上传新图片</button></footer>
  </dialog>
  <dialog id="image-scale-dialog" class="editor-image-dialog scale-dialog" aria-labelledby="image-scale-title">
    <header>
      <div>
        <h3 id="image-scale-title">图片大小</h3>
        <p>按内容区域宽度缩放，列表和打印同步生效。</p>
      </div>
    </header>
    <div class="image-scale-stage"><img id="image-scale-preview" alt=""></div><label class="image-scale-control"
      for="image-scale-value"><span>缩放比例</span><input type="range" id="image-scale-value" min="10" max="100" step="5"
        value="60"><output id="image-scale-output" for="image-scale-value">60%</output></label>
    <footer><button id="image-scale-cancel" type="button" class="secondary">取消</button><button id="image-scale-apply"
        type="button" class="primary">应用</button></footer>
  </dialog>
  <dialog id="image-process-dialog" class="editor-image-dialog" aria-labelledby="image-process-title">
    <header>
      <div><h3 id="image-process-title">处理图片</h3><p id="image-process-name"></p></div>
      <button id="image-process-close" type="button" class="dialog-close" aria-label="关闭图片处理">×</button>
    </header>
    <div class="image-process-layout">
      <section class="image-process-preview" aria-label="图片预览">
        <div class="image-process-stage">
          <div class="image-process-frame">
            <canvas id="image-process-canvas" width="1" height="1" role="img" aria-label="处理后的题图预览"></canvas>
            <div id="image-process-crop-box" aria-hidden="true" hidden></div>
          </div>
        </div>
        <p>在图上拖动框选保留区域，也可输入裁掉的边距。</p>
      </section>
      <section id="image-process-controls" aria-label="处理设置" inert>
        <div class="image-process-buttons">
          <button id="image-process-left" type="button" class="secondary">左转 90°</button>
          <button id="image-process-right" type="button" class="secondary">右转 90°</button>
        </div>
        <label class="image-process-slider" for="image-process-angle">校正倾斜 <output id="image-process-angle-text" for="image-process-angle">0°</output>
          <input id="image-process-angle" type="range" min="-15" max="15" step="0.1" value="0">
        </label>
        <label class="image-process-slider" for="image-process-contrast">对比度 <output id="image-process-contrast-text" for="image-process-contrast">0</output>
          <input id="image-process-contrast" type="range" min="-50" max="100" value="0">
        </label>
        <label class="checkbox"><input id="image-process-gray" type="checkbox">黑白（灰度）</label>
        <fieldset class="image-process-margins">
          <legend>裁掉的边距（%）</legend>
          <label>左 <input id="image-process-crop-left" type="number" min="0" max="95" value="0"></label>
          <label>右 <input id="image-process-crop-right" type="number" min="0" max="95" value="0"></label>
          <label>上 <input id="image-process-crop-top" type="number" min="0" max="95" value="0"></label>
          <label>下 <input id="image-process-crop-bottom" type="number" min="0" max="95" value="0"></label>
        </fieldset>
        <div class="image-process-buttons">
          <button id="image-process-preview-toggle" type="button" class="secondary" aria-pressed="false">预览裁切</button>
          <button id="image-process-reset" type="button" class="secondary">重置</button>
        </div>
      </section>
    </div>
    <p id="image-process-status" role="status"></p>
    <footer><button id="image-process-cancel" type="button" class="secondary">取消</button><button id="image-process-apply" type="button" class="primary" disabled>应用到题图</button></footer>
  </dialog>
</template>
