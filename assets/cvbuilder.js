/* ProDecked — CV Builder. Everything runs in the browser; details are kept only in this browser (localStorage). */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const PAGE_W=794,PAGE_H=1123,KEY="pd.cv.v1";
const track=(...a)=>{try{window.PD_track&&window.PD_track(...a)}catch(e){}};
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lines=t=>String(t||"").split("\n").map(s=>s.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean);
const items=t=>String(t||"").split(",").map(s=>s.trim()).filter(Boolean);

/* ---------- designs ---------- */
const TEMPLATES=[
  {id:"classic",  name:"Classic",   desc:"Centred serif header. Safe for any application."},
  {id:"executive",name:"Executive", desc:"All serif, formal and calm."},
  {id:"sidebar",  name:"Sidebar",   desc:"Colour column with your photo or initials.",photo:1,mono:1},
  {id:"rail",     name:"Right Rail",desc:"Skills and exams in a tinted side panel.",chips:1},
  {id:"banner",   name:"Banner",    desc:"Bold colour header, photo optional.",photo:1},
  {id:"timeline", name:"Timeline",  desc:"Education and work hang off a line."},
  {id:"minimal",  name:"Minimal",   desc:"Quiet, with lots of white space."},
  {id:"compact",  name:"Compact",   desc:"Dense. Fits the most on one page."},
  {id:"cards",    name:"Cards",     desc:"Each section on its own card.",photo:1,mono:1,chips:1},
  {id:"campus",   name:"Campus",    desc:"Placement-CV style with a marks table.",table:1},
  {id:"monogram", name:"Monogram",  desc:"Initials badge or photo, split columns.",photo:1,mono:1},
  {id:"gutter",   name:"Gutter",    desc:"Headings sit in the left margin."}
];
const COLORS=[["#1f6b61","Teal"],["#1e3a8a","Navy"],["#8b1e3f","Maroon"],["#2b2f33","Charcoal"],["#2f6b3a","Forest"],["#b45309","Amber"],["#6d28d9","Violet"]];

const SIMPLE=["name","headline","email","phone","city","link","summary","por","projects","achievements","extra","exams","certs","skills","languages","interests"];

const SAMPLE={
  name:"Aarav Mehta",headline:"B.Com (Hons) student · Aspiring management professional",
  email:"aarav.mehta@example.com",phone:"+91 90000 00000",city:"Ahmedabad",link:"linkedin.com/in/aarav-example",
  summary:"Commerce student with strong reading, writing and analytical skills. Looking for a role in marketing or operations where I can work with data and people.",
  edu:[{q:"B.Com (Hons)",board:"Gujarat University",inst:"Sample College of Commerce, Ahmedabad",year:"2024",score:"8.1 CGPA"},
       {q:"Class 12",board:"CBSE, Commerce",inst:"Sample Public School, Ahmedabad",year:"2021",score:"88%"},
       {q:"Class 10",board:"CBSE",inst:"Sample Public School, Ahmedabad",year:"2019",score:"91%"}],
  exp:[{role:"Marketing Intern",org:"Sample Foods Pvt Ltd",dur:"May 2024 to Jul 2024",pts:"Ran a campus survey of 300 students and presented the findings to the brand team\nWrote 12 social media posts a month; engagement rose 18%"},
       {role:"Volunteer Tutor",org:"Local NGO",dur:"2022 to 2023",pts:"Taught English to 15 Class 8 students"}],
  por:"General Secretary, Commerce Society (2023 to 2024): led a team of 12 and ran 6 events",
  projects:"Built a budget tracker in Excel for a college fest with a budget of ₹2 lakh",
  achievements:"First prize, inter-college debate, 2023\nTop 5% in the university in Business Statistics",
  extra:"District-level chess player; editor of the college magazine",
  exams:"CAT 2025: 92 percentile",
  certs:"Digital Marketing Fundamentals, Google, 2024",
  skills:"MS Excel, PowerPoint, Canva, Public speaking, Report writing",
  languages:"English, Hindi, Gujarati",
  interests:"Chess, Reading business books, Cricket"
};

let state={tpl:"classic",color:COLORS[0][0],photo:"",edu:[],exp:[]};

/* ---------- repeatable entries ---------- */
function eduRow(v){v=v||{};return `<div class="rep" data-rep="edu">
  <div class="two">
    <label>Qualification<input class="txt" data-k="q" placeholder="e.g. Class 12 or B.Com" value="${esc(v.q)}"></label>
    <label>Board or university<input class="txt" data-k="board" placeholder="e.g. CBSE" value="${esc(v.board)}"></label>
    <label class="full">School or college<input class="txt" data-k="inst" placeholder="Name and city" value="${esc(v.inst)}"></label>
    <label>Year<input class="txt" data-k="year" placeholder="e.g. 2021" value="${esc(v.year)}"></label>
    <label>Marks<input class="txt" data-k="score" placeholder="e.g. 88% or 8.1 CGPA" value="${esc(v.score)}"></label>
  </div><button type="button" class="btn btn-ghost btn-sm rm" data-rm>Remove</button></div>`}
function expRow(v){v=v||{};return `<div class="rep" data-rep="exp">
  <div class="two">
    <label>Role<input class="txt" data-k="role" placeholder="e.g. Marketing Intern" value="${esc(v.role)}"></label>
    <label>Organisation<input class="txt" data-k="org" placeholder="Company, NGO or startup" value="${esc(v.org)}"></label>
    <label class="full">Dates<input class="txt" data-k="dur" placeholder="e.g. May 2024 to Jul 2024" value="${esc(v.dur)}"></label>
    <label class="full">What you did <span class="hint">One point per line. Start with a verb and add a number where you can.</span>
      <textarea class="txt" data-k="pts" rows="3" placeholder="Ran a survey of 300 students">${esc(v.pts)}</textarea></label>
  </div><button type="button" class="btn btn-ghost btn-sm rm" data-rm>Remove</button></div>`}
function addRow(kind,v){const box=$(kind==="edu"?"eduList":"expList");const d=document.createElement("div");d.innerHTML=kind==="edu"?eduRow(v):expRow(v);box.appendChild(d.firstElementChild)}
function readRows(kind){
  return [...document.querySelectorAll('[data-rep="'+kind+'"]')].map(r=>{const o={};r.querySelectorAll("[data-k]").forEach(i=>o[i.dataset.k]=i.value.trim());return o})
    .filter(o=>Object.values(o).some(Boolean));
}

/* ---------- read / write the form ---------- */
function readForm(){
  const d={tpl:state.tpl,color:state.color,photo:state.photo};
  SIMPLE.forEach(k=>d[k]=($("f-"+k).value||"").trim());
  d.edu=readRows("edu");d.exp=readRows("exp");
  return d;
}
function isEmpty(d){return !SIMPLE.some(k=>d[k])&&!d.edu.length&&!d.exp.length&&!d.photo}
function fillForm(d){
  document.querySelectorAll("#cvForm .imp").forEach(i=>i.classList.remove("imp"));
  SIMPLE.forEach(k=>{$("f-"+k).value=d[k]||""});
  $("eduList").innerHTML="";(d.edu&&d.edu.length?d.edu:[{},{}]).forEach(v=>addRow("edu",v));
  $("expList").innerHTML="";(d.exp&&d.exp.length?d.exp:[{}]).forEach(v=>addRow("exp",v));
  state.photo=d.photo||"";paintPhoto();
}

/* ---------- build one CV page ---------- */
function bl(arr){return arr.length?'<ul class="bl">'+arr.map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul>":""}
function tags(arr){return arr.length?'<ul class="tags">'+arr.map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul>":""}
function sec(title,body){return body?'<section class="sec"><h2>'+esc(title)+"</h2>"+body+"</section>":""}
function initials(n){return (n||"").split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("")||"CV"}

function cvHTML(d,t){
  const contact=[d.email,d.phone,d.city,d.link].filter(Boolean).map(x=>"<span>"+esc(x)+"</span>").join("");
  let vis="";
  if(t.photo&&d.photo)vis='<div class="cv-vis"><img alt="" src="'+esc(d.photo)+'"></div>';
  else if(t.mono)vis='<div class="cv-vis mono">'+esc(initials(d.name))+"</div>";

  let edu="";
  if(d.edu.length){
    if(t.table){
      edu='<table class="edu"><thead><tr><th>Qualification</th><th>School or college</th><th>Board or university</th><th>Year</th><th>Marks</th></tr></thead><tbody>'+
        d.edu.map(e=>"<tr><td>"+esc(e.q)+"</td><td>"+esc(e.inst)+"</td><td>"+esc(e.board)+"</td><td>"+esc(e.year)+"</td><td>"+esc(e.score)+"</td></tr>").join("")+"</tbody></table>";
    }else{
      edu=d.edu.map(e=>{
        const right=[e.year,e.score].filter(Boolean).map(esc).join(" · ");
        const sub=[e.inst,e.board].filter(Boolean).map(esc).join(", ");
        return '<div class="ent"><div class="ent-r"><span class="ent-t">'+esc(e.q||"Qualification")+'</span><span class="ent-d">'+right+"</span></div>"+(sub?'<div class="ent-o">'+sub+"</div>":"")+"</div>";
      }).join("");
    }
  }
  const work=d.exp.map(x=>'<div class="ent"><div class="ent-r"><span><span class="ent-t">'+esc(x.role)+"</span>"+(x.org?'<span class="ent-o">'+(x.role?", ":"")+esc(x.org)+"</span>":"")+
    '</span><span class="ent-d">'+esc(x.dur)+"</span></div>"+bl(lines(x.pts))+"</div>").join("");

  const main=sec("Profile",d.summary?"<p>"+esc(d.summary)+"</p>":"")+sec("Education",edu)+sec("Work and internships",work)+
    sec("Positions of responsibility",bl(lines(d.por)))+sec("Projects",bl(lines(d.projects)))+
    sec("Achievements",bl(lines(d.achievements)))+sec("Extracurricular activities",bl(lines(d.extra)));
  const side=sec("Skills",tags(items(d.skills)))+sec("Entrance exams",bl(lines(d.exams)))+sec("Certificates",bl(lines(d.certs)))+
    sec("Languages",tags(items(d.languages)))+sec("Interests",tags(items(d.interests)));

  const name=d.name?esc(d.name):'<span class="ph-empty">Your Name</span>';
  return '<header class="cv-h">'+vis+'<div class="cv-id"><h1>'+name+"</h1>"+(d.headline?'<p class="cv-hl">'+esc(d.headline)+"</p>":"")+
    (contact?'<p class="cv-ct">'+contact+"</p>":"")+'</div></header><div class="cv-b"><div class="cv-m">'+main+'</div><div class="cv-s">'+side+"</div></div>";
}
function paintPage(page,d){
  const t=TEMPLATES.find(x=>x.id===d.tpl)||TEMPLATES[0];
  page.className="cvp t-"+t.id+(t.chips?" chips":"");
  page.style.setProperty("--a",d.color);
  page.innerHTML=cvHTML(d,t);
}

/* ---------- scale an A4 page into its box ---------- */
function fit(box,page,breaks){
  const s=box.clientWidth/PAGE_W;if(!s)return;
  page.style.transform="scale("+s+")";
  page.querySelectorAll(".pbreak").forEach(x=>x.remove());
  const h=page.offsetHeight;
  if(breaks){
    const n=Math.ceil((h-2)/PAGE_H);
    for(let i=1;i<n;i++){const b=document.createElement("div");b.className="pbreak";b.style.top=(i*PAGE_H)+"px";b.innerHTML="<span>Page "+(i+1)+" starts here</span>";page.appendChild(b)}
    const note=$("pageNote");
    if(n<=1){note.className="pagenote";note.textContent="Fits on one page."}
    else{note.className="pagenote warn";note.textContent="Runs to "+n+" pages. Most recruiters prefer one page: shorten a few points or try the Compact design."}
  }
  box.style.height=Math.ceil(h*s)+"px";
}

/* ---------- live preview ---------- */
let current=null;
function refresh(){
  const d=readForm();
  const empty=isEmpty(d);
  const show=empty?{...SAMPLE,tpl:d.tpl,color:d.color,photo:""}:d;
  current=show;
  paintPage($("cvPage"),show);
  $("exampleBadge").hidden=!empty;
  fit($("cvStage"),$("cvPage"),true);
  save(d);
}

/* ---------- design picker with real mini previews ---------- */
function buildPicker(){
  const grid=$("tplGrid");
  TEMPLATES.forEach(t=>{
    const b=document.createElement("button");
    b.type="button";b.className="tpl";b.dataset.tpl=t.id;b.setAttribute("aria-pressed",t.id===state.tpl?"true":"false");
    b.innerHTML='<span class="tb"><div class="cvp"></div></span><span><b>'+esc(t.name)+"</b><small>"+esc(t.desc)+"</small></span>";
    b.addEventListener("click",()=>{state.tpl=t.id;markPicked();refresh();track("cv-builder","preset",null,t.id)});
    grid.appendChild(b);
  });
  const sw=$("swatches");
  COLORS.forEach(([c,n])=>{
    const b=document.createElement("button");b.type="button";b.className="sw";b.style.background=c;b.title=n;b.setAttribute("aria-label",n+" colour");
    b.dataset.c=c;b.setAttribute("aria-pressed",c===state.color?"true":"false");
    b.addEventListener("click",()=>{state.color=c;markPicked();paintThumbs();refresh()});
    sw.appendChild(b);
  });
  paintThumbs();
}
function paintThumbs(){
  document.querySelectorAll(".tpl").forEach(b=>{
    const page=b.querySelector(".cvp");
    paintPage(page,{...SAMPLE,tpl:b.dataset.tpl,color:state.color,photo:""});
    fit(b.querySelector(".tb"),page,false);
    b.querySelector(".tb").style.height="";
  });
}
function markPicked(){
  document.querySelectorAll(".tpl").forEach(b=>b.setAttribute("aria-pressed",b.dataset.tpl===state.tpl?"true":"false"));
  document.querySelectorAll(".sw").forEach(b=>b.setAttribute("aria-pressed",b.dataset.c===state.color?"true":"false"));
  const t=TEMPLATES.find(x=>x.id===state.tpl);
  $("photoNote").textContent=t&&t.photo?"Your photo appears in this design.":"This design doesn't show a photo. Sidebar, Banner, Cards and Monogram do.";
}

/* ---------- photo: cropped square, kept small ---------- */
function paintPhoto(){
  $("photoPrev").hidden=!state.photo;if(state.photo)$("photoPrev").src=state.photo;
  $("photoRemove").hidden=!state.photo;
}
function loadPhoto(file){
  if(!file)return;
  const fr=new FileReader();
  fr.onload=()=>{const img=new Image();img.onload=()=>{
    const s=Math.min(img.width,img.height),c=document.createElement("canvas");c.width=c.height=320;
    c.getContext("2d").drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,320,320);
    state.photo=c.toDataURL("image/jpeg",.85);paintPhoto();refresh();
  };img.onerror=()=>say("That file isn't a picture we can open. Try a JPG or PNG.");img.src=fr.result};
  fr.readAsDataURL(file);
}

/* ---------- saving in this browser ---------- */
let saveT=null;
function save(d){clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(d))}catch(e){}},400)}
function loadSaved(){try{const raw=localStorage.getItem(KEY);return raw?JSON.parse(raw):null}catch(e){return null}}

/* ---------- plain text ---------- */
function asText(d){
  const o=[(d.name||"Your Name").toUpperCase()];
  if(d.headline)o.push(d.headline);
  const c=[d.email,d.phone,d.city,d.link].filter(Boolean).join(" | ");if(c)o.push(c);
  const blk=(t,a)=>{if(a.length)o.push("",t.toUpperCase(),...a)};
  if(d.summary)blk("Profile",[d.summary]);
  blk("Education",d.edu.map(e=>[e.q,e.inst,e.board,e.year,e.score].filter(Boolean).join(" | ")));
  blk("Work and internships",d.exp.map(x=>[[x.role,x.org,x.dur].filter(Boolean).join(" | ")].concat(lines(x.pts).map(p=>"  - "+p)).join("\n")));
  blk("Positions of responsibility",lines(d.por).map(p=>"- "+p));
  blk("Projects",lines(d.projects).map(p=>"- "+p));
  blk("Achievements",lines(d.achievements).map(p=>"- "+p));
  blk("Extracurricular activities",lines(d.extra).map(p=>"- "+p));
  if(items(d.skills).length)blk("Skills",[items(d.skills).join(", ")]);
  blk("Entrance exams",lines(d.exams).map(p=>"- "+p));
  blk("Certificates",lines(d.certs).map(p=>"- "+p));
  if(items(d.languages).length)blk("Languages",[items(d.languages).join(", ")]);
  if(items(d.interests).length)blk("Interests",[items(d.interests).join(", ")]);
  return o.join("\n");
}

/* ---------- import an old CV (see cvimport.js) ---------- */
const IMPORT_ERR={
  SCANNED:"This PDF has no text we can read. It's probably a scan or a photo of your CV. Open the original in Word and save it as a PDF, then try again.",
  EMPTY:"We couldn't find any text in this file.",
  IMAGE:"That's a picture, not a document. Upload your CV as a PDF or Word file.",
  OLD_DOC:"This is an old Word file (.doc). Open it in Word, choose Save As, pick .docx or PDF, and upload that.",
  RTF:"This is an RTF file. Open it in Word, save it as .docx or PDF, and upload that.",
  PASSWORD:"This PDF is password-protected. Save a copy without a password and try again.",
  BAD_PDF:"This PDF couldn't be opened. It may be damaged. Try saving it again from Word.",
  BAD_DOCX:"This Word file couldn't be opened. Try opening it in Word and saving it again, or save it as a PDF.",
  TOO_BIG:"This file is very large for a CV. Upload a PDF or Word file under 15 MB.",
  NETWORK:"The reader didn't load. Check your internet connection and try again.",
  READ:"Your browser couldn't read the file. If it's on Google Drive or iCloud, download it to your device first.",
  UNKNOWN:"We can read PDF and Word (.docx) files. Save your CV in one of those and try again."
};
function markImported(){
  document.querySelectorAll("#cvForm .txt").forEach(i=>{if(i.type!=="file"&&i.value.trim())i.classList.add("imp")});
}
async function importCV(file){
  if(!file||!window.PD_CVImport)return;
  const res=$("impRes"),btn=$("impBtn");
  const cur=readForm();
  if(!isEmpty(cur)&&!confirm("Replace the details already in the form with the ones from your old CV?"))return;
  btn.setAttribute("aria-disabled","true");btn.textContent="Reading your CV…";
  res.hidden=false;res.innerHTML='<div class="ok">Reading '+esc(file.name)+" on your device…</div>";
  try{
    const {kind,lines}=await PD_CVImport.read(file);
    const r=PD_CVImport.parse(lines);
    fillForm({...r.data,photo:state.photo});refresh();markImported();
    track("cv-builder","preset",1,"import-"+kind);
    const few=r.filled.length<4;
    let h='<div class="'+(few?"warn":"ok")+'"><b>'+(few?"We could only read part of it.":"Done. Your details are in the form below.")+"</b> "+
      (r.filled.length?"We filled in: "+esc(r.filled.join(", "))+". ":"")+
      "Everything we filled is <b>highlighted in yellow</b>. Check each section before you download: the sorting is done by simple rules, so a few things may be in the wrong box."+
      (few?" This CV's layout may be unusual, so please fill in the rest by hand.":"")+"</div>";
    const left=r.leftover.concat(r.notUsed.length?["", "Left out because a modern CV doesn't need them:"].concat(r.notUsed):[]);
    if(r.leftover.length||r.notUsed.length){
      h+='<details'+(r.leftover.length?" open":"")+"><summary>"+(r.leftover.length?"Text we couldn't place ("+r.leftover.length+")":"Details we left out ("+r.notUsed.length+")")+'</summary>'+
        '<textarea class="txt" id="impLeft" readonly>'+esc(left.join("\n").trim())+"</textarea>"+
        '<div class="acts" style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" id="impCopy">Copy this text</button></div></details>';
    }
    h+='<div class="acts"><button type="button" class="btn btn-ghost btn-sm" id="impGo">Go to the form</button></div>';
    res.innerHTML=h;
    const cp=$("impCopy");if(cp)cp.addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("impLeft").value);cp.textContent="Copied"}catch(e){$("impLeft").select()}});
    $("impGo").addEventListener("click",()=>$("formH").scrollIntoView({behavior:"smooth",block:"start"}));
  }catch(e){
    const code=e&&e.message in IMPORT_ERR?e.message:"UNKNOWN";
    res.innerHTML='<div class="err">'+esc(IMPORT_ERR[code])+" You can still fill in the form by hand.</div>";
    track("cv-builder","fail",1,"import: "+(e&&e.message||"unknown"));
  }finally{
    btn.removeAttribute("aria-disabled");btn.textContent="Upload old CV";
  }
}

function say(m){const s=$("cvStatus");s.textContent=m;clearTimeout(say.t);say.t=setTimeout(()=>{if(s.textContent===m)s.textContent=""},4000)}

/* ---------- start ---------- */
document.addEventListener("DOMContentLoaded",()=>{
  const saved=loadSaved();
  if(saved){state.tpl=TEMPLATES.some(t=>t.id===saved.tpl)?saved.tpl:"classic";state.color=saved.color||state.color}
  buildPicker();
  fillForm(saved||{});
  markPicked();

  const form=$("cvForm");
  form.addEventListener("input",e=>{if(e.target.classList)e.target.classList.remove("imp");refresh()});
  const impFile=$("impFile"),impPanel=$("impPanel");
  impFile.addEventListener("change",e=>{const f=e.target.files[0];e.target.value="";importCV(f)});
  $("impBtn").addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();impFile.click()}});
  ["dragenter","dragover"].forEach(ev=>impPanel.addEventListener(ev,e=>{e.preventDefault();impPanel.classList.add("drag")}));
  ["dragleave","drop"].forEach(ev=>impPanel.addEventListener(ev,e=>{e.preventDefault();impPanel.classList.remove("drag")}));
  impPanel.addEventListener("drop",e=>{const f=e.dataTransfer&&e.dataTransfer.files[0];if(f)importCV(f)});
  form.addEventListener("click",e=>{const b=e.target.closest("[data-rm]");if(b){b.closest(".rep").remove();refresh()}});
  $("addEdu").addEventListener("click",()=>{addRow("edu");refresh()});
  $("addExp").addEventListener("click",()=>{addRow("exp");refresh()});
  $("f-photo").addEventListener("change",e=>{loadPhoto(e.target.files[0]);e.target.value=""});
  $("photoRemove").addEventListener("click",()=>{state.photo="";paintPhoto();refresh()});

  $("pdfBtn").addEventListener("click",()=>{
    const d=readForm();
    if(isEmpty(d)){say("Fill in your details first. The CV on screen is only an example.");return}
    track("cv-builder","run",null,state.tpl);
    const old=document.title;document.title=(d.name?d.name+" CV":"My CV");
    setTimeout(()=>{window.print();document.title=old;track("cv-builder","done",null,state.tpl);
      const nx=$("cvNext");if(nx){nx.classList.add("lit");say("Done. Next, you can make a cover letter or a portfolio website from the same details.")}},50);
  });
  document.querySelectorAll("#cvNext [data-next]").forEach(a=>a.addEventListener("click",()=>track("cv-builder","next",null,a.dataset.next)));
  $("copyBtn").addEventListener("click",async()=>{
    const d=readForm();if(isEmpty(d)){say("Fill in your details first.");return}
    try{await navigator.clipboard.writeText(asText(d));say("Copied. Paste it into an application form or email.");track("cv-builder","share",null,"copy-text")}
    catch(e){say("Copying was blocked by your browser.")}
  });
  $("exampleBtn").addEventListener("click",()=>{
    const d=readForm();
    if(!isEmpty(d)&&!confirm("Replace your details with the example?"))return;
    fillForm(SAMPLE);refresh();say("Example loaded. Replace it with your own details.");
  });
  $("clearBtn").addEventListener("click",()=>{
    if(!confirm("Clear all your details? This can't be undone."))return;
    fillForm({});state.photo="";paintPhoto();refresh();say("Cleared.");
  });

  refresh();
  let rt=null;
  window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>{fit($("cvStage"),$("cvPage"),true);paintThumbs()},120)});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{fit($("cvStage"),$("cvPage"),true);paintThumbs()});
});
})();
