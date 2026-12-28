// Only the frame compositor publishes a visible moment. Native scrolling supplies destinations.
(() => {
  const settings=data.playback, canvas=document.querySelector("canvas");
  const ctx=data.filmBase && canvas.getContext("2d");
  if(!ctx) return;
  const columns=settings.columns, rows=settings.rows, perSheet=columns*rows;
  const sheetCount=Math.ceil(settings.frameCount/perSheet);
  const portrait=matchMedia("(max-aspect-ratio: 4/5)");
  const cache=new Map(), pending=new Set(), failedUntil=new Map();
  let generation=0, layout="", target=readMoment(), shown=target, direction=1;
  let task=0, previousTime=0, fallbackTimer=0, retryTimer=0, stalledAt=null;
  let lastFrame=-1, oldW=0, oldH=0, priority=[];
  const sheetOf=frame=>Math.floor(frame/perSheet);
  const visibleFrame=m=>frameAt(reducedMotion.matches?Math.min(panels.length-1,Math.floor(m+.14)):m);
  const sheetFor=m=>sheetOf(visibleFrame(m));
  function wake() {
    if(!task && !document.hidden) task=requestAnimationFrame(render);
  }
  function trimCache(){
    for(const sheet of cache.keys()) if(!priority.includes(sheet))cache.delete(sheet);
  }
  function fetchSheet(index) {
    const version=generation, image=new Image();
    pending.add(index);image.decoding="async";
    image.onload=async()=>{
      try{await image.decode();}catch{/* The load event already confirmed an image. */}
      if(version!==generation)return;
      pending.delete(index);
      if(priority.includes(index))cache.set(index,image);
      wake();
    };
    image.onerror=()=>{
      if(version!==generation)return;
      pending.delete(index);failedUntil.set(index,performance.now()+4000);
      clearTimeout(retryTimer);retryTimer=setTimeout(wake,4050);wake();
    };
    image.src=data.filmBase.replace(/\/$/,"")+"/"+layout+"/"+String(index).padStart(3,"0")+".webp?v=cors2";
  }
  function prepare(next) {
    const here=sheetFor(shown), nextSheet=sheetFor(next), goal=sheetFor(target);
    const wishes=[nextSheet,here,goal,nextSheet+direction,nextSheet-direction,nextSheet+2*direction];
    priority=[...new Set(wishes)].filter(n=>n>=0 && n<sheetCount);
    // Keep recent sheets when capacity allows, including both sides of a direction change.
    for(const n of [...cache.keys()].reverse())if(priority.length<6 && !priority.includes(n))priority.push(n);
    trimCache();
    for(const n of priority) {
      if(pending.size>=3)break;
      if(!cache.has(n) && !pending.has(n) && !(failedUntil.get(n)>performance.now()))fetchSheet(n);
    }
  }
  function paint(frame) {
    const img=cache.get(sheetOf(frame));
    if(!img)return false;
    const w=innerWidth,h=innerHeight;
    if(frame!==lastFrame || w!==oldW || h!==oldH) {
      const dpr=Math.min(devicePixelRatio||1,2);
      const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
      if(canvas.width!==cw || canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
      const sw=img.naturalWidth/columns,sh=img.naturalHeight/rows,slot=frame%perSheet;
      const scale=Math.max(cw/sw,ch/sh),dw=sw*scale,dh=sh*scale;
      ctx.drawImage(img,(slot%columns)*sw,Math.floor(slot/columns)*sh,sw,sh,(cw-dw)/2,(ch-dh)/2,dw,dh);
      lastFrame=frame;oldW=w;oldH=h;
    }
    canvas.style.visibility="visible";
    return true;
  }
  function render(time) {
    task=0;
    const dt=previousTime?Math.max(1,Math.min(40,time-previousTime)):16;
    previousTime=time;
    const distance=target-shown;
    const settled=Math.abs(distance)<.0002;
    let next=reducedMotion.matches || settled ? target : shown+distance*(-Math.expm1(-dt/settings.smoothingMs));
    prepare(next);
    let ready=paint(visibleFrame(next));
    // Advance to the edge of the decoded range when the following sheet is still travelling.
    if(!ready && cache.has(sheetFor(shown)) && sheetFor(next)!==sheetFor(shown)) {
      let lo=shown,hi=next;
      for(let i=0;i<12;i++){
        const mid=(lo+hi)/2;
        if(sheetFor(mid)===sheetFor(shown))lo=mid;else hi=mid;
      }
      if(Math.abs(lo-shown)>.0001 && !reducedMotion.matches){next=lo;ready=paint(visibleFrame(next));}
    }
    if(ready){
      stalledAt=null;clearTimeout(fallbackTimer);
    }else{
      if(stalledAt===null){stalledAt=time;clearTimeout(fallbackTimer);fallbackTimer=setTimeout(wake,950);}
      if(time-stalledAt<900)return;
      // A network outage leaves the invitation usable over its bundled poster.
      canvas.style.visibility="hidden";
    }
    shown=next;showMoment(shown);
    if(shown!==target)wake();
  }
  window.updateWeddingFilm=moment=>{
    const variant=portrait.matches?"mobile":"desktop";
    if(layout!==variant){
      layout=variant;generation++;pending.clear();cache.clear();failedUntil.clear();
      lastFrame=-1;canvas.style.visibility="hidden";stalledAt=null;
    }
    if(moment!==target)direction=moment>target?1:-1;
    target=moment;wake();
  };
  reducedMotion.addEventListener("change",wake);
  portrait.addEventListener("change",()=>window.updateWeddingFilm(readMoment()));
  document.addEventListener("visibilitychange",wake);
  window.updateWeddingFilm(target);
})();
