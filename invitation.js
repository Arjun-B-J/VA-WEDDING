const data = window.wedding;
const byId = id => document.getElementById(id);
const put = (id, value) => { byId(id).textContent = value; };
function add(parent, tag, value, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = value;
  parent.append(node);
  return node;
}
// The editor shares a draft with this preview through the URL fragment.
if (location.hash.startsWith("#preview=")) {
  try { Object.assign(data, JSON.parse(decodeURIComponent(location.hash.slice(9)))); } catch {}
}
document.documentElement.lang = data.language;
byId("fonts").href=data.fontStylesheet;
const root=document.documentElement.style;
for(const [key,font] of Object.entries(data.fonts)) root.setProperty("--font-"+key,JSON.stringify(font));
root.setProperty("--chapter-height",data.playback.chapterHeight+"svh");
root.setProperty("--veil-opacity",data.playback.overlayPercent/100);
for(const [selector,field] of Object.entries({".om":"sacredSymbol","#celebration .eyebrow":"invitationEyebrow","#celebration h2":"invitationHeading","#architecture .eyebrow":"eventsEyebrow","#architecture h2":"eventsHeading","#path .eyebrow":"storyEyebrow","#golden .eyebrow":"closingEyebrow",".blessing":"blessing","#hint":"scrollHint","h1 em":"joiner"})) document.querySelector(selector).textContent=data[field];
const couple = data.names.join(" " + data.joiner + " ");
const weddingDate = new Date(data.date);
const formatDate = options => weddingDate.toLocaleDateString(data.language, {timeZone:data.timeZone, ...options});
document.title = data.title.replace("{couple}",couple);
for (const [key, value] of Object.entries(data.colors)) document.documentElement.style.setProperty("--" + key, value);
// The still backdrop stands in only when there is no film, or the film cannot be reached.
function showBackdrop() { document.querySelector(".scene").style.backgroundImage = "url(" + JSON.stringify(data.backdrop) + ")"; }
if (!data.filmBase) showBackdrop();
put("first", data.names[0]); put("second", data.names[1]);
put("dateline", data.place + " · " + formatDate({month:"long",year:"numeric"}));
put("date", formatDate({day:"numeric",month:"long",year:"numeric"}));
put("married", data.marriedLine); put("invitation", data.invitation);
data.families.forEach((family, i) => {
  const group = add(document.querySelector(".families"), "div", family);
  add(group, "span", data.familyLabel.replace("{name}",data.names[i] || ""), "family-label");
});
for (const event of data.schedule) {
  const item = add(byId("events"), "li", "");
  add(item, "span", event.time, "event-time"); add(item, "strong", event.name); add(item, "p", event.detail);
}
put("note", data.scheduleNote); put("story-heading", data.storyHeading);
data.story.forEach(line => add(byId("story"), "p", line)); put("signed", couple);
put("closing-heading", data.closingHeading); put("closing", data.closingText);
const rsvp = byId("whatsapp");
rsvp.textContent = data.rsvpLabel;
rsvp.href = "https://wa.me/" + data.whatsappNumber.replace(/\D/g, "") + "?text=" + encodeURIComponent(data.whatsappMessage.replace("{couple}", couple));
const units = data.countdownUnits.map(label => {
  const box = add(byId("count"), "div", "");
  const value = add(box,"span","00","value"); add(box,"span",label,"unit"); return value;
});
function tick() {
  const remaining = Math.max(0, Math.floor((weddingDate.getTime()-Date.now()) / 1000));
  const heading=remaining ? data.countdownHeading : data.countdownComplete;
  if(byId("until").textContent!==heading) put("until",heading);
  const parts = [Math.floor(remaining/86400), Math.floor(remaining/3600)%24, Math.floor(remaining/60)%60, remaining%60];
  units.forEach((node,i) => {
    const text=String(parts[i]).padStart(2,"0");
    if(node.textContent!==text) node.textContent=text;
  });
}
tick(); setInterval(tick,1000);
const sections = Array.from(document.querySelectorAll("main section"));
const links = sections.map((section, i) => {
  const link = add(byId("rail"), "a", String(i+1).padStart(2,"0"));
  link.href = "#" + section.id; link.title = data.chapters[i]; link.setAttribute("aria-label",data.chapters[i]);
  return link;
});
let current = -1;
const panels = sections.map(section => section.querySelector(".panel"));
const clamp = value => Math.min(1,Math.max(0,value));
const stops = [...data.chapterFilmPercent.map(p => p/100),1];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const scene=document.querySelector(".scene");
const hint=byId("hint"), progress=byId("progress"), unfold=byId("unfold");
let starts=[], end=1, overflow=panels.map(()=>0);

// One story coordinate per chapter, plus one for the end of the closing scene.
// Interpolation in story coordinates also supports custom chapters that hold the same film frame.
function frameAt(moment) {
  const index=Math.min(sections.length-1,Math.floor(moment)), last=data.playback.frameCount-1;
  const from=stops[index]*last, to=stops[index+1]*last, mix=clamp(moment-index);
  if(!effort || to<=from)return from+(to-from)*mix;
  const wanted=effortAt(from)+(effortAt(to)-effortAt(from))*mix;
  let low=Math.floor(from), high=Math.ceil(to);
  while(high-low>1){const mid=(low+high)>>1;if(effort[mid]<=wanted)low=mid;else high=mid;}
  return Math.min(to,Math.max(from,low+(wanted-effort[low])/(effort[high]-effort[low])));
}
// filmPace holds how much the camera moves, sampled evenly along the film. Fast stretches get
// more scroll distance and still ones less, so the picture travels at an even speed.
const effort=(()=>{
  const pace=data.filmPace, count=data.playback.frameCount;
  if(!Array.isArray(pace) || pace.length<2 || !pace.every(p=>p>0))return null;
  const sums=new Float64Array(count);
  for(let i=1;i<count;i++) {
    const at=(i-.5)/(count-1)*(pace.length-1), k=Math.min(pace.length-2,Math.floor(at));
    // A cut may ask for more scroll distance, so its dissolve is not over too soon.
    const cut=(data.filmCuts||[]).find(([last,reach])=>i>last-reach && i<=last+1+reach);
    sums[i]=sums[i-1]+(pace[k]+(pace[k+1]-pace[k])*(at-k))*(cut?.[2]||1);
  }
  return sums;
})();
function effortAt(frame) {
  const low=Math.min(effort.length-2,Math.floor(frame));
  return effort[low]+(effort[low+1]-effort[low])*(frame-low);
}
const activeAt=moment=>Math.min(sections.length-1,Math.floor(moment+.14));
const ease=t=>t*t*(3-2*t);
const shownStyles=panels.map(()=>({}));
function style(i,name,value) {
  if(shownStyles[i][name]===value)return;
  shownStyles[i][name]=value;panels[i].style[name]=value;
}
function showMoment(moment) {
  const active=activeAt(moment);
  for(const i of panels.keys()) {
    const phase=moment-i;
    // One chapter's words clear before the next chapter's arrive, so they never overlap.
    const enter=i===0?1:ease(clamp((phase+.18)/.18));
    const leave=i===panels.length-1?1:ease(clamp((.86-phase)/.22));
    let opacity=reducedMotion.matches?Number(i===active):Math.min(enter,leave);
    // A long glide passes over the chapters in between without flashing their words.
    if(glideEnds && !glideEnds.includes(i))opacity*=1-hush;
    style(i,"visibility",opacity>.001?"visible":"hidden");
    if(opacity>.001) {
      const drift=reducedMotion.matches?0:(leave-enter)*36;
      // Words taller than the screen travel with the scroll instead of trapping it.
      const pan=overflow[i]*ease(clamp((phase-.08)/.5));
      style(i,"opacity",String(opacity));
      style(i,"transform","translate3d(0,"+(drift-pan).toFixed(2)+"px,0)");
    }
    if(panels[i].inert!==(i!==active))panels[i].inert=i!==active;
  }
  if(active!==current) {
    current=active;
    links.forEach((link,i)=>{if(i===active)link.setAttribute("aria-current","step");else link.removeAttribute("aria-current");});
    const status=byId("current");status.replaceChildren();add(status,"strong",String(active+1).padStart(2,"0"));status.append(" "+data.chapters[active]);
    const last=active===sections.length-1;
    unfold.textContent=last?data.restartLabel:data.nextLabel;
    unfold.href="#"+sections[last?0:active+1].id;
  }
  const hideHint=moment>.035;
  if(hint.hidden!==hideHint)hint.hidden=hideHint;
  progress.style.transform="scaleX("+moment/sections.length+")";
}
function momentAt(position) {
  const y=Math.max(0,Math.min(end,position));
  if(y>=end)return sections.length;
  let i=starts.length-1;
  while(i>0 && starts[i]>y)i--;
  return i+clamp((y-starts[i])/Math.max(1,(starts[i+1]??end)-starts[i]));
}

// A single loop reads the scroll position and moves words and film together.
let shown=null, speed=0, task=0, previousTime=0, glide=null, glideEnds=null, hush=0;
function wakeInvitation(){if(!task)task=requestAnimationFrame(frame);}
function frame(time) {
  task=0;
  const dt=previousTime?Math.max(1,Math.min(50,time-previousTime)):16;
  previousTime=time;
  let y=scrollY;
  if(glide) {
    glide.elapsed+=dt;
    const t=clamp(glide.elapsed/glide.duration);
    y=glide.from+(glide.to-glide.from)*(t*t*t*(t*(t*6-15)+10));
    scrollTo({top:y,behavior:"instant"});
    if(t===1){y=glide.to;glide=null;}
  }
  const target=momentAt(y), snap=reducedMotion.matches || shown===null;
  if(snap){shown=target;speed=0;}
  else {
    // A critically damped spring: no overshoot, and no sudden start on each wheel notch.
    const rate=2000/data.playback.smoothingMs, s=dt/1000, gap=shown-target;
    const push=(speed+rate*gap)*s, decay=Math.exp(-rate*s);
    shown=target+(gap+push)*decay;
    speed=(speed-rate*push)*decay;
    if(Math.abs(shown-target)<.0002 && Math.abs(speed)<.002){shown=target;speed=0;}
  }
  let moving=glide!==null || shown!==target;
  if(glideEnds) {
    const goal=glide?1:0;
    hush+=(goal-hush)*-Math.expm1(-dt/90);
    if(!goal && hush<.01){hush=0;glideEnds=null;}
    moving=moving || glideEnds!==null;
  }
  showMoment(shown);
  if(window.weddingFilm) {
    const filmGoal=frameAt(reducedMotion.matches?activeAt(shown):shown);
    moving=window.weddingFilm.draw(filmGoal,time,dt,snap,target===shown) || moving;
  }
  if(moving)wakeInvitation();else previousTime=0;
}
function measure() {
  starts=sections.map(section=>section.offsetTop);
  // The scene is as tall as the screen with browser bars tucked away, so a sliding bar moves nothing.
  end=Math.max(1,document.documentElement.scrollHeight-Math.max(innerHeight,scene.clientHeight));
  overflow=panels.map(panel=>{
    const box=getComputedStyle(panel);
    const words=panel.firstElementChild.offsetHeight+parseFloat(box.paddingTop)+parseFloat(box.paddingBottom);
    return Math.max(0,Math.ceil(words-panel.clientHeight));
  });
  window.weddingFilm?.resize();
  wakeInvitation();
}
function stopGlide(){glide=null;}
function glideTo(y) {
  const to=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,y));
  if(reducedMotion.matches){scrollTo({top:to,behavior:"instant"});return;}
  const from=scrollY, first=activeAt(momentAt(from)), last=activeAt(momentAt(to));
  const chapters=Math.abs(momentAt(to)-momentAt(from));
  glide={from,to,elapsed:0,duration:Math.min(4200,700+1200*Math.sqrt(chapters))};
  glideEnds=Math.abs(last-first)>1?[first,last]:glideEnds;
  wakeInvitation();
}
document.addEventListener("click",event=>{
  const link=event.target.closest?.('a[href^="#"]');
  if(!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
  const index=sections.findIndex(section=>"#"+section.id===link.hash);
  if(index<0)return;
  event.preventDefault();
  glideTo(starts[index]);
  // An editor preview keeps its draft in the address, so reloading still shows it.
  if(!location.hash.startsWith("#preview="))try{history.replaceState(null,"",link.hash);}catch{}
});
for(const type of ["wheel","touchstart","pointerdown"])addEventListener(type,stopGlide,{passive:true});
addEventListener("keydown",event=>{
  if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key) && event.target!==unfold)stopGlide();
});
// Keyboard focus brings a control into view when its chapter is taller than the screen.
panels.forEach((panel,i)=>panel.addEventListener("focusin",event=>{
  const box=event.target.getBoundingClientRect();
  if(overflow[i] && (box.top<0 || box.bottom>innerHeight))glideTo(starts[i]+((starts[i+1]??end)-starts[i])*.6);
}));
document.body.classList.add("cinema");
addEventListener("scroll",wakeInvitation,{passive:true});addEventListener("resize",measure);
addEventListener("pageshow",measure);
reducedMotion.addEventListener("change",wakeInvitation);
const sizes=new ResizeObserver(measure);
for(const node of [document.querySelector("main"),scene,...panels.map(panel=>panel.firstElementChild)])sizes.observe(node);
measure();
