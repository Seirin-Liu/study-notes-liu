// All single-select fields share one popup. Native selects keep the values and form events.
import { $ } from "./00-core.js";

  const dropdowns=new Map();
  let openDropdownField;

  function syncDropdown(id){
    const field=dropdowns.get(id);
    if(!field)return;
    const {select,button,label,name}=field;
    const value=select.selectedOptions[0]?.label||'';
    label.textContent=value;
    button.disabled=select.disabled;
    button.setAttribute('aria-label',value ? name+'：'+value : name);
  }

  function focusDropdown(id){
    dropdowns.get(id)?.button.focus();
  }

  function closeDropdown(restoreFocus=false){
    if(!openDropdownField)return;
    const {button}=openDropdownField;
    openDropdownField=undefined;
    $('dropdown-menu').hidden=true;
    button.setAttribute('aria-expanded','false');
    if(restoreFocus)button.focus({preventScroll:true});
  }

  function openDropdown(field,edge){
    closeDropdown();
    const {select,button}=field;
    const menu=$('dropdown-menu');
    const options=Array.from(select.options).filter(option=>!option.disabled&&!option.closest('optgroup:disabled'));
    if(!options.length)return;

    const items=options.map(option=>{
      const item=document.createElement('button');
      item.type='button';
      item.tabIndex=-1;
      item.dataset.optionIndex=option.index;
      item.setAttribute('role','menuitemradio');
      item.setAttribute('aria-checked',String(option.selected));
      item.textContent=option.label;
      return item;
    });
    menu.replaceChildren(...items);
    menu.setAttribute('aria-labelledby',button.id);
    menu.hidden=false;
    const rect=button.getBoundingClientRect();
    const viewportWidth=document.documentElement.clientWidth;
    const margin=8;
    const gap=6;
    const width=Math.min(Math.max(200,rect.width),viewportWidth-margin*2);
    menu.style.width=width+'px';
    menu.style.left=Math.max(margin,Math.min(rect.left,viewportWidth-width-margin))+'px';
    menu.style.maxHeight='';
    const above=rect.top-gap-margin;
    const below=innerHeight-rect.bottom-gap-margin;
    const placeBelow=below>=menu.offsetHeight||below>=above;
    menu.style.maxHeight=Math.max(0,Math.min(340,innerHeight*.7,placeBelow?below:above))+'px';
    menu.style.top=(placeBelow?rect.bottom+gap:rect.top-gap-menu.offsetHeight)+'px';
    menu.scrollTop=0;

    openDropdownField=field;
    button.setAttribute('aria-expanded','true');
    const item=edge==='last'?items.at(-1):edge==='first'?items[0]:
      items.find(item=>item.getAttribute('aria-checked')==='true')||items[0];
    item.focus({preventScroll:true});
    item.scrollIntoView({block:'nearest'});
  }

  function initDropdowns(signal){
    const menu=$('dropdown-menu');
    signal.addEventListener('abort',()=>{closeDropdown();dropdowns.clear();},{once:true});
    for(const select of document.querySelectorAll('select[id]')){
      const button=document.createElement('button');
      button.type='button';
      button.id=select.id+'-trigger';
      button.className='dropdown-control';
      button.setAttribute('aria-haspopup','menu');
      button.setAttribute('aria-expanded','false');
      button.setAttribute('aria-controls',menu.id);

      const caption=select.labels[0];
      const name=select.getAttribute('aria-label')||caption?.textContent.trim()||select.id;
      const label=document.createElement('span');
      label.className='dropdown-value';
      const arrow=document.createElement('span');
      arrow.className='dropdown-chevron';
      arrow.setAttribute('aria-hidden','true');
      button.append(label,arrow);
      select.before(button);
      select.hidden=true;
      if(caption){
        caption.htmlFor=button.id;
        if(caption.contains(select))caption.after(select);
      }

      const field={select,button,label,name};
      dropdowns.set(select.id,field);
      syncDropdown(select.id);
      select.addEventListener('change',()=>syncDropdown(select.id),{signal});
      button.onclick=()=>openDropdownField===field?closeDropdown(true):openDropdown(field);
      button.onkeydown=event=>{
        if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
        event.preventDefault();
        openDropdown(field,event.key==='ArrowUp'?'last':'first');
      };
    }

    menu.addEventListener('click',event=>{
      const item=event.target.closest('[data-option-index]');
      if(!openDropdownField||!item)return;
      const {select}=openDropdownField;
      closeDropdown(true);
      const index=Number(item.dataset.optionIndex);
      if(select.selectedIndex===index)return;
      select.selectedIndex=index;
      syncDropdown(select.id);
      select.dispatchEvent(new Event('input',{bubbles:true}));
      select.dispatchEvent(new Event('change',{bubbles:true}));
    },{signal});
    menu.addEventListener('keydown',event=>{
      if(event.key==='Escape'||event.key==='Tab'){
        if(event.key==='Escape'){event.preventDefault();event.stopPropagation();}
        closeDropdown(true);
        return;
      }
      const items=Array.from(menu.children);
      const index=items.indexOf(document.activeElement);
      const key=event.key;
      if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return;
      event.preventDefault();
      const to=key==='Home'?0:key==='End'?items.length-1:
        (index+(key==='ArrowDown'?1:-1)+items.length)%items.length;
      items[to]?.focus();
    },{signal});
    function closeOutside(event){
      if(openDropdownField&&!openDropdownField.button.contains(event.target)&&!menu.contains(event.target))closeDropdown();
    }
    document.addEventListener('pointerdown',closeOutside,{signal});
    document.addEventListener('focusin',closeOutside,{signal});
    window.addEventListener('resize',()=>closeDropdown(menu.contains(document.activeElement)),{signal});
    window.addEventListener('scroll',event=>{
      if(event.target!==menu)closeDropdown(menu.contains(document.activeElement));
    },{signal,capture:true,passive:true});
  }

export { closeDropdown, focusDropdown, initDropdowns, syncDropdown };
