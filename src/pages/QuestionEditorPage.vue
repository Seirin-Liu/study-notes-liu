<script setup>
import { applyConflictingDraft, editorView } from '../app/50-editor.js';
import EditorChoicePreview from '../app/EditorChoicePreview.vue';
</script>

<template>
  <section class="editor-panel" id="editor-panel">
    <div class="section-heading">
      <div><button id="back-btn" class="icon-button" title="返回题库" aria-label="返回题库"><i
            data-icon="arrow-left"></i></button>
        <h2 id="editor-heading">录入新题</h2>
      </div><span class="editing-label">实时预览中</span>
    </div>
    <form id="question-form">
      <div class="form-grid"><label><span class="field-label">学科</span>
          <select id="f-subject" aria-label="学科" required></select>
        </label><label><span class="field-label">专题</span>
          <select id="f-topic" aria-label="专题"><option value="" disabled>选择类别</option></select>
        </label><label for="f-kind"><span class="field-label">条目类型</span>
          <select id="f-kind" aria-label="条目类型">
            <option value="question">错题</option>
            <option value="note">笔记</option>
          </select>
        </label><label for="f-source"><span class="field-label">来源</span>
          <input id="f-source" maxlength="120" placeholder="例如 2024 天津高考数学 第19题">
        </label></div>
      <div class="editor-field-heading">
        <label for="f-question">题目</label>
        <div class="formula-tools" data-tool-field="question" role="group" aria-label="题目格式"><button type="button" id="insert-image" class="tool-icon-button"><svg
            class="icon insert-image-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none"
            stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <circle cx="8.5" cy="9.5" r="1.6" />
            <path d="m4 17 4.8-4.8a1.6 1.6 0 0 1 2.26 0L16 17" />
            <path d="m13.5 14.5 1.9-1.9a1.6 1.6 0 0 1 2.26 0L21 16" />
          </svg><span>插入图片</span></button><button type="button" data-insert="formula">公式</button><button type="button" data-insert="fraction">分式</button><button
          type="button" data-insert="power">上下标</button><button type="button"
          data-insert="chem">化学式</button><button type="button" data-wrap="bold" title="加粗或取消加粗选中文字"
          class="wrap-button"><b>B</b></button><button type="button" data-wrap="underline"
          title="添加或取消选中文字的下划线" class="wrap-button"><u>U</u></button><button type="button" data-text-color="black">黑色</button><button type="button" data-text-color="red">红色</button><button type="button" data-text-color="blue">蓝色</button></div>
      </div>
      <div class="editor-question-box">
        <textarea id="f-question" rows="4" required maxlength="20000"
            placeholder="输入题目；行内公式用 \( ... \)，独立公式用 \[ ... \]。"></textarea>
        <section id="editor-question-options" class="editor-question-options"
          aria-labelledby="editor-question-options-title" contenteditable="false" :hidden="editorView.answerType!=='single-choice'">
          <h3 id="editor-question-options-title">选项预览</h3>
          <div id="editor-question-option-content">
            <EditorChoicePreview v-if="editorView.choices.length" :choices="editorView.choices" :correct-option="editorView.correctOption" />
          </div>
        </section>
      </div>
      <section class="editor-images" aria-labelledby="editor-images-title">
        <header class="editor-images-heading">
          <div>
            <h3 id="editor-images-title">本题图片</h3><span id="editor-image-count">0 / 20</span>
          </div><label class="image-upload-button">上传图片<input id="image-upload" type="file"
              accept="image/png,image/jpeg,image/webp" multiple></label>
        </header>
        <p class="field-help">上传后点击上方“插入图片”，放到光标位置；点击蓝色图片标记可调整大小。支持 PNG、JPEG、WebP，每张最多 10 MB。</p>
        <div id="editor-image-list"></div>
        <p id="image-message" role="status"></p>
      </section>
      <div class="form-grid editor-answer-controls">
        <label id="answer-type-field" for="f-answer-type" :hidden="editorView.kind==='note'"><span>答案类型</span>
          <select id="f-answer-type" aria-label="答案类型">
            <option value="text">文本答案</option>
            <option value="judgment">判断题（正确 / 错误）</option>
            <option value="single-choice">单选题（A / B / C / D）</option>
          </select>
        </label>
        <label id="judgment-answer-field" for="f-judgment-answer" :hidden="editorView.answerType!=='judgment'"><span>正确答案</span>
          <select id="f-judgment-answer" aria-label="正确答案">
            <option value="">选择判断结果</option>
            <option value="正确">正确</option>
            <option value="错误">错误</option>
          </select>
        </label>
        <label id="choice-answer-field" for="f-choice-answer" :hidden="editorView.answerType!=='single-choice'"><span>正确选项</span>
          <select id="f-choice-answer" aria-label="正确选项">
            <option value="">选择正确选项</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
          </select>
        </label>
        <label id="text-answer-field" for="f-answer" :hidden="editorView.answerType!=='text'"><span>答案</span>
          <textarea id="f-answer" rows="3" maxlength="10000" placeholder="填写正确答案"></textarea>
        </label>
      </div>
      <fieldset id="choice-option-fields" class="editor-choice-fields" :hidden="editorView.answerType!=='single-choice'">
        <legend>单选题选项</legend>
        <div class="editor-choice-option" data-option-key="A" :class="{'is-correct': editorView.correctOption==='A'}">
          <label for="f-option-A">A</label>
          <textarea id="f-option-A" rows="2" maxlength="10000" placeholder="选项 A 的内容"></textarea>
          <button type="button" class="option-insert-image" data-insert-image-field="option-A"
            title="插入图片" aria-label="在选项 A 中插入图片"><i data-icon="image"></i></button>
        </div>
        <div class="editor-choice-option" data-option-key="B" :class="{'is-correct': editorView.correctOption==='B'}">
          <label for="f-option-B">B</label>
          <textarea id="f-option-B" rows="2" maxlength="10000" placeholder="选项 B 的内容"></textarea>
          <button type="button" class="option-insert-image" data-insert-image-field="option-B"
            title="插入图片" aria-label="在选项 B 中插入图片"><i data-icon="image"></i></button>
        </div>
        <div class="editor-choice-option" data-option-key="C" :class="{'is-correct': editorView.correctOption==='C'}">
          <label for="f-option-C">C</label>
          <textarea id="f-option-C" rows="2" maxlength="10000" placeholder="选项 C 的内容"></textarea>
          <button type="button" class="option-insert-image" data-insert-image-field="option-C"
            title="插入图片" aria-label="在选项 C 中插入图片"><i data-icon="image"></i></button>
        </div>
        <div class="editor-choice-option" data-option-key="D" :class="{'is-correct': editorView.correctOption==='D'}">
          <label for="f-option-D">D</label>
          <textarea id="f-option-D" rows="2" maxlength="10000" placeholder="选项 D 的内容"></textarea>
          <button type="button" class="option-insert-image" data-insert-image-field="option-D"
            title="插入图片" aria-label="在选项 D 中插入图片"><i data-icon="image"></i></button>
        </div>
      </fieldset>
      <label class="editor-notes-field" for="f-notes"><span>备注</span>
        <textarea id="f-notes" rows="3" maxlength="10000" placeholder="易错原因、记忆提示…"></textarea>
      </label>
      <div class="editor-explanation">
        <div class="explanation-sticky">
          <label for="f-explanation">解析</label>
          <div class="formula-tools explanation-toolbar" data-tool-field="explanation" role="group" aria-label="解析格式"><button type="button" data-insert-image-field="explanation" class="tool-icon-button"><svg
              class="icon insert-image-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none"
              stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <circle cx="8.5" cy="9.5" r="1.6" />
              <path d="m4 17 4.8-4.8a1.6 1.6 0 0 1 2.26 0L16 17" />
              <path d="m13.5 14.5 1.9-1.9a1.6 1.6 0 0 1 2.26 0L21 16" />
            </svg><span>插入图片</span></button><button type="button" id="insert-page-break" title="从此处另起一张纸">插入换页</button><button type="button" data-insert="formula">公式</button><button type="button" data-insert="fraction">分式</button><button
            type="button" data-insert="power">上下标</button><button type="button"
            data-insert="chem">化学式</button><button type="button" data-wrap="bold" title="加粗或取消加粗选中文字"
            class="wrap-button"><b>B</b></button><button type="button" data-wrap="underline"
            title="添加或取消选中文字的下划线" class="wrap-button"><u>U</u></button><button type="button" data-text-color="black">黑色</button><button type="button" data-text-color="red">红色</button><button type="button" data-text-color="blue">蓝色</button></div>
        </div>
        <textarea
              id="f-explanation" rows="4" maxlength="20000" placeholder="写下解题思路，为什么对，为什么错。"></textarea>
      </div>
      <div id="formula-check" class="formula-check" :class="{'has-errors': editorView.formulaErrors}" aria-live="polite">{{ editorView.formulaMessage }}</div>
      <p id="form-message" role="alert" class="form-message"></p>
      <section v-if="editorView.conflict?.question" class="editor-conflict" aria-labelledby="editor-conflict-title">
        <h3 id="editor-conflict-title">核对题目改动</h3>
        <p>继续保存会把你在草稿里修改的字段写入当前版本。</p>
        <details v-for="item in editorView.conflict.changes" :key="item.key" open>
          <summary>{{ item.label }}</summary>
          <dl>
            <div><dt>开始编辑时</dt><dd>{{ item.before }}</dd></div>
            <div><dt>题库当前版本</dt><dd>{{ item.stored }}</dd></div>
            <div><dt>我的草稿</dt><dd>{{ item.draft }}</dd></div>
          </dl>
        </details>
        <button id="save-conflicting-draft" type="button" class="secondary" @click="applyConflictingDraft">将草稿改动保存到当前版本</button>
      </section>
      <div class="form-footer"><label class="mastery-switch editor-mastery" title="点一下切换已掌握"><input
            type="checkbox" id="f-mastered" role="switch" aria-label="这道题是否已掌握"><span class="mastery-track"
            aria-hidden="true"></span><span class="mastery-label">待复习</span></label>
        <div><button type="button" id="cancel-btn" class="secondary">取消</button><button type="submit"
            class="primary" id="save-question-btn"><i data-icon="check"></i>保存到本地</button></div>
      </div>
    </form>
  </section>
</template>
