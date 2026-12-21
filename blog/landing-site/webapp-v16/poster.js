/* Shared by the app and the local poster proof. The original is always the source. */
window.Poster = (()=>{
 const ratio=3/4, modes=['expand','fit','stretch'];
 document.documentElement.style.setProperty('--poster-ratio',ratio);
 const mode=(new URLSearchParams(location.search)).get('poster');
 const selected=modes.includes(mode)?mode:'expand';
 function surface(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c
 }
 function validBounds(v,w,h){
  return Array.isArray(v)&&v.length===4&&v.every(Number.isFinite)&&v[0]>=0&&v[1]>=0&&v[2]>0&&v[3]>0&&v[0]+v[2]<=w&&v[1]+v[3]<=h
 }
 // Exact metadata wins. For unknown files, trim only paired dark bars with hard boundaries.
 function autoBounds(img){
  const w=img.naturalWidth,h=img.naturalHeight;
  if(w/h>=.74||w<80||h<100)return [0,0,w,h];
  const rows=Math.min(h,700),c=surface(50,rows).getContext('2d',{willReadFrequently:true});
  c.drawImage(img,0,0,50,rows);
  const buf=c.getImageData(0,0,50,rows).data;
  function blackBand(end){
   let k=0;
   while(k<rows*.21){
    let offset=(end?rows-1-k:k)*200, bright=0,peak=0;
    for(let x=offset;x<offset+200;x+=4){
     let l=Math.max(buf[x],buf[x+1],buf[x+2]);peak=Math.max(peak,l);bright+=l
    }
    if(peak>18||bright>360)return bright>1750?k:0;
    k++
   }
   return 0
  }
  const upper=blackBand(false),lower=blackBand(true);
  if(upper<rows*.025||lower<rows*.025||Math.abs(upper-lower)>rows*.014)return [0,0,w,h];
  const a=Math.round(h*upper/rows),b=Math.round(h*lower/rows);
  return w/(h-a-b)<.82?[0,a,w,h-a-b]:[0,0,w,h]
 }
 // Extrapolate only the exterior bands. Widen the color sample away from
 // the edge to avoid mirrored text, repeated faces and vertical streaks.
 function extend(ctx,rect,up){
  const [x,y,w,h]=rect, W=ctx.canvas.width,H=ctx.canvas.height;
  const length=up?w:h, depth=up?H:W, off=up?y:x;
  const edge=up?h:w;
  if(!off&&edge===depth)return;
  const slice=Math.max(1,Math.min(3,Math.round(edge*.009)));
  let seed=9823;
  for(let side=0;side<2;side++){
   const margin=side?depth-edge-off:off;
   if(!margin)continue;
   const k=side?edge-slice:0;
   const raw=ctx.getImageData(up?x:x+k,up?y+k:y,up?w:slice,up?slice:h).data;
   const sum=new Float32Array((length+1)*3);
   for(let i=0;i<length;i++)for(let ch=0;ch<3;ch++){
    let acc=0;
    for(let s=0;s<slice;s++)acc+=raw[4*(up?s*length+i:i*slice+s)+ch];
    sum[3*(i+1)+ch]=sum[3*i+ch]+acc/slice
   }
   // Interpolate multiple smoothing radii so hard boundaries do not fan out.
   const layers=[];
   for(let rad=1;rad<length*2;rad*=2){
    const lane=new Float32Array(3*length);
    for(let pass=0;pass<3;pass++){
     for(let u=0;u<length;u++){
      let a=Math.max(0,u-rad),b=Math.min(length,u+rad+1);
      for(let c=0;c<3;c++)lane[3*u+c]=(sum[3*b+c]-sum[3*a+c])/(b-a);
     }
     for(let u=0;u<lane.length;u++)sum[u+3]=sum[u]+lane[u]
    }
    layers.push(lane)
   }
   const band=ctx.createImageData(up?length:margin,up?margin:length);
   for(let d=0;d<margin;d++){
    const level=Math.min(layers.length-1,Math.log2(1+d*.85)),idx=Math.floor(level);
    const a=layers[idx],b=layers[Math.min(idx+1,layers.length-1)],fraction=level-idx,z=side?d:margin-1-d;
    for(let i=0;i<length;i++){
     const v=4*(up?z*length+i:i*margin+z);
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const grain=(seed/4294967296-.5)*3;
     for(let j=0;j<3;j++)band.data[v+j]=a[3*i+j]*(1-fraction)+b[3*i+j]*fraction+grain;
     band.data[v+3]=255
    }
   }
   const outer=side?off+edge:0;
   ctx.putImageData(band,up?x:outer,up?outer:y)
  }
 }
 // A low-contrast corner can host a date. Keep busy pixels clear when unsure.
 function busyCorner(img,box,start,end){
  const c=surface(40,24).getContext('2d',{willReadFrequently:true}),[x,y,w,h]=box;
  c.drawImage(img,x+w*.62,y,w*.38,Math.max(1,h*Math.min(1,(end-start)/(1-start*2))),0,0,40,24);
  const p=c.getImageData(0,0,40,24).data;
  let edges=0,lo=255,hi=0;
  for(let i=4;i<p.length;i+=4){
   const l=.25*p[i]+.6*p[i+1]+.15*p[i+2];
   lo=Math.min(l,lo);hi=Math.max(l,hi);
   if(Math.abs(p[i+1]-p[i-3])>20)edges++
  }
  return edges>8||hi-lo>68
 }
 function draw(img,canvas,variant='expand',bounds=null,safe=0){
  const ctx=canvas.getContext('2d'),cw=canvas.width,ch=canvas.height;
  const w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h)throw Error('Image not loaded');
  const whole=[0,0,w,h];
  let box=whole;
  if(variant==='expand')box=validBounds(bounds,w,h)?bounds:bounds===false?whole:autoBounds(img);
  const [x,y,sw,sh]=box;
  let k=Math.min(cw/sw,ch/sh);
  let top=(ch-k*sh)/2;
  const guard=Math.ceil(ch*safe);
  const protect=guard>top&&(variant!=='expand'||busyCorner(img,box,top/ch,safe));
  if(protect){k=Math.min(cw/sw,(ch-guard)/sh);top=guard}
  let dw=Math.max(1,Math.round(sw*k)),dh=Math.max(1,Math.round(sh*k));
  if(variant==='fit'&&guard){k=Math.min(cw/sw,(ch-guard)/sh);dw=Math.max(1,Math.round(sw*k));dh=Math.max(1,Math.round(sh*k));top=guard+(ch-guard-dh)/2}
  if(variant==='stretch'){dw=cw;dh=ch-guard;top=guard}
  const dx=Math.floor((cw-dw)/2),dy=Math.round(top);
  ctx.imageSmoothingQuality='high';
  ctx.fillStyle='#f1f2f4';ctx.fillRect(0,0,cw,ch);
  if(variant==='expand'&&(dw<cw||dh<ch)){
   const bg=surface(192,256),b=bg.getContext('2d',{willReadFrequently:true});
   const l=Math.round(dx*192/cw),t=Math.round(dy*256/ch),ww=Math.max(1,192-2*l),hh=Math.min(256-t,Math.max(1,Math.round(dh*256/ch)));
   b.drawImage(img,x,y,sw,sh,l,t,ww,hh);
   extend(b,[l,t,ww,hh],true);
   extend(b,[l,0,ww,256],false);
   ctx.drawImage(bg,0,0,cw,ch)
  }
  ctx.drawImage(img,x,y,sw,sh,dx,dy,dw,dh);
  return {box,adjusted:sw!==w||sh!==h,extra:1-dw*dh/(cw*ch),variant,w,h,protect}
 }
 // The admin's photo editor saves a focal point (percent) and zoom per event.
 // Map pins cannot clip, so they use the focal point without the zoom.
 function cropCss(e,zoom=true){
  const f=e.framing;
  if(!f)return '';
  const at=f.x+'% '+f.y+'%';
  return 'object-fit:cover;object-position:'+at+(zoom&&f.zoom>1?';transform:scale('+f.zoom+');transform-origin:'+at:'')
 }
 const crop=(e,zoom)=>e.framing?' style="'+cropCss(e,zoom)+'"':'';
 function frame(e,variant=selected,badge=""){
  const src=(badge?e.cardSrc:e.thumbSrc)||e.src;
  // A prepared cover or a saved crop fills the frame. Other posters extend their edges.
  const label=e.cardSrc||e.framing?'cover':modes.includes(variant)?variant:'expand';
  const isRemote=/^https?:/i.test(src||'');
  const rect=label==='cover'||(src!==e.src&&!e.thumbIsOriginal)?' data-box="false"':e.posterBounds?' data-box="'+esc(JSON.stringify(e.posterBounds))+'"':'';
  return '<span class="printFrame uniform" data-mode="'+label+'"'+rect+'>'+
    (src?'<img decoding="async" loading="lazy" alt="" '+(isRemote?'crossorigin="anonymous" ':'')+'src="'+esc(src)+'"'+crop(e)+'>':'')+
    badge+'<span class="missingPoster">'+ico('calendar',23)+'</span></span>'
 }
 function ready(img){
  const tile=img.parentElement;
  if(!tile?.classList.contains('uniform')||!img.isConnected)return;
  if(tile.dataset.mode==='cover'){tile.dataset.rendered='cover';return}
  if(tile.dataset.box==='false'){tile.dataset.rendered='fit';return}
  if(tile.dataset.mode!=='expand'||img.dataset.plain){tile.dataset.rendered=tile.dataset.mode==='stretch'?'stretch':'fit';return}
  try{
   const bounds=tile.dataset.box?JSON.parse(tile.dataset.box):null;
   const w=tile.clientWidth<=110?240:540;
   const preview=surface(w,w/ratio);
   const badge=tile.querySelector('.cornerDate');
   const safe=badge ? 0.207 : 0;
   const info=draw(img,preview,'expand',bounds,safe);
   tile.dataset.protected=String(info.protect);
   preview.setAttribute('aria-hidden','true');
   tile.querySelector('canvas')?.remove();tile.append(preview);
   tile.dataset.rendered='expand'
  }catch{tile.dataset.rendered='fit'}
 }
 document.addEventListener('load',ev=>{if(ev.target.matches?.('.uniform > img'))ready(ev.target)},true);
 document.addEventListener('error',ev=>{
  const img=ev.target;
  if(!img.matches?.('.uniform > img'))return;
  if(img.hasAttribute('crossorigin')&&!img.dataset.plain){
   const src=img.src;img.dataset.plain='1';img.removeAttribute('crossorigin');img.src=src;return
  }
  img.hidden=true;img.parentElement.dataset.rendered='missing'
 },true);
 return {ratio,draw,frame,crop,cropCss,selected}
})();
