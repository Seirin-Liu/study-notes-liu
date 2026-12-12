(() => {
 'use strict';
 const $=id=>document.getElementById(id);let pages=[],index=0,renderToken=0,trackedQuestionId,explanationLocations=[];
 const esc=Formula.escape;
 function fitAtoms(root,width,height=Infinity){for(const atom of root.querySelectorAll('.formula-atom')){atom.style.fontSize='';const rect=atom.getBoundingClientRect();if(rect.width>width||rect.height>height){const factor=Math.min(width/rect.width,height/rect.height,1)*.98;atom.style.fontSize=(factor*100)+'%';atom.title='长公式已按栏宽缩小；可切换为单栏查看。';}}}
 function shown(s,key){const option=key==='equation'?'explanation':key;return option==='question'||(s[option]===undefined?s.answers!==false:s[option]!==false);}
 function page(title,number,s){const e=document.createElement('div');e.className=`paper-page ${s.paper==='A4'?'a4':''} columns-${s.columns} ${s.compact?'compact':''}`;const labels=['题目',...Object.entries({answer:'答案',explanation:'解析',notes:'备注'}).filter(([key])=>shown(s,key)).map(([,label])=>label)],mascot=window.currentMascotSrc||'/brand-dog.png';e.innerHTML=`<div class="paper-head"><h3>${esc(title)}</h3><img class="paper-brand-dog" src="${esc(mascot)}" alt="小狗图标"></div><div class="paper-columns">${Array.from({length:s.columns},()=>'<div class="paper-column"></div>').join('')}</div><div class="paper-foot"><span>${labels.join(' · ')}</span><span>第 ${number} 页</span></div>`;return e;}
 function imageSource(q,image){
  if(/^data:image\/(?:png|jpeg|webp);base64,/i.test(image.preview||''))return image.preview;
  const version=q.assetVersions?.[image.file];
  return '/assets/'+encodeURIComponent(q.id)+'/'+encodeURIComponent(image.file)+
   (version===undefined?'':'?v='+encodeURIComponent(version??'missing'));
 }
 function imageHTML(q,image,scale=null){const src=imageSource(q,image),size=ImageReferences.style(scale);return `<figure class="print-image"${size?` data-image-scale="${scale}" style="${size}"`:''}><img src="${esc(src)}" data-image="${esc(src)}" data-alt="${esc(image.alt)}" alt="${esc(image.alt)}"><figcaption>${esc(image.alt)}</figcaption></figure>`;}
 function rich(q,key,tracking=false){
  let html=ImageReferences.parts(NoteSchema.fieldText(q,key)).map(part=>{
   if(part.type==='text')return Formula.render(part.value,{
    equation:key==='equation',
    pageBreakHTML:key==='explanation'?'<span data-print-page-break></span>':'',
    placeholderMath:tracking
   });
   const image=(q.images||[]).find(x=>x.file===part.file);
   if(!image)return esc(part.raw);
   return tracking?'<figure></figure>':imageHTML(q,image,part.scale);
  }).join('');
  if(key==='question')html+=ImageReferences.unplaced(q).map(image=>imageHTML(q,image)).join('');
  return html;
 }
 function renderedImages(q,s){
  const texts=['question','answer','equation','explanation','notes'].filter(key=>shown(s,key)).map(key=>q[key]);
  const used=new Set([...texts,...ImageReferences.optionTexts(q)].flatMap(text=>ImageReferences.parts(text))
   .filter(part=>part.type==='image').map(part=>part.file));
  const fallback=new Set(ImageReferences.unplaced(q).map(image=>image.file));
  return (q.images||[]).filter(image=>used.has(image.file)||fallback.has(image.file));
 }
 function blockHTML(q,n,s,names){let html=`<div class="print-prompt"><h4 class="print-q-title">${n}. ${esc(names[q.subject])} / ${esc(NoteSchema.topicName(q.subject,q.topic))}</h4><div class="print-body">${rich(q,'question')||'请在左侧输入题目…'}</div></div>`;
  if(q.answerType==='single-choice'){
   html+=NoteSchema.optionFields.map(field=>`<div class="print-choice">${field.at(-1)}. ${rich(q,field)}</div>`).join('');
  }
  for(const[k,label,cls]of[['answer','答案','print-answer'],['equation','方程式','print-equation'],['explanation','解析','print-explanation'],['notes','备注','print-notes']])if(q[k]&&shown(s,k)){const underline=k==='answer'&&!q.answer.includes('[[image:');html+=`<div class="${cls}"><b${k==='explanation'?' data-explanation-label':''}>${label}：</b>${underline?'<u>':''}${rich(q,k)}${underline?'</u>':''}</div>`;}if(!['answer','explanation','notes'].some(key=>shown(s,key)))html+='<div class="answer-space"></div>';return html;}
 // Formula nodes are indivisible. Only surrounding prose may break across columns/pages.
 function isPrintAtom(node){
  return node.matches('.formula-atom,.formula-error,.print-q-title,img,figure');
 }

 // Formula and image nodes are indivisible during pagination.
 function units(element){
  const result=[];
  const inlineTags=new Set(['STRONG','U','B','EM','I','MARK','SPAN']);
  function walk(node,chain){
   if(node.nodeType===3){for(const char of node.data)result.push({char,chain});return;}
   if(node.nodeType!==1)return;
   if(isPrintAtom(node)){result.push(node);return;}
   const next=inlineTags.has(node.tagName)?[...chain,node]:chain;
   for(const child of node.childNodes)walk(child,next);
  }
  for(const node of element.childNodes)walk(node,[]);
  return result;
 }

 function* explanationRuns(element){
  for(const node of element.childNodes){
   if(node.nodeType===3){if(node.length)yield node;continue;}
   if(node.nodeType!==1||node.hasAttribute('data-explanation-label'))continue;
   if(isPrintAtom(node)||node.hasAttribute('data-print-page-break'))yield node;
   else yield* explanationRuns(node);
  }
 }
 const runLength=node=>node.nodeType===3?node.length:1;
 function sliceDOM(items,start,count){const f=document.createDocumentFragment();let text='';let chain=null;
 function flush(){if(!text)return;if(!chain||!chain.length){f.append(document.createTextNode(text));}
  else{let host=null;for(const tag of chain){const el=tag.cloneNode(false);(host||f).appendChild(el);host=el;}host.appendChild(document.createTextNode(text));}
  text='';}
 for(let i=start;i<start+count;i++){const item=items[i];
  if(item?.char!==undefined){
   if(chain!==item.chain){flush();chain=item.chain;}
   text+=item.char;
  }
  else if(typeof item==='string'){flush();chain=null;text+=item;}
  else{flush();chain=null;f.append(item.cloneNode(true));}}
 flush();return f;}
 function questionBlock(q,number,s,names){
  const block=document.createElement('section');
  block.className='print-question';
  block.innerHTML=blockHTML(q,number,s,names);
  splitExplanation(block.querySelector('.print-explanation'));
  return block;
 }
 function splitExplanation(explanation){
  const markers=explanation?.querySelectorAll('[data-print-page-break]');
  if(!markers?.length)return;

  const label=explanation.firstElementChild;
  const range=document.createRange();
  range.setStartAfter(label);
  const parts=[];
  let partIndex=0;
  for(const marker of [...markers,null]){
   if(marker)range.setEndBefore(marker);
   else range.setEnd(explanation,explanation.childNodes.length);
   const content=range.cloneContents();
   if(content.textContent.trim()||content.querySelector('figure,.formula-atom,.formula-error')){
    const part=explanation.cloneNode(false);
    if(!parts.length)part.append(label.cloneNode(true));
    if(partIndex)part.dataset.pageBreakBefore='';
    part.dataset.explanationPart=String(partIndex);
    part.append(content);
    parts.push(part);
   }
   if(marker){
    range.setStartAfter(marker);
    partIndex++;
   }
  }
  explanation.replaceWith(...parts);
 }
 function usedHeight(col){
  const last=col.lastElementChild;
  return last?last.getBoundingClientRect().bottom-col.getBoundingClientRect().top+parseFloat(getComputedStyle(last).marginBottom):0;
 }
 // Place each complete question in the tightest available column. Oversized
 // questions still go through regular pagination so their content can split.
 function packQuestionOrder(heights,capacity){
  const bins=[],oversized=[];
  const sorted=heights.map((height,index)=>({height,index})).sort((a,b)=>b.height-a.height||a.index-b.index);
  for(const {height,index} of sorted){
   if(height>capacity){oversized.push(index);continue;}
   let best=null;
   for(const bin of bins){
    if(bin.remaining>=height&&(!best||bin.remaining<best.remaining))best=bin;
   }
   if(!best){best={remaining:capacity,items:[]};bins.push(best);}
   best.items.push(index);
   best.remaining-=height;
  }
  return [...oversized.sort((a,b)=>a-b),...bins.sort((a,b)=>a.remaining-b.remaining).flatMap(bin=>bin.items)];
 }
 function measureQuestionOrder(items,s,title,names,measure){
  const probe=page(title,1,s);
  measure.append(probe);
  const col=probe.querySelector('.paper-column');
  const capacity=col.clientHeight;
  // Measure using the widest question number to avoid underestimating wrapped headings.
  const heights=items.map(q=>{
   const block=questionBlock(q,items.length,s,names);
   col.replaceChildren(block);
   fitAtoms(block,col.clientWidth,capacity*.8);
   return Math.ceil(usedHeight(col));
  });
  probe.remove();
  return packQuestionOrder(heights,capacity);
 }
 function layoutScore(pages){
  const columns=pages.flatMap(p=>[...p.querySelectorAll('.paper-column')]);
  while(columns.length&&!columns.at(-1).childElementCount)columns.pop();
  columns.pop();
  return {pages:pages.length,gap:columns.reduce((sum,col)=>sum+Math.max(0,col.clientHeight-usedHeight(col)),0)};
 }
 function partBreaks(tokens,keepHeadings=false){
  const paragraphs=[],lines=[];
  let lineStart=0,keepWithNext=false;
  for(let index=0;index<tokens.length;index++){
   if(tokens[index].char!=='\n')continue;
   const next=index+1;
   const content=tokens.slice(lineStart,index).filter(unit=>unit.char?.trim()!=='');
   const blank=lineStart>0&&!content.length;
   lineStart=next;
   // Keep standalone bold headings with the first line of their content.
   if(keepHeadings&&content.length)keepWithNext=content.every(unit=>unit.chain?.some(node=>node.tagName==='STRONG'));
   if(keepWithNext)continue;
   lines.push(next);
   const following=tokens.slice(next,next+20).map(unit=>unit.char??'\ufffc').join('');
   if(blank||/^[ \t\u3000]*(?:[（(][0-9０-９]+[）)]|[0-9０-９]+(?:[.．](?![0-9０-９])|、)|[一二三四五六七八九十]+[、．]|[①-⑳])/.test(following)){
    paragraphs.push(next);
   }
  }
  return {paragraphs,lines};
 }
 function preferredPartEnd(breaks,offset,limit,preferParagraph){
  const within=point=>point>offset&&point<=limit;
  const paragraph=breaks.paragraphs.findLast(within);
  if(paragraph!==undefined&&(!preferParagraph||preferParagraph(paragraph)))return paragraph;
  return breaks.lines.findLast(within);
 }
 function* fittingPartEnd(part,tokens,offset,fits){
  function* fitsThrough(end){
   part.replaceChildren(sliceDOM(tokens,offset,end-offset));
   const result=fits();
   yield;
   return result;
  }
  // Find a nearby bound before bisecting so a one-column fit never lays out
  // half of the remaining explanation just to reject it.
  let best=offset, step=128, high=Math.min(offset+step,tokens.length);
  while(yield* fitsThrough(high)){
   best=high;
   if(best===tokens.length)return best;
   step*=2;
   high=Math.min(offset+step,tokens.length);
  }
  high--;
  for(let low=best+1;low<=high;){
   const middle=(low+high)>>1;
   if(yield* fitsThrough(middle)){best=middle;low=middle+1;}
   else high=middle-1;
  }
  return best;
 }
 function* paginate(items,s,title,names,measure){
  const pages=[];
  const fillColumns=s.paper==='B5';
  let columnIndex=0,columns,col;
  function addPage(){
   const sheet=page(title,pages.length+1,s);
   measure.append(sheet);
   pages.push(sheet);
   columns=sheet.querySelectorAll('.paper-column');
   columnIndex=0;
   col=columns[0];
  }
  function advance(){
   columnIndex++;
   if(columnIndex===columns.length)addPage();
   else col=columns[columnIndex];
  }
  const fits=()=>col.scrollHeight<=col.clientHeight+1;
  const tooTall=()=>Error('内容过高，无法完整分页。可尝试切换单栏或调小题图。');
  addPage();

  for(const [index,q] of items.entries()){
   const block=questionBlock(q,index+1,s,names);
   col.append(block);
   fitAtoms(block,col.clientWidth,col.clientHeight*.8);
   const manualBreak=block.querySelector('[data-page-break-before]');
   if(!manualBreak&&fits()){yield;continue;}
   yield;
   block.remove();

   // A complete question that does not fit starts in the first empty column.
   if(!manualBreak&&col.childElementCount){
    advance();
    col.append(block);
    fitAtoms(block,col.clientWidth,col.clientHeight*.8);
    if(fits()){yield;continue;}
    yield;
    block.remove();
   }

   const heading=block.querySelector('.print-q-title');
   const parts=[block.querySelector('.print-body'),...[...block.children].slice(1)];
   let section;
   function startSection(continued){
    section=document.createElement('section');
    section.className=continued?'print-question continued':'print-question';
    const label=heading.cloneNode(true);
    if(continued)label.textContent+='（续）';
    section.append(label);
    col.append(section);
   }
   function continueQuestion(){
    advance();
    startSection(true);
   }
   startSection(false);

   for(const part of parts){
    if(part.hasAttribute('data-page-break-before')){
     addPage();
     startSection(true);
    }
    section.append(part);
    const alreadyFits=fits();
    yield;
    if(alreadyFits)continue;
    const tokens=units(part);
    if(!tokens.length){
     if(section.childElementCount===2)throw tooTall();
     part.remove();
     continueQuestion();
     section.append(part);
     if(!fits())throw tooTall();
     continue;
    }

    const breaks=partBreaks(tokens,fillColumns);
    let offset=0,piece=part;
    while(offset<tokens.length){
     const limit=yield* fittingPartEnd(piece,tokens,offset,fits);
     const nearColumnEnd=point=>{
      if(!fillColumns||point===limit)return true;
      piece.replaceChildren(sliceDOM(tokens,offset,point-offset));
      const lineHeight=parseFloat(getComputedStyle(piece).lineHeight);
      // On B5, prefer a nearby line break if a paragraph would leave several lines blank.
      return col.clientHeight-usedHeight(col)<=lineHeight*3;
     };
     const boundary=limit===tokens.length?limit:preferredPartEnd(breaks,offset,limit,nearColumnEnd);
     if(boundary===undefined&&section.childElementCount>2){
      // Keep a paragraph intact if this column cannot reach its first break.
      piece.remove();
      continueQuestion();
      section.append(piece);
      continue;
     }
     if(limit===offset)throw tooTall();

     const end=boundary??limit;
     piece.replaceChildren(sliceDOM(tokens,offset,end-offset));
     offset=end;
     if(offset<tokens.length){
      continueQuestion();
      piece=part.cloneNode(false);
      section.append(piece);
     }
    }
   }
  }
  return pages;
 }
 function finishPagination(steps){
  let result=steps.next();
  while(!result.done)result=steps.next();
  return result.value;
 }

 async function paginateDraft(steps,token){
  const budget=10;
  let started=performance.now();
  for(let result=steps.next();;result=steps.next()){
   if(result.done)return result.value;
   if(performance.now()-started<budget)continue;
   // Yield to pending input and painting before the next layout measurement.
   if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
   else await new Promise(resolve=>setTimeout(resolve,0));
   if(token!==renderToken){steps.return();return null;}
   started=performance.now();
  }
 }

 function indexExplanation(sheets){
  const offsets=new Map();
  return sheets.flatMap((sheet,page)=>[...sheet.querySelectorAll('.print-explanation')].map((element,block)=>{
   const part=Number(element.dataset.explanationPart||0);
   const start=offsets.get(part)||0;
   let end=start;
   for(const run of explanationRuns(element))end+=runLength(run);
   offsets.set(part,end);
   return {page,block,part,start,end};
  }));
 }

 // Use the same rendered units as pagination, including indivisible formulas and images.
 function explanationPosition(q,offset){
  const source=q.explanation;
  let character=0xe000;
  while(source.includes(String.fromCharCode(character)))character++;
  const marker=String.fromCharCode(character);
  const template=document.createElement('template');
  template.innerHTML=rich({...q,explanation:source.slice(0,offset)+marker+source.slice(offset)},'explanation',true);
  let part=0, position=0;
  for(const run of explanationRuns(template.content)){
   const found=run.textContent.indexOf(marker);
   if(found!==-1)return {part,position:position+(run.nodeType===3?found:0)};
   if(run.nodeType===1&&run.hasAttribute('data-print-page-break')){part++;position=0;}
   else position+=runLength(run);
  }
  return null;
 }

 function scrollToExplanation(element,position){
  let run, runOffset=0;
  for(const node of explanationRuns(element)){
   run=node;
   runOffset=Math.min(position,runLength(node)-1);
   if(position<runLength(node))break;
   position-=runLength(node);
  }
  let target=run||element;
  if(run?.nodeType===3){
   target=document.createRange();
   target.setStart(run,runOffset);
   target.setEnd(run,runOffset+1);
  }
  for(const container of [$('preview-stage'),$('mobile-print-panel')]){
   if(!container.clientHeight||container.scrollHeight<=container.clientHeight)continue;
   const box=container.getBoundingClientRect(), rect=target.getBoundingClientRect();
   if(rect.top<box.top+8)container.scrollTop+=rect.top-box.top-8;
   else if(rect.bottom>box.bottom-8)container.scrollTop+=rect.bottom-box.bottom+8;
  }
 }

 function followExplanation(q,offset){
  if(trackedQuestionId!==q.id||!explanationLocations.length||!q.explanation)return;
  const caret=explanationPosition(q,offset);
  if(!caret)return;
  const currentPart=explanationLocations.filter(location=>location.part===caret.part);
  const location=currentPart.find(item=>caret.position<item.end)||currentPart.at(-1)||
   explanationLocations.find(item=>item.part>caret.part)||explanationLocations.at(-1);
  if(index!==location.page){index=location.page;show();}
  const element=$('preview-canvas').querySelectorAll('.print-explanation')[location.block];
  if(element)scrollToExplanation(element,Math.max(0,caret.position-location.start));
 }

 function clear(){
  pages=[];
  trackedQuestionId=undefined;
  explanationLocations=[];
  index=0;
  $('print-root').replaceChildren();
  $('preview-canvas').replaceChildren();
  $('page-indicator').textContent='0 / 0';
  $('prev-page').disabled=true;
  $('next-page').disabled=true;
  notifyPageShown();
 }
 async function render(items,s,title,names,optimize=false,trackExplanation=false){
  const token=++renderToken;
  const assets=new Map([['/brand-dog.png','打印图标']]);
  for(const q of items){
   for(const image of renderedImages(q,s)){
    const label=(image.alt?image.alt+'（'+image.file+'）':image.file)+' · '+q.id;
    if(!image.preview&&q.assetVersions?.[image.file]===null)throw Error('找不到题图：'+label);
    assets.set(imageSource(q,image),label);
   }
  }
  try{
   await Promise.all([...assets].map(([src,label])=>new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=resolve;
    image.onerror=()=>reject(Error('无法加载 '+label));
    image.src=src;
   })));
  }catch(error){if(token!==renderToken)return;throw error;}
  if(token!==renderToken)return;
  const nextTrackedQuestion=trackExplanation?items[0]?.id:undefined;
  const sameDraft=nextTrackedQuestion!==undefined&&trackedQuestionId===nextTrackedQuestion;
  if(!items.length){
   clear();
   $('preview-empty').hidden=false;
   $('print-btn').disabled=true;
   $('print-count').textContent='';
   return;
  }

  const measure=document.createElement('div');
  $('measure-root').replaceChildren(measure);
  let printedItems=items, nextPages;
  try{
   const pagination=paginate(items,s,title,names,measure);
   const original=trackExplanation?await paginateDraft(pagination,token):finishPagination(pagination);
   if(!original||token!==renderToken)return;
   nextPages=original;
   if(optimize&&items.length>1){
    const originalScore=layoutScore(original);
    measure.replaceChildren();
    const order=measureQuestionOrder(items,s,title,names,measure);
    if(order.some((index,position)=>index!==position)){
     const reorderedItems=order.map(index=>items[index]);
     const candidate=finishPagination(paginate(reorderedItems,s,title,names,measure));
     const score=layoutScore(candidate);
     if(score.pages<originalScore.pages||
       (score.pages===originalScore.pages&&score.gap<originalScore.gap-1)){
      nextPages=candidate;
      printedItems=reorderedItems;
     }
    }
   }
  }finally{
   measure.remove();
  }
  pages=nextPages;
  $('print-root').replaceChildren();
  $('preview-empty').hidden=true;
  $('print-count').textContent=items.length+' 题';
  index=sameDraft?Math.min(index,pages.length-1):0;
  trackedQuestionId=nextTrackedQuestion;
  explanationLocations=trackExplanation?indexExplanation(pages):[];
  for(const p of pages)$('print-root').append(p.cloneNode(true));$('dynamic-print-style').textContent=`@page { size: ${s.paper==='B5'?'176mm 250mm':'210mm 297mm'}; margin: 0; }`;$('preview-meta').textContent=`${s.paper} · ${s.columns===2?'双栏':'单栏'} · ${s.compact?'约 9 pt':'约 10 pt'}`;
  const invalid=$('print-root').querySelector('.formula-error');$('print-btn').disabled=!!invalid;if(invalid)$('preview-meta').textContent='有公式待修正，暂不可打印';show();
  return printedItems.map(q=>q.id);
 }
 function notifyPageShown(){$('preview-canvas').dispatchEvent(new Event('printpreviewpagechange'));}
 function show(){if(!pages.length)return;const holder=document.createElement('div');holder.className='preview-page-holder';holder.append(pages[index].cloneNode(true));$('preview-canvas').replaceChildren(holder);scale();$('page-indicator').textContent=`${index+1} / ${pages.length}`;$('prev-page').disabled=index===0;$('next-page').disabled=index===pages.length-1;notifyPageShown();}
 function scale(){const holder=document.querySelector('.preview-page-holder');if(!holder)return;const p=holder.firstElementChild,w=Math.max(100,Math.min($('preview-stage').clientWidth-22,420)),s=w/p.offsetWidth;holder.style.width=w+'px';holder.style.height=p.offsetHeight*s+'px';p.style.transform=`scale(${s})`;}
 window.Printer={render,clear,followExplanation,cancel(){renderToken++;},previous(){if(index>0){index--;show();}},next(){if(index<pages.length-1){index++;show();}},last(){if(index<pages.length-1){index=pages.length-1;show();}},scale};
})();
