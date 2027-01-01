// Shows the scroll film. Sheets are ordinary <img> elements, so the browser decodes them away from
// the main thread and scrolling never waits for a picture. This also works from a local folder.
// When a sheet is still travelling, the nearest finished frame stands in, then dissolves.
(() => {
  const settings=data.playback, stage=document.querySelector(".film");
  if(!data.filmBase) return;
  const {columns,rows,frameCount}=settings, perSheet=columns*rows;
  const sheetCount=Math.ceil(frameCount/perSheet), lastFrame=frameCount-1;
  const base=data.filmBase.replace(/\/$/,"");
  const portrait=matchMedia("(max-aspect-ratio: 4/5)");
  // Files are fetched well ahead; only the sheets beside the playhead are decoded and mounted.
  const AHEAD=navigator.connection?.saveData?8:28, BEHIND=3, DOWNLOADS=6, DISSOLVE_MS=260;
  const DECODES=(navigator.hardwareConcurrency||4)>=4?3:2;
  // The slight enlargement keeps the film's dark rounded corners off screen.
  const OVERSCAN=1.03;
  // A portrait tablet is much wider than the tall film. Covering it would blow each picture up about
  // three times and cut off a quarter of its height, so the picture fills nine tenths of the width,
  // keeping nearly all of its height, and its sides fade softly into the night-blue page. Phones stay edge to edge. (Painting a blurred copy
  // into the sides was tried: reading every new sheet's pixels cost frames, so the sides stay plain.)
  const FIT_FROM=1.12, FILL_WIDTH=.9;
  // Phones and tablets keep fewer finished sheets, so a long visit never runs them out of memory.
  // The files stay in the browser's cache, so a dropped sheet comes back quickly.
  const lowMemory=(navigator.deviceMemory||8)<=4 || matchMedia("(pointer: coarse)").matches;
  const KEEP=lowMemory?40:Infinity;
  const files=new Map(), mounted=new Map(), decoding=new Set(), failedUntil=new Map();
  let generation=0, layout="", retryTimer=0, near=[];
  let here=-1, direction=1, speed=0, lead=0, decodeMs=150, position=null, painted=null, dissolveStart=null, stale=true;

  // Even frames sit below, odd frames above. On top, another shot fades in or out.
  const layers=["even","odd","old"].map(()=>{
    const node=add(stage,"div","");
    return {node,image:null,frame:-1,opacity:""};
  });
  const [even,odd,old]=layers;
  let fitted=false;
  // Where the film itself jumps to another shot: the last frame before the jump, how many frames
  // on each side dissolve into one another, and optionally how much more scroll distance to give it.
  const cuts=Array.isArray(data.filmCuts)?data.filmCuts:[];
  const cutAt=frame=>cuts.find(([last,reach])=>frame>last-reach && frame<last+1+reach);
  const sheetOf=frame=>Math.floor(frame/perSheet);
  const exists=n=>n>=0 && n<sheetCount;

  function download(index) {
    const image=new Image(), file={image,loaded:false};
    files.set(index,file);
    image.decoding="async";image.fetchPriority=index===here?"high":"auto";
    image.onload=()=>{file.loaded=true;plan();};
    image.onerror=()=>{
      if(files.get(index)!==file)return;
      if(!stage.classList.contains("ready"))showBackdrop();
      files.delete(index);failedUntil.set(index,performance.now()+4000);
      clearTimeout(retryTimer);retryTimer=setTimeout(plan,4050);plan();
    };
    image.src=base+"/"+layout+"/"+String(index).padStart(3,"0")+".webp?v=cors2";
  }
  function forget(index) {
    const {image}=files.get(index);
    files.delete(index);
    image.onload=image.onerror=null;image.removeAttribute("src");
  }
  async function mount(index) {
    const version=generation, {image}=files.get(index);
    decoding.add(index);
    const started=performance.now();
    try{await image.decode();}catch{/* The load event already confirmed an image. */}
    if(version!==generation)return;
    decoding.delete(index);
    decodeMs+=(Math.min(600,performance.now()-started)-decodeMs)*.3;
    // During a fast scroll a sheet can land late and still be the closest picture there is.
    const closest=Math.min(...[...mounted.keys()].map(n=>Math.abs(n-here)));
    if(files.has(index) && (near.includes(index) || Math.abs(index-here)<closest)) {
      const images=layers.map(layer=>{
        const copy=image.cloneNode();
        copy.alt="";layer.node.append(copy);
        return copy;
      });
      const sheet={images,ratio:(image.naturalWidth/columns)/(image.naturalHeight/rows)};
      size(sheet);mounted.set(index,sheet);wakeInvitation();
    }
    plan();
  }
  function unmount(index) {
    const {images}=mounted.get(index);
    layers.forEach((layer,i)=>{
      if(layer.image===images[i]){layer.image=null;layer.frame=-1;}
      images[i].remove();
    });
    mounted.delete(index);
  }
  function size(sheet) {
    const w=stage.clientWidth, h=stage.clientHeight;
    fitted=w/h>sheet.ratio*FIT_FROM && sheet.ratio<1;
    if(fitted){sheet.width=Math.max(h*OVERSCAN*sheet.ratio,w*FILL_WIDTH);sheet.height=sheet.width/sheet.ratio;}
    else{sheet.width=Math.max(w,h*sheet.ratio)*OVERSCAN;sheet.height=sheet.width/sheet.ratio;}
    stage.classList.toggle("fitted",fitted);
    stage.style.setProperty("--band",Math.max(0,Math.round((w-sheet.width)/2))+"px");
    sheet.left=(w-sheet.width)/2;sheet.top=(h-sheet.height)/2;
    for(const image of sheet.images){image.style.width=sheet.width*columns+"px";image.style.height=sheet.height*rows+"px";}
  }
  function plan() {
    if(here<0)return;
    const step=direction;
    // Decoding takes a moment, so at speed it aims for where the playhead will be by then.
    near=(lead?[lead,lead+1,lead+2,0,1].map(n=>here+n*step):[here,here+step,here-step,here+2*step]).filter(exists);
    // Whatever is on screen stays mounted until something closer has been decoded.
    const inUse=new Set(layers.filter(layer=>layer.image && layer.opacity!=="0").map(layer=>sheetOf(layer.frame)));
    const closest=[...mounted.keys()].sort((a,b)=>Math.abs(a-here)-Math.abs(b-here))[0];
    for(const n of [...mounted.keys()])if(!near.includes(n) && !inUse.has(n) && n!==closest)unmount(n);
    for(const n of near) {
      if(decoding.size>=DECODES)break;
      if(files.get(n)?.loaded && !mounted.has(n) && !decoding.has(n))mount(n);
    }
    // The opening of every chapter gives the chapter links something to land on.
    const openings=stops.slice(0,-1).map(stop=>sheetOf(Math.round(stop*lastFrame)));
    const queue=[...near,...openings];
    // Every fourth sheet first: on a slow connection the film gets coarser, never stuck.
    for(let i=1;i<=AHEAD;i++)if((here+i*step)%4===0)queue.push(here+i*step);
    for(let i=1;i<=AHEAD;i++)queue.push(here+i*step);
    for(let i=1;i<=BEHIND;i++)queue.push(here-i*step);
    // Finished files are kept: they are small, scrolling back is instant, and throwing many away
    // makes the browser stop for a long clean-up mid-scroll. Unfinished distant ones are dropped.
    for(const [n,file] of [...files])if(!file.loaded && Math.abs(n-here)>AHEAD+4 && !openings.includes(n))forget(n);
    // On phones and tablets, one far-away finished sheet at a time is let go, never a big batch.
    if(files.size>KEEP) {
      let far=-1;
      for(const n of files.keys())if(!mounted.has(n) && !decoding.has(n) && !near.includes(n) && !openings.includes(n) && (far<0 || Math.abs(n-here)>Math.abs(far-here)))far=n;
      if(far>=0 && Math.abs(far-here)>AHEAD)forget(far);
    }
    let active=0;
    for(const file of files.values())if(!file.loaded)active++;
    // The sheet on screen should not have to share the connection with many others.
    const limit=files.get(here)?.loaded?DOWNLOADS:3, now=performance.now();
    for(const n of new Set(queue)) {
      if(active>=limit && !(n===here && active<=DOWNLOADS))break;
      if(exists(n) && !files.has(n) && !(failedUntil.get(n)>now)){download(n);active++;}
    }
  }
  function nearestFrame(frame) {
    let best=null;
    for(const n of mounted.keys()) {
      const first=n*perSheet, candidate=Math.min(first+perSheet-1,lastFrame,Math.max(first,frame));
      if(best===null || Math.abs(candidate-frame)<Math.abs(best-frame))best=candidate;
    }
    return best;
  }
  function show(layer,frame) {
    if(layer.frame===frame)return;
    const sheet=mounted.get(sheetOf(frame)), image=sheet.images[layers.indexOf(layer)], slot=frame%perSheet;
    image.style.transform="translate("+(sheet.left-(slot%columns)*sheet.width)+"px,"+(sheet.top-Math.floor(slot/columns)*sheet.height)+"px)";
    if(layer.image!==image) {
      image.style.visibility="visible";
      if(layer.image)layer.image.style.visibility="hidden";
      layer.image=image;
    }
    layer.frame=frame;
  }
  function fade(layer,opacity) {
    const value=String(opacity);
    if(layer.opacity!==value){layer.opacity=value;layer.node.style.opacity=value;}
  }
  function blend(frame) {
    const first=Math.floor(frame), part=frame-first, isOdd=first%2===1;
    show(isOdd?odd:even,first);
    if(part)show(isOdd?even:odd,first+1);
    fade(odd,isOdd?1-part:part);
  }
  function setLayout() {
    const variant=portrait.matches?"mobile":"desktop";
    if(variant===layout)return;
    layout=variant;generation++;
    for(const n of [...mounted.keys()])unmount(n);
    for(const n of [...files.keys()])forget(n);
    decoding.clear();failedUntil.clear();
    here=-1;painted=null;dissolveStart=null;fade(old,0);stage.classList.remove("ready");
  }
  window.weddingFilm={
    resize(){setLayout();stale=true;},
    // Returns true while the picture still has somewhere to go.
    draw(goal,time,dt,snap,settled) {
      // Rests on a whole frame and glides between frames while moving.
      let rest=Math.round(goal);
      // A pause never lands halfway through a dissolve.
      const pausedIn=(settled || snap) && cutAt(rest);
      if(pausedIn)rest=rest<=pausedIn[0]?pausedIn[0]-pausedIn[1]:pausedIn[0]+1+pausedIn[1];
      if(position===null || snap)position=rest;
      const before=position;
      position+=(rest-position)*-Math.expm1(-dt/(pausedIn?160:55));
      if(Math.abs(rest-position)<.02)position=rest;
      if(position!==before)direction=position>before?1:-1;
      const low=Math.floor(position), mix=position-low;
      speed+=(Math.abs(position-before)/dt-speed)*-Math.expm1(-dt/80);
      const ahead=position===rest?0:Math.min(6,Math.floor(speed*decodeMs/perSheet));
      if(sheetOf(low)!==here || ahead!==lead){here=sheetOf(low);lead=ahead;plan();}
      if(stale) {
        for(const sheet of mounted.values())size(sheet);
        for(const layer of layers)layer.frame=-1;
        painted=null;stale=false;
      }
      const exact=mounted.has(sheetOf(low)) && (mix===0 || mounted.has(sheetOf(low+1)));
      const shown=exact?position:nearestFrame(Math.round(position));
      if(shown===null)return position!==rest;
      if(shown!==painted) {
        if(painted!==null && !snap && dissolveStart===null && Math.abs(shown-painted)>perSheet) {
          const last=nearestFrame(Math.round(painted));
          if(Math.abs(last-painted)<1){show(old,last);fade(old,1);dissolveStart=time;}
        }
        const cut=dissolveStart===null && cutAt(shown);
        // Both shots keep moving, at half speed, while one gives way to the other.
        const into=cut && (shown-cut[0]+cut[1])/(2*cut[1]+1);
        const outgoing=cut && cut[0]-cut[1]*(1-into), incoming=cut && cut[0]+1+cut[1]*into;
        const [main,other]=into<.5?[outgoing,Math.round(incoming)]:[incoming,Math.round(outgoing)];
        if(cut && [Math.floor(main),Math.ceil(main),other].every(frame=>mounted.has(sheetOf(frame)))) {
          blend(main);
          show(old,other);fade(old,into<.5?ease(into):1-ease(into));
        } else {
          blend(shown);
          if(dissolveStart===null)fade(old,0);
        }
        painted=shown;
        stage.classList.add("ready");
      }
      if(dissolveStart!==null) {
        const t=clamp((time-dissolveStart)/DISSOLVE_MS);
        fade(old,1-ease(t));
        if(t===1){dissolveStart=null;plan();}
      }
      return position!==rest || dissolveStart!==null;
    }
  };
  setLayout();
  wakeInvitation();
  setTimeout(()=>{if(!stage.classList.contains("ready"))showBackdrop();},5000);
})();
