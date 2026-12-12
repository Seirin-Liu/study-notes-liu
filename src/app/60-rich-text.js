// 轻量富文本：加粗（**…**）与下划线（__…__）的插入与取消，
import { $, toast } from "./00-core.js";
import { editorImages } from "./50-editor.js";

// 同时支持 contenteditable 编辑层和普通 textarea 两种字段形态。
    function editorFields(){return ['f-question','f-answer','f-explanation','f-notes'].map(id=>$(id)).filter(Boolean);}
  let lastField=null;
  function lastFocusedField(){
    const fields=editorFields();
    return fields.find(el=>el===document.activeElement)||(lastField&&fields.includes(lastField)?lastField:null)||$('f-question');
  }
  // 图片编辑器会把文字字段替换成 contenteditable 层（#rich-xxx），文字和选区都在那一层里。
  function richEditorFor(field){
    if(!field)return null;
    const name=field.id.replace(/^f-/,'');
    return document.getElementById('rich-'+name);
  }
  function richRangeIn(editor){
    if(!editor)return null;
    const selection=window.getSelection();
    if(!selection||!selection.rangeCount)return null;
    const range=selection.getRangeAt(0);
    if(!editor.contains(range.commonAncestorContainer))return null;
    return range;
  }
  function hasWrapAround(field,open,close){
    const start=field.selectionStart??0,end=field.selectionEnd??0;
    if(start===end)return false;
    const value=field.value;
    return (value.slice(start-open.length,start)===open&&value.slice(end,end+close.length)===close)||(value.slice(start,end).startsWith(open)&&value.slice(start,end).endsWith(close));
  }
  function markSelection(field,open,close){
    const start=field.selectionStart??field.value.length,end=field.selectionEnd??field.value.length;
    if(start===end)return false;
    if(hasWrapAround(field,open,close))return false;
    field.setRangeText(open+field.value.slice(start,end)+close,start,end,'select');
    field.focus();
    field.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  }
  function unwrapSelection(field,open,close){
    const start=field.selectionStart??0,end=field.selectionEnd??0;
    if(start===end)return false;
    const value=field.value;
    const outer=value.slice(start-open.length,start)===open&&value.slice(end,end+close.length)===close;
    const inner=value.slice(start,end).startsWith(open)&&value.slice(start,end).endsWith(close);
    if(outer)field.setRangeText(value.slice(start,end),start-open.length,end+close.length,'select');
    else if(inner)field.setRangeText(value.slice(start+open.length,end-close.length),start,end,'select');
    else return false;
    field.focus();
    field.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  }
  function applyMark(kind,targetField){
    const marks={bold:['**','**'],underline:['__','__']};
    const [open,close]=marks[kind]||['',''];
    const name=kind==='bold'?'加粗':'下划线';
    const field=targetField?$('f-'+targetField):lastFocusedField();
    if(!field)return;
    if(targetField)editorImages.focusField(targetField);
    const editor=richEditorFor(field);
    const range=richRangeIn(editor);
    if(editor){
      if(!range || range.collapsed || !range.toString().trim()){
        toast('请先选中要设置的文字，再点按钮');
        return;
      }
      const chips=editor.querySelectorAll('[data-formula-token], [data-image-token], [data-page-break-token]');
      if([...chips].some(node=>range.intersectsNode(node))){
        toast('请单独选中文字后再设置'+name);
        return;
      }
      const removing=document.queryCommandState(kind);
      if(document.execCommand(kind)){
        editor.dispatchEvent(new Event('input',{bubbles:true}));
        toast((removing?'已取消':'已应用')+name);
      }
      return;
    }
    if(field.selectionStart===field.selectionEnd){toast('请先选中要设置的文字，再点按钮');field.focus();return;}
    const removing=hasWrapAround(field,open,close);
    const changed=removing?unwrapSelection(field,open,close):markSelection(field,open,close);
    toast(changed?(removing?'已取消':'已应用')+name:('选中文字没有'+name+'格式'));
  }

  export function bindRichText(signal){
    for(const button of document.querySelectorAll('[data-wrap]')){
    button.addEventListener('mousedown',e=>e.preventDefault(),{signal});
    button.onclick=()=>applyMark(button.dataset.wrap,button.closest('[data-tool-field]')?.dataset.toolField);
  }
    document.addEventListener('focusin',e=>{if(e.target.id&&e.target.id.startsWith('f-'))lastField=e.target;},{signal});
    for(const button of document.querySelectorAll('[data-text-color]')){
    button.addEventListener('mousedown',e=>e.preventDefault(),{signal});
    button.onclick=()=>{
      const field=button.closest('[data-tool-field]').dataset.toolField;
      if(!editorImages.colorSelection(field,button.dataset.textColor))toast('请选择文字或完整公式后再设置颜色');
    };
  }
  }
