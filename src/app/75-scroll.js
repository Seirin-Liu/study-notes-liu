// 记忆列表滚动位置：刷新、从编辑页返回时都能回到原处。
import { $, workspace } from "./00-core.js";
import { mobileLayout } from "./76-mobile.js";

const SCROLL_KEY = 'zhixu-scroll';
function scrollStorage() {
  try { return JSON.parse(sessionStorage.getItem(SCROLL_KEY) || '{}'); } catch { return {}; }
}
let scrollPaused = false;
function listScrollTarget() {
  return mobileLayout.matches ? window : document.querySelector('.workspace');
}
// 翻页后随题图加载贴住列表底部，用户开始操作时停止跟随。
function scrollToQuestionListEnd() {
  const panel=$('collection-panel');
  const align=()=>panel.scrollIntoView({block:'end',inline:'nearest',behavior:'instant'});
  align();

  const interaction=new AbortController();
  const resize=new ResizeObserver(align);
  resize.observe(panel);
  function stop() {
    resize.disconnect();
    interaction.abort();
  }
  for(const type of ['wheel','touchstart','pointerdown','keydown']){
    window.addEventListener(type,stop,{capture:true,passive:true,signal:interaction.signal});
  }
  return stop;
}
function saveScrollPosition(force = false) {
  if ((scrollPaused && !force) || !workspace.selectedSubject) return;
  const target = listScrollTarget();
  if (!target) return;
  const all = scrollStorage();
  all[workspace.selectedSubject] = { top: Math.round(target===window?window.scrollY:target.scrollTop), at: Date.now() };
  try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(all)); } catch {}
}
function restoreScrollPosition(instant = true) {
  if (!workspace.selectedSubject) return;
  const subjectId = workspace.selectedSubject;
  const top = scrollStorage()[subjectId]?.top ?? 0;
  // 数据尚未渲染完时容器不可滚动，稍等一帧让高度就绪
  const apply = () => {
    if(workspace.selectedSubject!==subjectId||workspace.editing)return;
    listScrollTarget()?.scrollTo({top,behavior:instant?'instant':'smooth'});
  };
  requestAnimationFrame(() => requestAnimationFrame(apply));
}
function watchScrollPosition(signal) {
  const workspace = document.querySelector('.workspace');
  if (!workspace) return;
  let timer = null;
  const onScroll = event => {
    if (scrollPaused || (event.currentTarget===window)!==mobileLayout.matches) return;
    clearTimeout(timer);
    timer = setTimeout(saveScrollPosition, 120);
  };
  workspace.addEventListener('scroll', onScroll, { signal, passive: true });
  window.addEventListener('scroll', onScroll, {signal, passive: true });
  // 离开页面前再存一次，避免防抖未触发
  window.addEventListener('beforeunload', () => saveScrollPosition(),{signal});
  window.addEventListener('pagehide', () => saveScrollPosition(),{signal});
  signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
}

// 进入编辑页时保存并暂停记录，返回后恢复
function pauseScrollTracking() {
  saveScrollPosition(true);
  scrollPaused = true;
}
function resumeScrollTracking() {
  scrollPaused = false;
}

export { pauseScrollTracking, restoreScrollPosition, resumeScrollTracking, scrollToQuestionListEnd, watchScrollPosition };
