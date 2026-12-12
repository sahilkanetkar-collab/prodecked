/* ProDecked — Cover Letter Builder. Runs in the browser. It reuses the details saved by the CV Builder
   (localStorage "pd.cv.v1") and keeps its own details in "pd.cl.v1". The draft is written with fixed
   sentence patterns from the student's own details: no AI and nothing is sent anywhere. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const PAGE_W=794,PAGE_H=1123,KEY="pd.cl.v1",CV_KEY="pd.cv.v1";
const track=(...a)=>{try{window.PD_track&&window.PD_track(...a)}catch(e){}};
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lines=t=>String(t||"").split("\n").map(s=>s.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean);
const items=t=>String(t||"").split(",").map(s=>s.trim()).filter(Boolean);

const DESIGNS=[
  {id:"classic",name:"Classic",desc:"Centred serif name. Safe for any application."},
  {id:"banner", name:"Banner", desc:"Colour band across the top."},
  {id:"edge",   name:"Edge",   desc:"A colour strip down the left side."},
  {id:"minimal",name:"Minimal",desc:"Quiet, with lots of white space."}
];
// the CV design a student picked -> the letter design that matches it
const FROM_CV={classic:"classic",executive:"classic",campus:"classic",timeline:"classic",banner:"banner",cards:"banner",sidebar:"edge",monogram:"edge",rail:"edge",gutter:"edge",minimal:"minimal",compact:"minimal"};
const COLORS=[["#1f6b61","Teal"],["#1e3a8a","Navy"],["#8b1e3f","Maroon"],["#2b2f33","Charcoal"],["#2f6b3a","Forest"],["#b45309","Amber"],["#6d28d9","Violet"]];
const FIELDS=["name","email","phone","city","link","kind","role","company","to","toTitle","place","source","why","avail","p1","p2","p3","p4"];
const PARAS=["p1","p2","p3","p4"];

const SAMPLE_CV={name:"Aarav Mehta",headline:"B.Com (Hons) student",email:"aarav.mehta@example.com",phone:"+91 90000 00000",city:"Ahmedabad",
  edu:[{q:"B.Com (Hons)",inst:"Sample College of Commerce, Ahmedabad",year:"2027",score:"8.1 CGPA"}],
  exp:[{role:"Marketing Intern",org:"Sample Foods Pvt Ltd",pts:"Ran a campus survey of 300 students and presented the findings to the brand team\nWrote 12 social media posts a month; engagement rose 18%"}],
  por:"General Secretary, Commerce Society (2023 to 2024): led a team of 12 and ran 6 events",skills:"MS Excel, Canva, Public speaking, Report writing"};
const SAMPLE={kind:"internship",role:"Marketing Intern",company:"Sample Brands Ltd",to:"Ms Priya Shah",toTitle:"HR Manager",place:"Mumbai",source:"LinkedIn",
  why:"your campaigns for small-town shoppers are the kind of marketing I want to learn",avail:"from May 2026 for eight weeks"};

let state={tpl:"classic",color:COLORS[0][0]};
let cv={};

/* ---------- reading the CV details ---------- */
function loadCV(){try{return JSON.parse(localStorage.getItem(CV_KEY)||"null")||{}}catch(e){return {}}}
function cvHasContent(c){return !!(c&&(c.name||(c.edu&&c.edu.length)||(c.exp&&c.exp.length)||c.skills))}

/* ---------- small language helpers ---------- */
const article=w=>/^(?:[aeiou]|hon|hour|mba|mca|mbbs|ms\b|ma\b|msc|ma\.|llb|ux|fmcg)/i.test(w)&&!/^(?:uni|use|euro|one)/i.test(w)?"an":"a";
const withA=w=>w?article(w)+" "+w:"";
// lower-case the first letter unless the first word is an acronym or a name like "MS Excel"
const lcFirst=s=>{s=String(s||"").trim();const w=s.split(/\s+/)[0]||"";return /^[A-Z][a-z]/.test(w)&&!/^[A-Z][a-z]+[A-Z]/.test(w)?s[0].toLowerCase()+s.slice(1):s};
const noStop=s=>String(s||"").trim().replace(/[.;:,\s]+$/,"");
const PAST=/^(?:[A-Z][a-z]+ed|Built|Ran|Led|Made|Wrote|Won|Taught|Set|Took|Began|Grew|Cut|Drove|Sold|Held|Got|Gave|Brought|Bought|Did|Found|Kept|Met|Paid|Put|Read|Said|Saw|Sent|Spent|Stood|Thought|Told|Understood|Went|Became|Chose|Drew|Fought|Rose|Spoke|Taught|Undertook|Oversaw|Overhauled|Won)\b/;
const PRESENT=/^(?:Manage|Lead|Run|Handle|Prepare|Write|Teach|Coordinate|Design|Build|Create|Organise|Organize|Support|Assist|Develop|Analyse|Analyze|Conduct|Plan|Help|Track|Maintain|Train|Oversee|Monitor|Review|Report|Draft|Edit)s?\b/;
const andList=a=>a.length<2?(a[0]||""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
function isCurrent(year){
  if(!year)return false;
  if(/present|pursuing|expected|ongoing|current/i.test(year))return true;
  const ys=(String(year).match(/\b(19|20)\d\d\b/g)||[]).map(Number);
  return ys.length?Math.max(...ys)>=new Date().getFullYear():false;
}
function scorePhrase(score,current){
  if(!score)return "";
  const m=String(score).match(/([\d.]+)\s*(cgpa|cpi|gpa|sgpa)/i);
  if(m)return " with a "+m[2].toUpperCase()+" of "+m[1]+(current?" so far":"");
  if(/%/.test(score))return " with "+score.replace(/\s+/g,"")+(current?" so far":"");
  return "";
}

/* ---------- the draft ---------- */
function draft(c,d){
  const role=noStop(d.role)||"[role]",company=noStop(d.company)||"[company]";
  const internship=d.kind!=="job";
  const what=internship&&!/intern/i.test(role)?"internship":"position";
  const roleWords=/^(the|a|an)\s/i.test(role)?role:"the "+role;
  const src=noStop(d.source);
  const prep=/cell|friend|senior|professor|teacher|referr|campus|placement|alumni|contact|mentor|newsletter/i.test(src)?"through":"on";
  const skills=items(c.skills);

  // 1. opening
  let p1="I am writing to apply for "+roleWords+" "+what+" at "+company+(src?", which I came across "+prep+" "+(prep==="through"&&!/^(the|my|a|an|our)\s/i.test(src)?"the "+src:src):"")+".";
  const strength=skills.length>=2?"strong "+andList(skills.slice(0,2))+" skills":"curiosity and a willingness to learn quickly";
  p1+=" I believe I can bring "+strength+(c.exp&&c.exp.length?", along with real work experience,":"")+" to your team.";

  // 2. about you, from the CV
  const s=[];
  const e=c.edu&&c.edu[0];
  if(e&&e.q){
    const cur=isCurrent(e.year);
    const q=/^class\s*1[02]$/i.test(e.q.trim())?e.q.trim():e.q.trim();
    const at=e.inst?" at "+noStop(e.inst.split(",")[0]):"";
    if(/^class\s*1[02]$/i.test(q))s.push((cur?"I am in "+q:"I completed "+q)+at+(!cur&&e.year?" in "+e.year:"")+scorePhrase(e.score,cur)+".");
    else s.push((cur?"I am currently pursuing "+q:"I completed my "+q)+at+(!cur&&e.year&&/^\d{4}$/.test(e.year.trim())?" in "+e.year.trim():"")+scorePhrase(e.score,cur)+".");
  }
  const x=c.exp&&c.exp.find(x=>x.role||x.org);
  if(x){
    const pts=lines(x.pts).map(noStop);
    const where=(x.role?"As "+withA(x.role)+(x.org?" at "+x.org:""):"At "+x.org);
    const clause=p=>PAST.test(p)?"I "+lcFirst(p):PRESENT.test(p)?"I "+lcFirst(p):"my work included "+lcFirst(p);
    if(pts.length)s.push(where+", "+clause(pts[0])+(pts[1]?", and "+(PAST.test(pts[1])||PRESENT.test(pts[1])?lcFirst(pts[1]):"my work also included "+lcFirst(pts[1])):"")+".");
    else s.push("I have worked as "+withA(x.role||"team member")+(x.org?" at "+x.org:"")+".");
  }else{
    const pr=lines(c.projects)[0];
    if(pr){const p=noStop(pr);s.push(PAST.test(p)?"In one project, I "+lcFirst(p)+".":"One project I am proud of is "+lcFirst(p)+".")}
  }
  const por=lines(c.por)[0],ach=lines(c.achievements)[0];
  if(por){const p=noStop(por.split(":")[0]);s.push(PAST.test(p)?"Outside the classroom, I "+lcFirst(p)+".":"Outside the classroom, I have served as "+p+".")}
  else if(ach)s.push("My achievements include "+lcFirst(noStop(ach))+".");
  if(skills.length>=3)s.push("I am comfortable with "+andList(skills.slice(0,4))+", and I pick up new tools quickly.");
  const p2=s.join(" ");

  // 3. why this company
  let why=noStop(d.why).replace(/^because\s+/i,"");
  let p3;
  if(why){
    why=/^I\b/.test(why)?why:lcFirst(why);
    p3="I am keen to join "+company+" because "+why+". I would value the chance to learn from your team while contributing to its work.";
  }else p3="I have followed "+company+"'s work with interest, and I would value the chance to learn from your team while contributing to its work.";

  // 4. closing
  const avail=noStop(d.avail);
  const p4=(avail?"I am available "+avail.replace(/^(i am )?available\s*/i,"")+". ":"")+"I have attached my CV for your reference and would welcome the chance to discuss how I can contribute to "+company+". Thank you for your time and consideration.";
  return {p1,p2,p3,p4,genericWhy:!why};
}

/* ---------- read / write the form ---------- */
function readForm(){
  const d={tpl:state.tpl,color:state.color};
  FIELDS.forEach(k=>{const el=$("f-"+k);if(!el)return;if(el.type==="radio")return;d[k]=(el.value||"").trim()});
  d.kind=document.querySelector('input[name="kind"]:checked').value;
  return d;
}
function fillForm(d){
  FIELDS.forEach(k=>{const el=$("f-"+k);if(el&&el.type!=="radio")el.value=d[k]||""});
  const k=document.querySelector('input[name="kind"][value="'+(d.kind==="job"?"job":"internship")+'"]');if(k)k.checked=true;
}
function isEmpty(d){return !["role","company","to","why","p1","p2","p3","p4"].some(k=>d[k])}

/* ---------- build the letter page ---------- */
function today(){try{return new Date().toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"})}catch(e){return new Date().toDateString()}}
function letter(d,c){
  const g=draft(c,d);
  const P=PARAS.map((k,i)=>d[k]||g[k]);
  const name=d.name||c.name||"";
  const contact=[d.email||c.email,d.phone||c.phone,d.city||c.city,d.link||c.link].filter(Boolean);
  const role=noStop(d.role),company=noStop(d.company);
  const internship=d.kind!=="job";
  const subj="Application for the "+(role?role:"[role]")+(internship&&!/intern/i.test(role)?" internship":" position");
  const toLines=[d.to,d.toTitle,company||"[company]",d.place].filter(Boolean);
  const ph=t=>t.replace(/\[(role|company)\]/g,'<span class="ph-empty">[$1]</span>');
  return {html:
    '<header class="cl-h"><div class="cl-id"><h1>'+(name?esc(name):'<span class="ph-empty">Your Name</span>')+"</h1>"+
      (contact.length?'<p class="cl-ct">'+contact.map(x=>"<span>"+esc(x)+"</span>").join("")+"</p>":"")+"</div></header>"+
    '<div class="cl-b"><p class="cl-date">'+esc(today())+"</p>"+
    '<p class="cl-to">'+toLines.map(t=>ph(esc(t))).join("<br>")+"</p>"+
    '<p class="cl-subj"><b>Subject:</b> '+ph(esc(subj))+"</p>"+
    "<p>Dear "+esc(d.to||"Hiring Manager")+",</p>"+
    P.map((p,i)=>p?'<p class="cl-p'+(i===2&&!d.p3&&g.genericWhy?" cl-generic":"")+'">'+ph(esc(p))+"</p>":"").join("")+
    '<p class="cl-sign">Yours sincerely,<br><b>'+esc(name||"Your Name")+"</b></p></div>",
    text:{subj,salute:"Dear "+(d.to||"Hiring Manager")+",",P:P.filter(Boolean),name,contact},genericWhy:!d.p3&&g.genericWhy,draft:g};
}
function paintPage(page,d,c){
  const t=DESIGNS.find(x=>x.id===d.tpl)||DESIGNS[0];
  page.className="cvp clp l-"+t.id;
  page.style.setProperty("--a",d.color);
  const L=letter(d,c);page.innerHTML=L.html;return L;
}

/* ---------- scale the A4 page into its box ---------- */
function fit(box,page,note){
  const s=box.clientWidth/PAGE_W;if(!s)return;
  page.style.transform="scale("+s+")";
  const h=page.offsetHeight;box.style.height=Math.ceil(h*s)+"px";
  if(note){const n=$("pageNote");const pages=Math.ceil((h-2)/PAGE_H);
    if(pages<=1){n.className="pagenote";n.textContent="Fits on one page."}
    else{n.className="pagenote warn";n.textContent="Runs to "+pages+" pages. A cover letter should fit on one: shorten a paragraph or two."}}
}

/* ---------- live preview ---------- */
let current=null;
function refresh(){
  const d=readForm();
  const empty=isEmpty(d)&&!cvHasContent(cv);
  const show=empty?{...d,...SAMPLE,name:SAMPLE_CV.name,email:SAMPLE_CV.email,phone:SAMPLE_CV.phone,city:SAMPLE_CV.city}:d;
  const c=empty?SAMPLE_CV:cv;
  current=paintPage($("clPage"),show,c);
  $("exampleBadge").hidden=!empty;
  $("whyNote").hidden=empty||!current.genericWhy;
  fit($("clStage"),$("clPage"),true);
  save(d);
}

/* ---------- design picker ---------- */
function buildPicker(){
  const grid=$("tplGrid");
  DESIGNS.forEach(t=>{
    const b=document.createElement("button");b.type="button";b.className="tpl";b.dataset.tpl=t.id;
    b.innerHTML='<span class="tb"><div class="cvp"></div></span><span><b>'+esc(t.name)+"</b><small>"+esc(t.desc)+"</small></span>";
    b.addEventListener("click",()=>{state.tpl=t.id;markPicked();refresh();track("cover-letter","preset",null,t.id)});
    grid.appendChild(b);
  });
  const sw=$("swatches");
  COLORS.forEach(([c,n])=>{
    const b=document.createElement("button");b.type="button";b.className="sw";b.style.background=c;b.title=n;b.setAttribute("aria-label",n+" colour");b.dataset.c=c;
    b.addEventListener("click",()=>{state.color=c;markPicked();paintThumbs();refresh()});
    sw.appendChild(b);
  });
  paintThumbs();
}
function paintThumbs(){
  document.querySelectorAll(".tpl").forEach(b=>{
    const page=b.querySelector(".cvp");
    paintPage(page,{...SAMPLE,name:SAMPLE_CV.name,email:SAMPLE_CV.email,phone:SAMPLE_CV.phone,city:SAMPLE_CV.city,tpl:b.dataset.tpl,color:state.color},SAMPLE_CV);
    fit(b.querySelector(".tb"),page,false);b.querySelector(".tb").style.height="";
  });
}
function markPicked(){
  document.querySelectorAll(".tpl").forEach(b=>b.setAttribute("aria-pressed",b.dataset.tpl===state.tpl?"true":"false"));
  document.querySelectorAll(".sw").forEach(b=>b.setAttribute("aria-pressed",b.dataset.c===state.color?"true":"false"));
}

/* ---------- saving in this browser ---------- */
let saveT=null;
function save(d){clearTimeout(saveT);saveT=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(d))}catch(e){}},400)}
function loadSaved(){try{return JSON.parse(localStorage.getItem(KEY)||"null")}catch(e){return null}}

/* ---------- plain text for email ---------- */
function asText(L){
  const t=L.text;
  return ["Subject: "+t.subj,"",t.salute,"",...t.P.flatMap(p=>[p,""]),"Yours sincerely,",t.name||"",t.contact.join(" | ")].join("\n").trim();
}
/* a message right under a box that needs filling, so it is seen even when the page scrolls up to it on a phone */
function hint(el,m){el.focus();el.scrollIntoView({block:"center",behavior:"smooth"});let n=el.parentNode.querySelector(".fieldhint");
  if(!n){n=document.createElement("span");n.className="fieldhint";n.setAttribute("role","alert");el.after(n)}n.textContent=m;
  el.addEventListener("input",()=>{if(n.parentNode)n.remove()},{once:true})}
function say(m){const s=$("clStatus");s.textContent=m;clearTimeout(say.t);say.t=setTimeout(()=>{if(s.textContent===m)s.textContent=""},5000)}

/* ---------- the "from your CV" box ---------- */
function paintCVBox(){
  const box=$("cvBox");
  if(cvHasContent(cv)){
    const bits=[];
    if(cv.edu&&cv.edu[0]&&cv.edu[0].q)bits.push(cv.edu[0].q);
    if(cv.exp&&cv.exp.length)bits.push(cv.exp.length+(cv.exp.length>1?" jobs or internships":" job or internship"));
    if(items(cv.skills).length)bits.push(items(cv.skills).length+" skills");
    box.className="clcv ok";
    box.innerHTML="<b>Using the details from your CV"+(cv.name?" ("+esc(cv.name)+")":"")+".</b> "+(bits.length?"The draft mentions "+esc(andList(bits))+". ":"")+
      'To change them, <a href="cv-builder.html">edit your CV</a> and come back.';
  }else{
    box.className="clcv warn";
    box.innerHTML='<b>Make your CV first and this letter mostly writes itself.</b> The draft uses your education, internships and skills from the <a href="cv-builder.html">CV Builder</a>, where you can also upload your old CV. You can still fill in this page on its own.';
  }
}

/* ---------- start ---------- */
document.addEventListener("DOMContentLoaded",()=>{
  cv=loadCV();
  const saved=loadSaved();
  if(saved){state.tpl=DESIGNS.some(t=>t.id===saved.tpl)?saved.tpl:"classic";state.color=saved.color||state.color}
  else if(cv.tpl){state.tpl=FROM_CV[cv.tpl]||"classic";state.color=cv.color||state.color}
  buildPicker();
  const start=saved||{};
  ["name","email","phone","city","link"].forEach(k=>{if(!start[k]&&cv[k])start[k]=cv[k]});
  fillForm(start);markPicked();paintCVBox();

  $("clForm").addEventListener("input",refresh);
  $("clForm").addEventListener("change",refresh);
  $("jumpLetter")&&$("jumpLetter").addEventListener("click",()=>track("cover-letter","next",null,"see-letter"));
  $("useDraft").addEventListener("click",()=>{
    const d=readForm();
    if(PARAS.some(k=>d[k])&&!confirm("Replace what you've written in the paragraph boxes with the draft?"))return;
    const g=draft(cv,d);PARAS.forEach(k=>$("f-"+k).value=g[k]);refresh();
    $("f-p1").focus();say("The draft is in the boxes. Change any words you like.");track("cover-letter","next",null,"edit-draft");
  });
  $("pdfBtn").addEventListener("click",()=>{
    const d=readForm();
    if(!d.role||!d.company){const el=$(!d.role?"f-role":"f-company");say("Add the role and the company name first.");hint(el,"Type the "+(!d.role?"role":"company")+" here first, then download.");return}
    if(!(d.name||cv.name)){say("Add your name first.");hint($("f-name"),"Add your name here first, then download.");return}
    say("");document.querySelectorAll(".fieldhint").forEach(n=>n.remove());
    track("cover-letter","run",null,state.tpl);
    const old=document.title;document.title=(d.name||cv.name)+" cover letter "+d.company;
    setTimeout(()=>{window.print();document.title=old;track("cover-letter","done",null,state.tpl)},50);
  });
  $("copyBtn").addEventListener("click",async()=>{
    const d=readForm();if(!d.role||!d.company){say("Add the role and the company name first.");return}
    try{await navigator.clipboard.writeText(asText(current));say("Copied, with a subject line. Paste it into an email and attach your CV.");track("cover-letter","share",null,"copy-email")}
    catch(e){say("Copying was blocked by your browser.")}
  });
  $("clearBtn").addEventListener("click",()=>{
    if(!confirm("Clear this letter? Your CV stays as it is."))return;
    const keep={};["name","email","phone","city","link"].forEach(k=>keep[k]=cv[k]||"");
    fillForm(keep);refresh();say("Cleared.");
  });

  refresh();
  let rt=null;
  window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(()=>{fit($("clStage"),$("clPage"),true);paintThumbs()},120)});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{fit($("clStage"),$("clPage"),true);paintThumbs()});
  // the CV may be edited in another tab
  window.addEventListener("storage",e=>{if(e.key===CV_KEY){cv=loadCV();paintCVBox();refresh()}});
});
window.PD_CoverLetterDraft=draft;   // for tests
})();
