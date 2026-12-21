'use strict';
// Animation is an enhancement. A state update is never gated on a timer.
window.MotionUI=(()=>{
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const effects=new Map(), pending=new Map();
 let sharing=null, listTime=-Infinity;
 // Motion starts on the input frame. Only the stagger delays an individual card.
 const ms=Object.freeze({menu:250,panel:300,card:300,move:350,section:350,select:300,
   page:400,banner:400,pulse:300,settle:300,stagger:35});
 const ease='cubic-bezier(.27,.08,.28,1)';
 const travel='cubic-bezier(.32,0,.22,1)';
 const dissolve='cubic-bezier(.36,0,.36,1)';
 const off=()=>reduced.matches||document.hidden||!Element.prototype.animate;
 function stop(el){
  const a=effects.get(el);
  if(a){effects.delete(el);a.cancel()}
 }
 function play(el,frames,duration=ms.card,delay=0,easing=ease){
  if(!el||!el.isConnected||off())return;
  if(effects.has(el)){
   // Sample the interrupted pose before disposing its animation.
   const style=getComputedStyle(el);
   const start={};
   for(const key of Object.keys(frames[0]))start[key]=style[key];
   stop(el);frames=[start,...frames.slice(1)]
  }
  const anim=el.animate(frames,{duration,delay,easing,fill:'backwards'});
  effects.set(el,anim);
  anim.onfinish=anim.oncancel=()=>{if(effects.get(el)===anim)effects.delete(el)};
  return anim
 }
 const enter=(el,y=12,duration=ms.card,delay=0)=>play(el,[
  {opacity:.3,transform:`translateY(${y}px)`},{opacity:1,transform:'none'}],duration,delay);
 function quiet(){
  for(const el of effects.keys())stop(el);
  sharing?.skipTransition();
  document.querySelectorAll('.heroTap').forEach(x=>x.style.removeProperty('translate'))
 }
 if(reduced.addEventListener)reduced.addEventListener('change',quiet);
 else reduced.addListener?.(quiet);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){quiet();flush()}});
 // Capture the visual position before a list is replaced. A second change
 // starts at the interpolated positions rather than the previous end state.
 const rows='.rowPrint,.posterCard,.tile.venue';
 const key=el=>el.querySelector('[data-do^="detail:"]')?.dataset.do;
 function boxes(root){
  const before=new Map();
  if(root&&!off())for(const el of root.querySelectorAll(rows)){
   const r=el.getBoundingClientRect();
   if(r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth)before.set(key(el),r)
  }
  return before
 }
 function list(root,before){
  if(!root||off())return;
  const fast=performance.now()-listTime<120;
  listTime=performance.now();
  const empty=root.querySelector('.empty');
  if(empty){
   if(!fast)enter(empty,12,ms.section);
   return
  }
  const items=[...root.querySelectorAll(rows)].slice(0,16).map(el=>[el,el.getBoundingClientRect()]);
  let n=0;
  for(const [el,r] of items){
   if(r.top>innerHeight||r.bottom<0||r.left>innerWidth||r.right<0)continue;
   const from=before?.get(key(el));
   if(from){
    const dx=from.x-r.x,dy=from.y-r.y;
    if(Math.abs(dx)+Math.abs(dy)>1&&Math.abs(dy)<450)play(el,[{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],ms.move,0,travel)
   }else if(!fast&&n<6)enter(el,12,ms.card,ms.stagger*n++)
  }
 }
 // Only decorate new, below-the-fold sections. Content stays visible
 // without IntersectionObserver or when a user scrolls past very quickly.
 const seen=new WeakSet();
 const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
  for(const {isIntersecting,target,boundingClientRect:r} of entries){
   if(!isIntersecting)continue;
   observer.unobserve(target);
   if(r.top>0&&target.isConnected)enter(target,16,ms.section);
  }
 },{threshold:.07}):null;
 function observe(){
  observer?.disconnect();
  if(off())return;
  for(const el of document.querySelectorAll('#main>.section,#banner,.calendarRow')){
   if(!seen.has(el)&&el.getBoundingClientRect().top>=innerHeight)observer?.observe(el);
   seen.add(el)
  }
 }
 // Crossfade the two selections in place, including after the group is rebuilt.
 const choiceSelector='button[aria-pressed=true],button[aria-current=page]';
 const colors=el=>{
  const css=getComputedStyle(el);
  return {backgroundColor:css.backgroundColor,color:css.color}
 };
 function mark(root){
  if(!root||off())return;
  const old=root.querySelector(choiceSelector);
  if(!old)return;
  return {key:old.dataset.do,states:new Map([...root.querySelectorAll('button[data-do]')].map(b=>[b.dataset.do,colors(b)]))}
 }
 function fadeMark(root,before){
  if(!before||!root||off())return;
  const next=root.querySelector(choiceSelector)?.dataset.do;
  if(!next||next===before.key)return;
  for(const btn of root.querySelectorAll('button[data-do]')){
   if(btn.dataset.do!==next&&btn.dataset.do!==before.key)continue;
   const from=before.states.get(btn.dataset.do);
   if(!from)continue;
   stop(btn);play(btn,[from,colors(btn)],ms.select,0,dissolve)
  }
 }
 // Allow any new intent to skip the outgoing transition immediately.
 for(const type of ['pointerdown','keydown','wheel','touchstart']){
  window.addEventListener(type,()=>sharing?.skipTransition(),{capture:true,passive:true})
 }
 let generation=0;
 function crossfade(change){
  const token=++generation;
  sharing?.skipTransition();
  if(off()||!document.startViewTransition){change();return}
  // Only the full viewport is captured. Neither poster gets a geometric transition.
  const vt=sharing=document.startViewTransition(()=>{if(token===generation)change()});
  vt.ready.catch(()=>{});
  const cleanup=()=>{if(sharing===vt)sharing=null};
  vt.finished.then(cleanup,cleanup)
 }
 function cancelFade(){generation++;sharing?.skipTransition()}
 function pulse(el){
  play(el,[{transform:'scale(.92)'},{transform:'scale(1.07)'},{transform:'scale(1)'}],ms.pulse,0,'ease-in-out')
 }
 // Local optimistic writes. Coalesce rapid toggles by collection. Only
 // the newest snapshot commits or rolls back. Flush before a page leaves.
 function commit(key,write){
  const prev=pending.get(key);
  if(prev)clearTimeout(prev.id);
  const job={run(){if(pending.get(key)!==job)return;pending.delete(key);write()}};
  pending.set(key,job);job.id=setTimeout(job.run,85)
 }
 function flush(){for(const job of pending.values()){clearTimeout(job.id);job.run()}}
 window.addEventListener('pagehide',flush);
 function banner(section,html){
  const before=section.querySelector('.hero');
  const temp=document.createElement('template');temp.innerHTML=html;
  const next=temp.content.querySelector('.hero');
  if(!before||off()){section.innerHTML=html;return}
  const selected=temp.content.querySelector('[aria-pressed=true]').dataset.do;
  const focused=before.contains(document.activeElement);
  section.querySelectorAll('.dots button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.do===selected)));
  before.querySelector('.lastSlide')?.remove();
  const stale=before.querySelector('.heroTap');
  const incoming=next.querySelector('img');
  incoming.loading='eager';
  stale.classList.add('lastSlide');stale.inert=true;
  stale.style.removeProperty('translate');
  before.className=next.className;
  before.prepend(next.querySelector('.heroTap'));
  if(focused)before.querySelector('.heroTap').focus({preventScroll:true});
  const fade=()=>{
   if(!stale.isConnected)return;
   const anim=play(stale,[{opacity:1},{opacity:0}],ms.banner,0,dissolve);
   if(anim)anim.finished.then(()=>stale.remove(),()=>stale.remove());
   else stale.remove()
  };
  if(incoming.complete)fade();
  else{const timer=setTimeout(fade,230);const ready=()=>{clearTimeout(timer);if(!effects.has(stale))fade()};
   incoming.onload=incoming.onerror=ready}
 }
 function rubber(dx,cap){return Math.sign(dx)*cap*(1-Math.exp(-Math.abs(dx)/cap))}
 function drag(main,swipe){
  let drag=null,suppress=null;
  main.addEventListener('pointerdown',e=>{
   const target=e.target.closest('.heroTap');
   if(!target||!e.isPrimary||e.button!==0)return;
   suppress=null;drag={target,x:e.clientX,y:e.clientY,id:e.pointerId}
  });
  main.addEventListener('pointermove',e=>{
   const d=drag;
   if(!d||e.pointerId!==d.id)return;
   const dx=e.clientX-d.x,dy=e.clientY-d.y;
   if(!d.active&&Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>6){drag=null;return}
   if(!d.active&&Math.abs(dx)<7)return;
   if(!d.active){d.active=true;d.target.setPointerCapture(e.pointerId);stop(d.target)}
   if(!off())d.target.style.translate=rubber(dx,32)+'px'
  },{passive:true});
  function end(e){
   const d=drag;
   if(!d||e.pointerId!==d.id)return;
   drag=null;if(!d.active)return;
   suppress={el:d.target,until:performance.now()+320};
   const offset=d.target.style.translate||'0px';
   d.target.style.removeProperty('translate');
   const dx=e.clientX-d.x;
   if(e.type==='pointerup'&&Math.abs(dx)>40&&Math.abs(dx)>1.5*Math.abs(e.clientY-d.y))swipe(dx>0?1:-1);
   else play(d.target,[{translate:offset},{translate:'0px'}],ms.settle)
  }
  main.addEventListener('pointerup',end);main.addEventListener('pointercancel',end);
  main.addEventListener('click',e=>{
   if(e.detail&&suppress&&performance.now()<suppress.until&&e.target.closest('.hero')){e.stopPropagation();suppress=null}
  },true)
 }
 // Corridor between the pointer's exit point and the near edge of the
 // city panel. It never blocks clicks on content underneath.
 function corridor(start,rect,x,y){
  const edge=start.y<rect.top?rect.top:rect.bottom;
  const t=(y-start.y)/(edge-start.y||1);
  return t>=-.12&&t<=1.1&&x>=start.x+(rect.left-start.x)*t-7&&x<=start.x+(rect.right-start.x)*t+7
 }
 function dropdown(header,contents){
  const fine=matchMedia('(hover:hover) and (pointer:fine)');
  let anchor,pop,openTimer,closeTimer,bridge,last=-Infinity,pinned=false;
  function hide(restore=false){
   clearTimeout(openTimer);clearTimeout(closeTimer);bridge=null;
   if(!pop)return;
   last=performance.now();stop(pop);pop.remove();pop=null;
   anchor.setAttribute('aria-expanded','false');anchor.removeAttribute('aria-controls');
   if(restore&&anchor.isConnected)anchor.focus({preventScroll:true});
   pinned=false
  }
  function show(btn,click){
   clearTimeout(openTimer);clearTimeout(closeTimer);
   if(!btn.isConnected||!btn.offsetWidth)return;
   if(pop&&anchor!==btn)hide();
   if(!pop){
    anchor=btn;pop=document.createElement('div');pop.id='cities';
    pop.className='menu cityDrop';pop.role='group';pop.setAttribute('aria-label','انتخاب شهر');
    pop.innerHTML=contents();anchor.setAttribute('aria-expanded','true');anchor.setAttribute('aria-controls',pop.id);
    anchor.after(pop);
    const r=btn.getBoundingClientRect();
    const left=Math.max(12,Math.min(r.left,innerWidth-pop.offsetWidth-12));
    const below=innerHeight-r.bottom>Math.min(250,pop.offsetHeight+14)||r.top<r.height+240;
    Object.assign(pop.style,{left:left+'px',[below?'top':'bottom']:(below?r.bottom+8:innerHeight-r.top+8)+'px',
     transformOrigin:`${r.left+r.width/2-left}px ${below?'top':'bottom'}`});
    play(pop,[{opacity:.35,transform:'scale(.945)'},{opacity:1,transform:'none'}],ms.menu);
    pop.addEventListener('pointerenter',()=>{bridge=null;clearTimeout(closeTimer)});
    pop.addEventListener('pointerleave',()=>{if(!pinned)closeTimer=setTimeout(hide,150)})
   }
   if(click){pinned=true;(pop.querySelector('[aria-current=true]')||pop.querySelector('button'))?.focus()}
  }
  header.addEventListener('pointerover',e=>{
   const btn=e.target.closest('.deskCity');
   if(!btn||!fine.matches||e.pointerType!=='mouse'||btn.contains(e.relatedTarget))return;
   clearTimeout(closeTimer);clearTimeout(openTimer);bridge=null;
   openTimer=setTimeout(()=>show(btn,false),performance.now()-last<350?40:270)
  });
  header.addEventListener('pointerout',e=>{
   const btn=e.target.closest('.deskCity');
   if(!btn||btn.contains(e.relatedTarget))return;
   clearTimeout(openTimer);
   if(!pop||pinned)return;
   bridge={x:e.clientX,y:e.clientY};
   closeTimer=setTimeout(hide,410)
  });
  document.addEventListener('pointermove',e=>{
   if(!pop||pinned||!bridge||pop.contains(e.target)||anchor.contains(e.target))return;
   if(!corridor(bridge,pop.getBoundingClientRect(),e.clientX,e.clientY)){bridge=null;clearTimeout(closeTimer);closeTimer=setTimeout(hide,85)}
  },{passive:true});
  document.addEventListener('pointerdown',e=>{if(!pop||(!pop.contains(e.target)&&!anchor.contains(e.target)))hide()},true);
  document.addEventListener('focusin',e=>{if(pop&&!pop.contains(e.target)&&!anchor.contains(e.target))hide()});
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&pop){e.stopImmediatePropagation();e.preventDefault();hide(true);return}
   const btn=e.target.closest('.deskCity');
   if(btn&&e.key==='ArrowDown'){e.preventDefault();show(btn,true);return}
   if(!pop||!pop.contains(e.target)||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
   e.preventDefault();const all=[...pop.querySelectorAll('button')];
   const diff=e.key==='ArrowDown'?1:-1;
   all[e.key==='Home'?0:e.key==='End'?all.length-1:(all.indexOf(e.target)+diff+all.length)%all.length].focus()
  },true);
  window.addEventListener('resize',()=>hide());window.addEventListener('scroll',()=>{if(!pinned)hide()},{passive:true});
  return {hide,toggle:btn=>pop&&pinned?hide(true):show(btn,true)}
 }
 return {ms,play,enter,boxes,list,observe,mark,fadeMark,crossfade,cancelFade,pulse,commit,flush,banner,rubber,drag,dropdown,off,corridor}
})();
