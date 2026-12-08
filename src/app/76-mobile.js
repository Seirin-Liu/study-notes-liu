// 手机工具栏复用桌面控件，保持原有事件和禁用状态。
import { router } from "../router.js";
import { $ } from "./00-core.js";
import { updatePreview } from "./55-preview.js";
import { Printer } from "./browser-services.js";

const mobileLayout=matchMedia('screen and (max-width: 640px)');
function initMobileLayout(signal){
  const more=$('mobile-more'),toolbar=$('mobile-toolbar'),openPreview=$('mobile-show-preview');
  const heading=document.querySelector('.right-rail > .heading-tools');
  const controls=$('batch-selection-tools');
  if(!more||!toolbar||!openPreview||!heading||!controls)return;
  const summary=more.querySelector('summary');
  const previewLabel=openPreview.querySelector('span');
  const moves=[
    [heading,$('mobile-primary-tools')],
    [controls,$('mobile-batch-tools')]
  ].map(([element,destination])=>({element,destination,parent:element.parentNode,next:element.nextSibling}));

  function setPreview(open){
    document.body.classList.toggle('mobile-preview-open',open);
    previewLabel.textContent=open?'收起打印预览':'打印预览与设置';
    openPreview.setAttribute('aria-expanded',String(open));
  }
  function layout(){
    more.open=false;
    setPreview(false);
    for(const {element,destination,parent,next} of moves){
      if(mobileLayout.matches)destination.append(element);
      else parent.insertBefore(element,next);
    }
    requestAnimationFrame(Printer.scale);
  }
  openPreview.onclick=()=>{
    const open=!document.body.classList.contains('mobile-preview-open');
    setPreview(open);
    if(open){
      $('mobile-print-panel').scrollIntoView({block:'start'});
      requestAnimationFrame(Printer.scale);
      updatePreview();
    }
  };
  $('mobile-close-preview').onclick=()=>{
    setPreview(false);
    toolbar.scrollIntoView({block:'start'});
    summary.focus({preventScroll:true});
  };
  more.addEventListener('click',event=>{
    if(event.target.closest('button:not(:disabled), a')){
      more.open=false;
      if(event.target.closest('button')!==openPreview||!document.body.classList.contains('mobile-preview-open'))summary.focus({preventScroll:true});
    }
  },{signal});
  document.addEventListener('click',event=>{
    if(!more.contains(event.target))more.open=false;
  },{signal});
  more.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&more.open){more.open=false;summary.focus();}
  },{signal});
  $('subject-nav').addEventListener('click',()=>setPreview(false),{signal});
  const stopRoute=router.afterEach((to,from)=>{if(to.path!==from.path)setPreview(false);});
  signal.addEventListener('abort',()=>{stopRoute();document.body.classList.remove('mobile-preview-open');},{once:true});
  mobileLayout.addEventListener('change',layout,{signal});
  layout();
}

export { initMobileLayout, mobileLayout };
