/* ProDecked — Portfolio builder. Turns the CV Builder's saved details (localStorage "pd.cv.v1") into a one-page
   website. The page's details are packed into the link (see portfolio-view.js), so nothing is stored by ProDecked.
   Builder choices are kept in this browser under "pd.pf.v1". */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const KEY="pd.pf.v1",CV_KEY="pd.cv.v1";
const track=(...a)=>{try{window.PD_track&&window.PD_track(...a)}catch(e){}};
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lines=t=>String(t||"").split("\n").map(s=>s.replace(/^\s*[-•*]\s*/,"").trim()).filter(Boolean);
const items=t=>String(t||"").split(",").map(s=>s.trim()).filter(Boolean);
const COLORS=[["#1f6b61","Teal"],["#1e3a8a","Navy"],["#8b1e3f","Maroon"],["#2b2f33","Charcoal"],["#2f6b3a","Forest"],["#b45309","Amber"],["#6d28d9","Violet"]];
const LOOKS=[["clean","Clean","Light, calm, lots of space"],["bold","Bold","Colour band with your name"],["dark","Dark","Dark background, bright accents"]];

const SAMPLE_CV={name:"Aarav Mehta",headline:"B.Com (Hons) student · Aspiring marketer",city:"Ahmedabad",email:"aarav.mehta@example.com",link:"linkedin.com/in/aarav-example",
  summary:"Commerce student who likes turning survey data into decisions. I'm looking for a marketing internship where I can work with numbers and people.",
  edu:[{q:"B.Com (Hons)",inst:"Sample College of Commerce, Ahmedabad",year:"2024 – 2027",score:"8.1 CGPA"},{q:"Class 12",board:"CBSE, Commerce",inst:"Sample Public School",year:"2024",score:"88%"}],
  exp:[{role:"Marketing Intern",org:"Sample Foods Pvt Ltd",dur:"May 2025 to Jul 2025",pts:"Ran a campus survey of 300 students and presented the findings to the brand team\nWrote 12 social media posts a month; engagement rose 18%"}],
  projects:"Budget tracker: an Excel model for a college fest with a ₹2 lakh budget\nQuick-commerce study: how 250 students choose between apps",
  por:"General Secretary, Commerce Society: led a team of 12 and ran 6 events",achievements:"First prize, inter-college debate, 2025",
  skills:"MS Excel, Canva, Public speaking, Survey design, Report writing",languages:"English, Hindi, Gujarati",interests:"Chess, Cricket"};

let cv={},opt={t:"clean",c:COLORS[0][0],about:"",headline:"",link1:"",link2:"",email:true,phone:false,city:true,marks:true,photo:false},code="",smallPhoto="";

function loadCV(){try{return JSON.parse(localStorage.getItem(CV_KEY)||"null")||{}}catch(e){return {}}}
const hasCV=c=>!!(c&&c.name&&((c.edu&&c.edu.length)||(c.exp&&c.exp.length)||c.skills||c.summary));

/* ---------- details for the page ---------- */
function build(c,o){
  const d={v:1,t:o.t,c:o.c,n:c.name||"",h:o.headline||c.headline||"",a:o.about||c.summary||"",
    ci:o.city?c.city||"":"",e:o.email?c.email||"":"",p:o.phone?c.phone||"":"",
    l:[o.link1||c.link||"",o.link2].filter(Boolean),
    ed:(c.edu||[]).filter(e=>e.q||e.inst).map(e=>[e.q||"",e.inst||"",e.year||"",o.marks?e.score||"":"",e.board||""]),
    x:(c.exp||[]).filter(x=>x.role||x.org).map(x=>[x.role||"",x.org||"",x.dur||"",lines(x.pts)]),
    pr:lines(c.projects),po:lines(c.por),ac:lines(c.achievements),ex:lines(c.exams),ce:lines(c.certs),xc:lines(c.extra),
    s:items(c.skills),la:items(c.languages),in:items(c.interests),ph:o.photo&&smallPhoto?smallPhoto:""};
  // drop empty parts so the link stays short
  Object.keys(d).forEach(k=>{const v=d[k];if(v===""||(Array.isArray(v)&&!v.length))delete d[k]});
  (d.ed||[]).forEach(e=>{while(e.length&&!e[e.length-1])e.pop()});
  return d;
}
function shrinkPhoto(src){
  return new Promise(res=>{if(!src){res("");return}const img=new Image();img.onload=()=>{const c=document.createElement("canvas");c.width=c.height=120;
    const s=Math.min(img.width,img.height);c.getContext("2d").drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,120,120);res(c.toDataURL("image/jpeg",.7))};img.onerror=()=>res("");img.src=src});
}
function base(){
  const local=!/(^|\.)prodecked\.com$/.test(location.hostname);
  return local?new URL("p.html",location.href).href:location.origin+"/p";
}

/* ---------- form ---------- */
function readForm(){
  opt.about=$("f-about").value.trim();opt.headline=$("f-headline").value.trim();
  opt.link1=$("f-link1").value.trim();opt.link2=$("f-link2").value.trim();
  ["email","phone","city","marks","photo"].forEach(k=>opt[k]=$("o-"+k).checked);
}
function fillForm(){
  $("f-about").value=opt.about||"";$("f-headline").value=opt.headline||"";
  $("f-link1").value=opt.link1||"";$("f-link2").value=opt.link2||"";
  $("f-about").placeholder=cv.summary?"From your CV: "+cv.summary.slice(0,90)+(cv.summary.length>90?"…":""):"2 or 3 sentences: who you are and what you're looking for";
  $("f-headline").placeholder=cv.headline||"e.g. BBA student · Aspiring analyst";
  $("f-link1").placeholder=cv.link||"linkedin.com/in/yourname";
  ["email","phone","city","marks","photo"].forEach(k=>$("o-"+k).checked=!!opt[k]);
  $("o-photo-row").hidden=!(cv.photo);
}

/* ---------- preview and link ---------- */
let busy=0;
async function refresh(){
  readForm();save();
  const mine=hasCV(cv);
  const d=build(mine?cv:SAMPLE_CV,mine?opt:{...opt,link1:"",link2:"",photo:false});
  const n=++busy;
  const c=await PD_Portfolio.encode(d);
  if(n!==busy)return;
  code=c;
  const frame=$("pfFrame");
  const url=new URL("p.html",location.href).href+"#"+code;
  if(frame.dataset.ready)frame.contentWindow.location.replace(url);else{frame.src=url;frame.dataset.ready="1"}
  $("exampleBadge").hidden=mine;
  const link=base()+"#"+code;
  $("linkOut").value=mine?link:"";
  const n2=link.length;
  $("linkNote").textContent=!mine?"Your link appears here once your CV has your details.":
    n2>6000?"Your link is very long ("+n2.toLocaleString("en-IN")+" characters), mostly because of the photo. Turn the photo off if the link gets cut when you share it.":
    "Your details are inside this link. ProDecked doesn't store them, so keep the link: if you change your CV, copy the new link.";
}
function fitFrame(){
  const box=$("pfBox"),frame=$("pfFrame");
  const w=$("viewPhone").getAttribute("aria-pressed")==="true"?390:1180;
  const s=Math.min(1,box.clientWidth/w);
  frame.style.width=w+"px";frame.style.height=Math.round(760/s)+"px";frame.style.transform="scale("+s+")";
  frame.style.left=Math.max(0,Math.round((box.clientWidth-w*s)/2))+"px";
  box.style.height=Math.round(760)+"px";
}

/* ---------- saving choices in this browser ---------- */
function save(){if(!hasCV(cv))return;try{localStorage.setItem(KEY,JSON.stringify(opt))}catch(e){}}
function loadSaved(){try{return JSON.parse(localStorage.getItem(KEY)||"null")}catch(e){return null}}
function say(m){const s=$("pfStatus");s.textContent=m;clearTimeout(say.t);say.t=setTimeout(()=>{if(s.textContent===m)s.textContent=""},5000)}
function needCV(){if(hasCV(cv))return false;say("Make your CV first: your portfolio is built from it.");return true}

function paintCVBox(){
  const box=$("cvBox");
  if(hasCV(cv)){
    box.className="clcv ok";
    box.innerHTML="<b>Built from your CV"+(cv.name?" ("+esc(cv.name)+")":"")+".</b> Education, internships, projects and skills all come from it. To change them, <a href=\"cv-builder.html\">edit your CV</a> and come back.";
  }else{
    box.className="clcv warn";
    box.innerHTML='<b>Make your CV first.</b> Your portfolio is built from the details in the <a href="cv-builder.html">CV Builder</a>, where you can also upload your old CV. The page on the right is an example.';
  }
}

async function downloadPage(){
  if(needCV())return;
  try{
    const [css,js]=await Promise.all([fetch("assets/portfolio.css?v=1").then(r=>r.text()),fetch("assets/portfolio-view.js?v=1").then(r=>r.text())]);
    const d=build(cv,opt);
    const data=JSON.stringify(d).replace(/</g,"\\u003c");
    const title=esc((cv.name||"Portfolio")+(d.h?" · "+d.h:""));
    const html='<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>'+title+'</title>\n<meta name="description" content="'+esc((d.a||"").slice(0,160))+'">\n<style>\n'+css+'\n</style>\n</head>\n<body>\n<div id="pf" class="pf"></div>\n<script>\n'+js.replace(/<\/script/gi,"<\\/script")+'\n</script>\n<script>PD_Portfolio.render('+data+',document.getElementById("pf"),{standalone:true});</script>\n</body>\n</html>\n';
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([html],{type:"text/html"}));
    a.download=((cv.name||"my")+"-portfolio").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+".html";
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    say("Downloaded. Open the file to check it, or put it online for your own short address (see the questions below).");
    track("portfolio","done",null,"download-"+opt.t);
  }catch(e){say("The download didn't work. Check your internet connection and try again.");track("portfolio","fail",null,"download: "+(e&&e.message||"error"))}
}

/* ---------- start ---------- */
document.addEventListener("DOMContentLoaded",async()=>{
  cv=loadCV();
  const saved=loadSaved();
  if(saved)opt={...opt,...saved};
  else if(cv.color)opt.c=cv.color;
  smallPhoto=await shrinkPhoto(cv.photo||"");

  const looks=$("looks");
  LOOKS.forEach(([id,name,desc])=>{const b=document.createElement("button");b.type="button";b.className="look look-"+id;b.dataset.t=id;
    b.innerHTML='<span class="lk-sw" aria-hidden="true"><i></i><i></i><i></i></span><span><b>'+name+"</b><small>"+desc+"</small></span>";
    b.addEventListener("click",()=>{opt.t=id;mark();refresh();track("portfolio","preset",null,id)});looks.appendChild(b)});
  const sw=$("swatches");
  COLORS.forEach(([c,n])=>{const b=document.createElement("button");b.type="button";b.className="sw";b.style.background=c;b.title=n;b.setAttribute("aria-label",n+" colour");b.dataset.c=c;
    b.addEventListener("click",()=>{opt.c=c;mark();refresh()});sw.appendChild(b)});
  function mark(){
    document.querySelectorAll(".look").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===opt.t?"true":"false"));
    document.querySelectorAll(".sw").forEach(b=>b.setAttribute("aria-pressed",b.dataset.c===opt.c?"true":"false"));
    document.querySelector(".looks").style.setProperty("--a",opt.c);
  }
  mark();fillForm();paintCVBox();

  let t=null;
  $("pfForm").addEventListener("input",()=>{clearTimeout(t);t=setTimeout(refresh,250)});
  $("pfForm").addEventListener("change",()=>{clearTimeout(t);t=setTimeout(refresh,50)});
  ["viewPhone","viewDesk"].forEach(id=>$(id).addEventListener("click",()=>{
    $("viewPhone").setAttribute("aria-pressed",id==="viewPhone"?"true":"false");$("viewDesk").setAttribute("aria-pressed",id==="viewDesk"?"true":"false");fitFrame()}));

  $("copyLink").addEventListener("click",async()=>{
    if(needCV())return;
    try{await navigator.clipboard.writeText($("linkOut").value);say("Link copied. Paste it in your LinkedIn profile, your email signature or your CV.")}
    catch(e){$("linkOut").select();say("Press Ctrl+C (or long-press and copy) to copy the link.")}
    track("portfolio","run",null,opt.t);
  });
  $("openLink").addEventListener("click",()=>{if(needCV())return;window.open($("linkOut").value,"_blank","noopener");track("portfolio","run",null,"open")});
  $("waLink").addEventListener("click",()=>{if(needCV())return;
    window.open("https://wa.me/?text="+encodeURIComponent("My portfolio: "+$("linkOut").value),"_blank","noopener");track("portfolio","share",null,"whatsapp")});
  $("dlPage").addEventListener("click",downloadPage);

  fitFrame();refresh();
  let rt=null;window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(fitFrame,120)});
  window.addEventListener("storage",async e=>{if(e.key===CV_KEY){cv=loadCV();smallPhoto=await shrinkPhoto(cv.photo||"");fillForm();paintCVBox();refresh()}});
});
})();
