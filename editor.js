const draft = JSON.parse(JSON.stringify(window.wedding));
const groups = {
  "Couple and date": ["names","joiner","place","date","timeZone","language","title","marriedLine"],
  "Invitation and families": ["sacredSymbol","invitationEyebrow","invitationHeading","invitation","families","familyLabel"],
  "Wedding events": ["eventsEyebrow","eventsHeading","schedule","scheduleNote"],
  "Story and countdown": ["storyEyebrow","storyHeading","story","countdownHeading","countdownComplete","countdownUnits"],
  "RSVP and closing": ["closingEyebrow","closingHeading","closingText","blessing","rsvpLabel","whatsappNumber","whatsappMessage"],
  "Chapter navigation": ["chapters","chapterFilmPercent","scrollHint","nextLabel","restartLabel"],
  "Colours and type": ["colors","fonts","fontStylesheet"],
  "Backdrop and playback": ["backdrop","filmBase","playback"]
};
const help = {chapterFilmPercent:"Film position at each chapter (%)",date:"Wedding date and time with UTC offset",title:"Browser title ({couple} inserts the names)",whatsappNumber:"WhatsApp number with country code",filmBase:"Frame folder URL or local path (leave empty for a still backdrop)",backdrop:"Poster filename or image URL",smoothingMs:"Scroll easing in milliseconds",chapterHeight:"Scroll distance per chapter (% of viewport height)",overlayPercent:"Overlay intensity (%)",frameCount:"Total frames",columns:"Columns per sprite sheet",rows:"Rows per sprite sheet",fontStylesheet:"Font stylesheet URL",language:"Date formatting locale",familyLabel:"Family label ({name} inserts a name)",timeZone:"Wedding time zone"};
const ranges={smoothingMs:[20,1000],chapterHeight:[110,500],overlayPercent:[0,100],frameCount:[1,100000],columns:[1,100],rows:[1,100]};
const dynamic=new Set(["schedule","story"]);
const form=document.querySelector("form");
const titleFor=k=>help[k] || (k.charAt(0).toUpperCase()+k.slice(1)).replace(/[A-Z]/g,(x,i)=>i?" "+x.toLowerCase():x);
function el(tag,parent,text) {const n=document.createElement(tag);n.textContent=text||"";parent.append(n);return n;}
function button(parent,text,handler){const b=el("button",parent,text);b.type="button";b.className="secondary";b.onclick=handler;}
function field(parent,obj,key,label,inColors=false) {
  const value=obj[key];
  if (Array.isArray(value)) {
    const box=el("fieldset",parent);el("legend",box,label);
    value.forEach((v,i)=>{
      const item=el("div",box);
      field(item,value,i,(key==="schedule"?"Event":"Item")+" "+(i+1));
      if(dynamic.has(key)) button(item,"Remove "+(i+1),()=>{value.splice(i,1);render();});
    });
    if(dynamic.has(key)) button(box,"Add "+(key==="schedule"?"event":"paragraph"),()=>{value.push(key==="schedule"?{time:"",name:"",detail:""}:"");render();});
  } else if (value && typeof value==="object") {
    const box=el("fieldset",parent);el("legend",box,label);
    Object.keys(value).forEach(k=>field(box,value,k,titleFor(k),key==="colors"));
  } else {
    const wrap=el("label",parent,label);
    const long=typeof value==="string" && value.length>80;
    const input=el(long?"textarea":"input",wrap);
    if(long) input.rows=3;
    if(typeof value==="number") {input.type="number";const bounds=ranges[key] || [0,100];input.min=bounds[0];input.max=bounds[1];input.required=true;}
    if(inColors) input.type="color";
    input.value=value;
    input.oninput=()=>{obj[key]=typeof value==="number"?input.valueAsNumber:input.value;};
  }
}
function render(){
  const holder=document.querySelector("#fields");
  const open=new Set([...holder.querySelectorAll("details[open]")].map(n=>n.firstChild.textContent));
  const first=!holder.children.length;
  holder.replaceChildren();
  Object.entries(groups).forEach(([label,keys],i)=>{
    const group=el("details",holder);el("summary",group,label);group.open=open.has(label)||(first&&i===0);
    keys.forEach(k=>field(group,draft,k,titleFor(k)));
  });
}
function valid(){
  const status=document.querySelector("#status");
  const invalid=form.querySelector(":invalid");
  if(invalid){invalid.closest("details").open=true;form.reportValidity();return false;}
  try {
    if(draft.chapterFilmPercent[0]!==0 || draft.chapterFilmPercent.some((v,i,a)=>i>0 && v<a[i-1])) throw Error("Start the film at 0% and keep chapter positions in ascending order.");
    if(!draft.names.every(n=>n.trim())) throw Error("Enter both names.");
    if(!Number.isFinite(Date.parse(draft.date))) throw Error("Enter a valid wedding date with a UTC offset.");
    new Intl.DateTimeFormat(draft.language,{timeZone:draft.timeZone}).format(new Date());
    if(draft.whatsappNumber && !/^\+?[1-9][0-9 ()-]{5,20}$/.test(draft.whatsappNumber)) throw Error("Enter the WhatsApp number with its country code.");
    status.textContent="";return true;
  }catch(err){status.textContent=err.message;return false;}
}
form.noValidate=true;
form.onsubmit=e=>{e.preventDefault();if(valid())window.open("index.html#preview="+encodeURIComponent(JSON.stringify(draft)),"_blank","noopener");};
document.querySelector("#download").onclick=()=>{
  if(!valid())return;
  const url=URL.createObjectURL(new Blob(["window.wedding = "+JSON.stringify(draft,null,2)+";\n"],{type:"text/javascript;charset=utf-8"}));
  const link=el("a",document.body);link.href=url;link.download="wedding.js";link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);document.querySelector("#status").textContent="Settings exported. Replace wedding.js in the invitation folder to apply them.";
};
render();
