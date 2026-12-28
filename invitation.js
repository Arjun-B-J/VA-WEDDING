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
document.querySelector(".scene").style.backgroundImage = "url(" + JSON.stringify(data.backdrop) + ")";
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
  put("until", remaining ? data.countdownHeading : data.countdownComplete);
  const parts = [Math.floor(remaining/86400), Math.floor(remaining/3600)%24, Math.floor(remaining/60)%60, remaining%60];
  units.forEach((node,i) => {node.textContent = String(parts[i]).padStart(2,"0");});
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
let starts = [], end = 1, sampleQueued = false;

// One story coordinate per chapter, plus one for the end of the closing scene.
// Interpolation in story coordinates also supports custom chapters that hold the same film frame.
function frameAt(moment) {
  const index = Math.min(sections.length-1,Math.floor(moment));
  const mix = clamp(moment-index);
  return Math.round((stops[index]+(stops[index+1]-stops[index])*mix)*(data.playback.frameCount-1));
}
function showMoment(moment) {
  const active = Math.min(sections.length-1,Math.floor(moment+.14));
  for(const [i,panel] of panels.entries()) {
    const phase = moment-i;
    const enter = i === 0 ? 1 : clamp((phase+.28)/.28);
    const leave = i === panels.length-1 ? 1 : clamp((1-phase)/.28);
    const t = Math.min(enter,leave);
    const opacity = reducedMotion.matches ? Number(i===active) : t*t*(3-2*t);
    panel.style.opacity = opacity;
    panel.style.visibility = opacity > 0 ? "visible" : "hidden";
    panel.style.transform = reducedMotion.matches ? "none" : "translate3d(0,"+(1-enter-(1-leave))*14+"px,0)";
    if (panel.inert !== (i!==active)) panel.inert=i!==active;
  }
  if(active!==current) {
    current=active;
    links.forEach((link,i)=>{if(i===active)link.setAttribute("aria-current","step");else link.removeAttribute("aria-current");});
    const status=byId("current");status.replaceChildren();add(status,"strong",String(active+1).padStart(2,"0"));status.append(" "+data.chapters[active]);
    const last=active===sections.length-1;
    byId("unfold").textContent=last?data.restartLabel:data.nextLabel;
    byId("unfold").href="#"+sections[last?0:active+1].id;
  }
  byId("hint").hidden=moment>.035;
  byId("progress").style.transform="scaleX("+moment/sections.length+")";
}
function readMoment() {
  const y=Math.max(0,Math.min(end,scrollY));
  if(y>=end)return sections.length;
  let i=starts.length-1;
  while(i>0 && starts[i]>y)i--;
  return i+clamp((y-starts[i])/Math.max(1,(starts[i+1]??end)-starts[i]));
}
function sample() {
  sampleQueued=false;
  const moment=readMoment();
  if(window.updateWeddingFilm) window.updateWeddingFilm(moment);
  else showMoment(moment);
}
function queueSample(){if(!sampleQueued){sampleQueued=true;requestAnimationFrame(sample);}}
function measure(){
  starts=sections.map(section=>section.offsetTop);
  end=Math.max(1,document.documentElement.scrollHeight-innerHeight);
  queueSample();
}
document.body.classList.add("cinema");
addEventListener("scroll",queueSample,{passive:true});addEventListener("resize",measure);
addEventListener("pageshow",measure);
new ResizeObserver(measure).observe(document.querySelector("main"));
measure();sample();
