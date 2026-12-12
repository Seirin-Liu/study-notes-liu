(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const optionFields = ['A', 'B', 'C', 'D'].map(key => 'option-' + key);
  const fields = ['question', 'answer', 'explanation', 'notes', ...optionFields];
  const labels = {question: '题目', answer: '答案', explanation: '解析', notes: '备注',
    ...Object.fromEntries(optionFields.map(field => [field, '选项 ' + field.at(-1)]))};
  const escape = value => Formula.escape(String(value));
  const caretStop = '\uFEFF';
  const chipSelector = '[data-image-token], [data-formula-token]';

  function tokenHTML(html, display = false) {
    const wrapper = '<span class="editor-token-boundary' + (display ? ' is-display' : '') + '">' + html + '</span>';
    // Inline tokens need editable text positions even at the start of a field
    // and between adjacent tokens. Display formulas create them on demand.
    return display ? wrapper : caretStop + wrapper + caretStop;
  }

  function rangeBesideToken(token, after) {
    const wrapper = token.closest('.editor-token-boundary');
    let text = after ? wrapper.nextSibling : wrapper.previousSibling;
    if (text?.nodeType !== 3 || !text.length) {
      text = document.createTextNode(caretStop);
      if (after) wrapper.after(text);
      else wrapper.before(text);
    }
    const range = document.createRange();
    range.setStart(text, after ? Number(text.data.startsWith(caretStop)) : text.length);
    range.collapse(true);
    return range;
  }

  const boldMark = 1;
  const underlineMark = 2;

  function inlineMarks(node, marks = 0) {
    if (node.nodeType !== 1) return marks;
    const {fontWeight, textDecorationLine} = node.style;
    if (node.matches('b, strong') || fontWeight === 'bold' || Number(fontWeight) >= 600) marks |= boldMark;
    if (fontWeight === 'normal' || (fontWeight && Number(fontWeight) < 600)) marks &= ~boldMark;
    if (node.matches('u') || textDecorationLine.includes('underline')) marks |= underlineMark;
    return marks;
  }

  // Keep emphasis inside each color and text segment, where the saved renderer interprets it.
  function plainText(root, inheritedMarks = 0) {
    const runs = [];
    const append = (text, marks = 0) => {
      if (!text) return;
      const last = runs.at(-1);
      if (last?.marks === marks) last.text += text;
      else runs.push({text, marks});
    };
    const visit = (node, marks) => {
      if (node.nodeType === 3) { append(node.nodeValue.replaceAll(caretStop, ''), marks); return; }
      if (node.nodeType === 1) {
        if (node.hasAttribute('data-image-token')) { append(node.dataset.imageToken); return; }
        if (node.hasAttribute('data-formula-token')) { append(node.dataset.formulaToken); return; }
        if (node.hasAttribute('data-page-break-token')) { append(Formula.pageBreakMarker); return; }
        if (node.nodeName === 'BR') { append('\n', marks); return; }
        if (node !== root && node.dataset.savedColor) {
          const color = node.dataset.savedColor;
          const text = plainText(node, marks);
          if (text) append(`[${color}]${text}[/${color}]`);
          return;
        }
        marks = inlineMarks(node, marks);
      }
      for (const child of node.childNodes) {
        const block = /^(DIV|P|LI)$/.test(child.nodeName);
        if (block && runs.length && !runs.at(-1).text.endsWith('\n')) append('\n', marks);
        visit(child, marks);
        if (block && child.nextSibling && !runs.at(-1)?.text.endsWith('\n')) append('\n', marks);
      }
    };
    visit(root, inheritedMarks);
    return runs.map(({text, marks}) => marks ? text.replace(/\S(?:[\s\S]*\S)?/, content => {
      if (marks & underlineMark) content = '__' + content + '__';
      if (marks & boldMark) content = '**' + content + '**';
      return content;
    }) : text).join('');
  }

  function selectedText(range, editor) {
    const ancestors = [];
    for (let node = range.commonAncestorContainer; node !== editor; node = node.parentNode) ancestors.push(node);
    const marks = ancestors.reverse().reduce((marks, node) => inlineMarks(node, marks), 0);
    return plainText(range.cloneContents(), marks);
  }

  class ImageEditor {
    constructor(onChange, signal) {
      this.signal=signal;
      this.items = [];
      this.onChange = onChange;
      this.busy = false;
      this.editors = new Map();
      this.active = null;
      $('image-upload').onchange = async e => {
        if (this.busy) return;
        try { for (const file of e.target.files) await this.add(file); }
        catch (error) { this.message(error.message); }
        e.target.value = '';
      };
      $('editor-image-list').onclick = e => {
        const button = e.target.closest('[data-remove-image]');
        if (button && !this.busy) this.remove(Number(button.dataset.removeImage));
      };
      $('editor-image-list').onchange = async e => {
        if (this.busy) return;
        if (e.target.dataset.imageName !== undefined) {
          const item = this.items[Number(e.target.dataset.imageName)];
          if (!item) return;
          item.alt = e.target.value.trim().slice(0, 180) || '未命名';
          this.render();
          this.updateChips();
          this.changed();
          return;
        }
        if (e.target.dataset.replaceImage === undefined || !e.target.files[0]) return;
        try { await this.add(e.target.files[0], Number(e.target.dataset.replaceImage)); }
        catch (error) { this.message(error.message); }
      };
      if (document.createElement) this.setupEditors();
      if ($('insert-image')) $('insert-image').onclick = () => this.openPicker('question');
      document.querySelectorAll?.('[data-insert-image-field]').forEach(button => {
        button.onclick = () => this.openPicker(button.dataset.insertImageField);
      });
      if ($('image-picker-list')) $('image-picker-list').onclick = e => {
        const button = e.target.closest('[data-pick-image]');
        if (!button) return;
        const item = this.items[Number(button.dataset.pickImage)];
        if (!item) return;
        this.active = this.pickerEntry;
        $('image-picker').close();
        this.insertText(ImageReferences.marker(item.file));
      };
      if ($('image-picker-close')) $('image-picker-close').onclick = () => $('image-picker').close();
      if ($('image-picker-upload')) $('image-picker-upload').onclick = () => {
        $('image-picker').close();
        $('image-upload').click();
      };
      if ($('image-scale-value')) $('image-scale-value').oninput = () => this.updateScalePreview();
      if ($('image-scale-cancel')) $('image-scale-cancel').onclick = () => $('image-scale-dialog').close();
      if ($('image-scale-apply')) $('image-scale-apply').onclick = () => this.applyScale();
      this.setupFormulaDialog();
      for (const id of ['image-picker', 'image-scale-dialog']) {
        const dialog = $(id);
        if (dialog) dialog.addEventListener('close', () => this.restoreCaret(), {signal});
      }
    }

    setupEditors() {
      for (const field of fields) {
        const input = $('f-' + field);
        if (!input) continue;
        const editor = document.createElement('div');
        editor.id = 'rich-' + field;
        editor.className = 'image-text-editor' + (input.tagName === 'INPUT' ? ' single-line' : '');
        editor.contentEditable = 'true';
        editor.setAttribute('role', 'textbox');
        editor.setAttribute('aria-label', labels[field]);
        editor.setAttribute('aria-multiline', 'true');
        if (input.required) editor.setAttribute('aria-required', 'true');
        editor.dataset.placeholder = input.placeholder;
        input.required = false;
        input.hidden = true;
        input.after(editor);
        const entry = {field, input, editor, range: null};
        this.editors.set(field, entry);
        const remember = () => this.rememberCaret(entry);
        editor.addEventListener('focus', remember);
        editor.addEventListener('keyup', remember);
        editor.addEventListener('mouseup', remember);
        editor.addEventListener('input', e => {
          if (!e.isComposing && e.inputType === 'insertText') this.renderCompletedFormula(entry);
          input.value = plainText(editor);
          remember();
          if (!e.bubbles) input.dispatchEvent(new Event('input', {bubbles: true}));
        });
        editor.addEventListener('compositionend', () => {
          if (this.renderCompletedFormula(entry)) editor.dispatchEvent(new Event('input', {bubbles: true}));
        });
        editor.addEventListener('beforeinput', e => {
          if (!e.isComposing && ['insertParagraph', 'insertLineBreak'].includes(e.inputType)) {
            e.preventDefault();
            remember();
            this.insertText('\n');
          }
        });
        editor.addEventListener('paste', e => {
          e.preventDefault();
          remember();
          this.insertText(e.clipboardData.getData('text/plain'));
        });
        for (const type of ['copy', 'cut']) editor.addEventListener(type, e => {
          const selection = window.getSelection();
          if (!selection.rangeCount || selection.isCollapsed) return;
          const range = selection.getRangeAt(0);
          if (!editor.contains(range.commonAncestorContainer)) return;
          e.clipboardData.setData('text/plain', selectedText(range, editor));
          e.preventDefault();
          if (type === 'cut') document.execCommand('delete');
        });
        editor.addEventListener('click', e => {
          if (e.target.matches('.editor-token-boundary')) {
            const token = e.target.querySelector(chipSelector);
            if (!token) return;
            const {left, right} = token.getBoundingClientRect();
            this.restoreCaret(entry, rangeBesideToken(token, e.clientX > (left + right) / 2));
            return;
          }
          const chip = e.target.closest('[data-image-token]');
          if (chip) { e.preventDefault(); this.openScale(chip, entry); return; }
          const formula = e.target.closest('[data-formula-token]');
          if (formula) this.openFormula(entry.field, formula.dataset.formulaToken, formula);
        });
        editor.addEventListener('keydown', e => {
          if (!e.target.matches(chipSelector)) return;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            this.restoreCaret(entry, rangeBesideToken(e.target, e.key === 'ArrowRight'));
            return;
          }
          if (!['Enter', ' '].includes(e.key)) return;
          if (e.target.hasAttribute('data-image-token')) {
            e.preventDefault();
            this.openScale(e.target, entry);
          } else if (e.target.hasAttribute('data-formula-token')) {
            e.preventDefault();
            this.openFormula(entry.field, e.target.dataset.formulaToken, e.target);
          }
        });
      }
      document.addEventListener('selectionchange', () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        const node = selection.getRangeAt(0).commonAncestorContainer;
        for (const entry of this.editors.values()) {
          if (entry.editor.contains(node)) { this.rememberCaret(entry); break; }
        }
      }, {signal:this.signal});
    }

    explanationCaret() {
      const entry = this.editors.get('explanation');
      const selection = window.getSelection();
      if (!entry || document.activeElement !== entry.editor || !selection.focusNode ||
          !entry.editor.contains(selection.focusNode)) return null;
      const range = document.createRange();
      range.selectNodeContents(entry.editor);
      range.setEnd(selection.focusNode, selection.focusOffset);
      const prefix = plainText(range.cloneContents());
      const source = entry.input.value;
      // Cloning partial formatted text may add closing markers to the prefix.
      let offset = 0;
      while (offset < prefix.length && prefix[offset] === source[offset]) offset++;
      return offset;
    }

    rememberCaret(entry) {
      this.active = entry;
      const selection = window.getSelection();
      if (!selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (entry.editor.contains(range.commonAncestorContainer)) entry.range = range.cloneRange();
    }

    restoreCaret(entry = this.active || this.editors.get('question'), savedRange = entry?.range) {
      if (!entry) return null;
      this.active = entry;
      // Focusing may move selection; retain the saved range first.
      let range = savedRange?.cloneRange();
      entry.editor.focus({preventScroll: true});
      if (!range || !entry.editor.contains(range.commonAncestorContainer)) {
        range = document.createRange();
        range.selectNodeContents(entry.editor);
        range.collapse(false);
      }
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      entry.range = range.cloneRange();
      return entry;
    }

    chipHTML(part) {
      const index = this.items.findIndex(item => item.file === part.file);
      if (index < 0) return escape(part.raw);
      const title = this.label(index) + ' · 点击设置缩放';
      return tokenHTML('<span class="editor-image-token" contenteditable="false" role="button" tabindex="0" data-image-token="' + escape(part.raw) + '" title="' + escape(title) + '" aria-label="' + escape(title) + '">图片' + (index + 1) + (part.scale ? '<small>' + part.scale + '%</small>' : '') + '</span>');
    }

    formulaHTML(token) {
      const source = token.type === 'error' ? token.value :
        (token.display ? '\\[' : '\\(') + token.value + (token.display ? '\\]' : '\\)');
      return '<span class="editor-formula-token' + (token.display ? ' editor-formula-display' : '') +
        '" contenteditable="false" role="button" tabindex="0" aria-label="编辑公式" title="点击编辑公式" data-formula-token="' +
        escape(source).replace(/\n/g, '&#10;') + '">' + Formula.render(source).replace(/\n/g, '&#10;') + '</span>';
    }

    fieldHTML(text, field) {
      const renderText = value => {
        const html = Formula.emphasize(escape(value));
        return field === 'explanation' ? html.replaceAll(Formula.pageBreakMarker,
          '<span class="editor-page-break" contenteditable="false" data-page-break-token>打印换页</span>') : html;
      };
      return ImageReferences.parts(text).map(part => {
        if (part.type === 'image') return this.chipHTML(part);
        return Formula.colorText(part.value, segment => Formula.tokenize(segment).map(token =>
          token.type === 'text' ? renderText(token.value) : tokenHTML(this.formulaHTML(token), token.display)
        ).join(''), true);
      }).join('');
    }

    renderCompletedFormula(entry) {
      const selection = window.getSelection();
      if (!selection.isCollapsed || !selection.rangeCount) return false;
      const {anchorNode: node, anchorOffset: offset} = selection;
      if (node?.nodeType !== 3 || !entry.editor.contains(node) ||
          node.parentElement.closest('[contenteditable="false"]')) return false;
      const prefix = node.data.slice(0, offset);
      if (!prefix.endsWith('\\)') && !prefix.endsWith('\\]')) return false;
      const tokens = Formula.tokenize(prefix);
      const token = tokens.at(-1);
      if (token?.type !== 'math') return false;
      const range = document.createRange();
      const opener = prefix.lastIndexOf(token.display ? '\\[' : '\\(');
      let start = opener;
      while (start > 0 && prefix[start - 1] === '\\') start--;
      range.setStart(node, start);
      range.setEnd(node, offset);
      const fragment = range.createContextualFragment(tokenHTML(this.formulaHTML(token), token.display));
      const chip = fragment.querySelector('[data-formula-token]');
      range.deleteContents();
      range.insertNode(fragment);
      this.restoreCaret(entry, rangeBesideToken(chip, true));
      return true;
    }

    setupFormulaDialog() {
      const dialog = $('editor-formula-dialog');
      if (!dialog) return;
      const source = $('editor-formula-source');
      const display = $('editor-formula-display');
      const update = () => this.updateFormulaPreview();
      source.addEventListener('input', update, {signal:this.signal});
      display.addEventListener('change', update, {signal:this.signal});
      $('editor-formula-cancel').onclick = () => {
        dialog.close();
        this.restoreFormulaCaret();
      };
      $('editor-formula-form').onsubmit = event => {
        event.preventDefault();
        const formula = this.updateFormulaPreview();
        const target = this.formulaTarget;
        if (!formula || !target) return;
        const {entry, chip} = target;
        if (chip && !entry.editor.contains(chip)) { dialog.close(); return; }
        if (chip) {
          const [parsed] = Formula.tokenize(formula);
          const wrapper = chip.closest('.editor-token-boundary');
          const replacement = document.createRange().createContextualFragment(this.formulaHTML(parsed)).firstChild;
          wrapper.classList.toggle('is-display', parsed.display);
          chip.replaceWith(replacement);
          target.chip = replacement;
          entry.editor.dispatchEvent(new Event('input', {bubbles: true}));
        } else target.insertion = formula;
        dialog.close();
        this.restoreFormulaCaret();
      };
      dialog.addEventListener('close', () => {
        if (!dialog.open) this.restoreFormulaCaret();
      }, {signal:this.signal});
    }

    restoreFormulaCaret() {
      const target = this.formulaTarget;
      this.formulaTarget = null;
      if (!target || !target.entry.editor.isConnected || target.entry.editor.closest('[hidden]')) return;
      const {entry, chip, range, insertion} = target;
      if (chip && !entry.editor.contains(chip)) return;
      this.restoreCaret(entry, chip ? rangeBesideToken(chip, true) : range);
      if (insertion) this.insertText(insertion);
    }

    openFormula(field, source = '', chip = null) {
      const entry = this.editors.get(field);
      const dialog = $('editor-formula-dialog');
      if (!entry || !dialog || dialog.open) return;
      this.active = entry;
      if (!chip) this.rememberCaret(entry);
      this.formulaTarget = {entry, chip, range: entry.range?.cloneRange() ?? null};
      const input = $('editor-formula-source');
      $('editor-formula-title').textContent = chip ? '编辑公式' : '插入公式';
      $('editor-formula-display').checked = source.startsWith('\\[');
      input.value = /^\\[([]/.test(source) ? source.slice(2).replace(/\\[)\]]$/, '') : source;
      this.updateFormulaPreview();
      dialog.showModal();
      input.focus();
      input.select();
    }

    updateFormulaPreview() {
      const input = $('editor-formula-source').value.trim();
      const display = $('editor-formula-display').checked;
      const formula = display ? '\\[' + input + '\\]' : '\\(' + input + '\\)';
      const errors = /\\[()[\]]/.test(input) ? ['请只填写公式内容，行内或独立显示可在上方切换。'] : Formula.check(formula);
      $('editor-formula-preview').innerHTML = input && !errors.length ? Formula.render(formula) : '';
      $('editor-formula-message').textContent = input ? errors[0] || '' : '输入公式后显示预览。';
      $('editor-formula-apply').disabled = !input || !!errors.length;
      return input && !errors.length ? formula : '';
    }

    closeFormula() {
      const dialog = $('editor-formula-dialog');
      this.formulaTarget = null;
      if (dialog?.open) dialog.close();
    }

    syncFields() {
      for (const entry of this.editors.values()) {
        entry.editor.innerHTML = this.fieldHTML(entry.input.value, entry.field);
        entry.range = null;
      }
    }

    updateChips() {
      for (const entry of this.editors.values()) {
        for (const chip of entry.editor.querySelectorAll('[data-image-token]')) {
          const part = ImageReferences.parts(chip.dataset.imageToken)[0];
          const index = this.items.findIndex(item => item.file === part?.file);
          if (index < 0) continue;
          chip.innerHTML = '图片' + (index + 1) + (part.scale ? '<small>' + part.scale + '%</small>' : '');
          chip.title = this.label(index) + ' · 点击设置缩放';
          chip.setAttribute('aria-label', chip.title);
        }
      }
    }

    insertText(text) {
      const entry = this.restoreCaret();
      if (!entry) return;
      // insertHTML retains native undo/redo for editable text and atomic image chips.
      document.execCommand('insertHTML', false, this.fieldHTML(text, entry.field).replace(/\n/g, '<br>'));
      entry.input.value = plainText(entry.editor);
      this.rememberCaret(entry);
      entry.input.dispatchEvent(new Event('input', {bubbles: true}));
    }

    insertPageBreak() {
      const entry = this.editors.get('explanation');
      if (!entry) return;
      entry.range?.collapse(false);
      this.active = entry;
      this.insertText(Formula.pageBreakMarker);
    }

    colorSelection(field, color) {
      const entry = this.editors.get(field);
      const range = entry?.range;
      if (!range || range.collapsed || !entry.editor.contains(range.commonAncestorContainer)) return false;
      const selected = range.cloneContents();
      if (!selected.textContent.trim() || selected.querySelector('[data-image-token]')) return false;
      const prefix = document.createRange();
      prefix.selectNodeContents(entry.editor);
      for (const [node, offset] of [[range.startContainer, range.startOffset], [range.endContainer, range.endOffset]]) {
        prefix.setEnd(node, offset);
        if (Formula.tokenize(plainText(prefix.cloneContents())).some(token => token.type === 'error')) return false;
      }
      this.active = entry;
      const text = selectedText(range, entry.editor).replace(/\[\/?(?:black|red|blue)\]/g, '');
      this.insertText(`[${color}]${text}[/${color}]`);
      return true;
    }

    focusField(field) {
      const entry = this.editors.get(field);
      if (entry) { this.active = entry; this.restoreCaret(); }
      else $('f-' + field)?.focus();
    }

    open(id, images) {
      this.questionId = id;
      this.items = images.map(item => ({...item}));
      this.original = JSON.stringify(this.images());
      this.active = null;
      for (const entry of this.editors.values()) entry.range = null;
      this.message('');
      this.render();
    }

    images({preview = false} = {}) {
      return this.items.map(({file, alt, placement, preview: source}) => ({
        file, alt, ...(placement ? {placement} : {}), ...(preview && source ? {preview: source} : {})
      }));
    }
    pendingFiles() {
      return this.items.filter(item => item.pending).map(item => [item.file, item.pending]);
    }

    async restoreDraftImages(images, files) {
      return Promise.all(images.map(async item => {
        const pending = files.get(item.file);
        if (!pending) return item;
        return {...item, pending, preview: await this.readPreview(pending)};
      }));
    }

    readPreview(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error('读取图片失败'));
        reader.readAsDataURL(file);
      });
    }

    dirty() { return this.original !== JSON.stringify(this.images()); }
    message(text) { $('image-message').textContent = text; }
    changed() { this.message('图片更改尚未保存，请点击“保存到本地”。'); return this.onChange(); }
    label(index) { return '图片' + (index + 1) + '-' + (this.items[index].alt || '未命名'); }
    source(item) { return item.preview || '/assets/' + encodeURIComponent(this.questionId) + '/' + encodeURIComponent(item.file); }

    marker(oldFile, newFile) {
      for (const field of fields) {
        const input = $('f-' + field);
        if (input) input.value = ImageReferences.replace(input.value, oldFile, newFile);
      }
      this.syncFields();
    }

    remove(index) {
      const old = this.items[index];
      if (!old) return;
      this.items.splice(index, 1);
      this.marker(old.file, null);
      this.render();
      this.changed();
    }

    async add(file, index, {preserveName = false} = {}) {
      if (file.size > 10 * 1024 * 1024) throw Error('单张图片不能超过10 MB。');
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw Error('请选择PNG、JPEG或WebP图片。');
      if (index === undefined && this.items.length >= 20) throw Error('每道题最多20张图片。');
      const items = this.items;
      const previous = items[index];
      const preview = await this.readPreview(file);
      await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = resolve;
        image.onerror = () => reject(Error('图片无法解码，请换一张图片'));
        image.src = preview;
      });
      if (this.items !== items || (index !== undefined && (!previous || items[index] !== previous))) return;
      if (index === undefined && items.length >= 20) throw Error('每道题最多20张图片。');
      const item = {
        file: 'pending-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('') + '.' + ({'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp'}[file.type]),
        alt: preserveName && previous ? previous.alt : file.name.replace(/\.[^.]+$/, '').slice(0, 180) || '未命名',
        placement: previous ? previous.placement : 'manual', pending: file, preview
      };
      if (index === undefined) this.items.push(item);
      else { this.items[index] = item; this.marker(previous.file, item.file); }
      await this.changed();
      if (this.items === items) this.render();
    }

    render() {
      $('editor-image-list').innerHTML = this.items.length ? this.items.map((item, index) =>
        '<article class="editor-image-card"><div class="editor-image-thumbnail"><img src="' + escape(this.source(item)) + '" alt="' + escape(this.label(index)) + '"></div><div class="editor-image-details"><p class="editor-image-title" title="' + escape(this.label(index)) + '">' + escape(this.label(index)) + '</p><label class="image-name-label"><span>名称</span><input type="text" maxlength="180" data-image-name="' + index + '" value="' + escape(item.alt) + '" aria-label="图片' + (index + 1) + '名称"></label><div class="image-actions"><label class="replace-image">替换图片<input type="file" accept="image/png,image/jpeg,image/webp" data-replace-image="' + index + '" aria-label="替换图片' + (index + 1) + '"></label><button type="button" data-process-image="' + index + '">处理图片</button><button type="button" data-remove-image="' + index + '">删除</button></div></div></article>'
      ).join('') : '<p class="image-shelf-empty">还没有图片，上传后可从上方插入到题目、答案、解析或备注。</p>';
      if ($('editor-image-count')) $('editor-image-count').textContent = this.items.length + ' / 20';
    }

    openPicker(targetField) {
      this.pickerEntry = this.editors.get(targetField) || this.active || this.editors.get('question');
      const field = this.pickerEntry?.field || 'question';
      $('image-picker-target').textContent = '插入到' + labels[field] + '的光标位置';
      $('image-picker-list').innerHTML = this.items.length ? this.items.map((item, index) =>
        '<button class="image-picker-card" type="button" data-pick-image="' + index + '"><img src="' + escape(this.source(item)) + '" alt=""><span>' + escape(this.label(index)) + '</span></button>'
      ).join('') : '<p class="image-shelf-empty">请先为这道题上传图片。</p>';
      $('image-picker').showModal();
    }

    openScale(chip, entry) {
      const part = ImageReferences.parts(chip.dataset.imageToken)[0];
      const index = this.items.findIndex(item => item.file === part?.file);
      if (index < 0) return;
      this.active = entry;
      entry.range = rangeBesideToken(chip, true);
      this.scaleTarget = {chip, entry, part};
      $('image-scale-title').textContent = this.label(index);
      $('image-scale-preview').src = this.source(this.items[index]);
      $('image-scale-preview').alt = this.label(index);
      $('image-scale-value').value = part.scale || 100;
      this.updateScalePreview();
      $('image-scale-dialog').showModal();
    }

    updateScalePreview() {
      const scale = Number($('image-scale-value').value);
      $('image-scale-output').textContent = scale + '%';
      $('image-scale-preview').style.width = scale + '%';
    }

    applyScale() {
      const target = this.scaleTarget;
      if (!target || !target.chip.isConnected) return;
      const scale = Math.max(10, Math.min(100, Math.round(Number($('image-scale-value').value) || 60)));
      target.chip.dataset.imageToken = ImageReferences.marker(target.part.file, scale);
      this.updateChips();
      target.entry.input.value = plainText(target.entry.editor);
      target.entry.input.dispatchEvent(new Event('input', {bubbles: true}));
      this.changed();
      $('image-scale-dialog').close();
    }

    async upload() {
      if (this.busy) throw Error('图片正在保存，请稍候。');
      this.busy = true;
      $('save-question-btn').disabled = true;
      try {
        for (const item of this.items) {
          if (!item.pending) continue;
          const response = await fetch('/api/assets/' + encodeURIComponent(this.questionId), {
            method: 'POST', headers: {'X-Zhixu-Local': '1', 'Content-Type': item.pending.type}, body: item.pending
          });
          const data = await response.json();
          if (!response.ok) throw Error(data.error || '图片上传失败');
          const previousFile = item.file;
          item.file = data.file;
          delete item.pending;
          delete item.preview;
          this.marker(previousFile, data.file);
        }
        this.render();
      } finally { this.busy = false; $('save-question-btn').disabled = false; }
    }
  }
  window.ImageEditor = ImageEditor;
})();
