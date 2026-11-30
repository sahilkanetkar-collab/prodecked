/* ProDecked — portfolio pages. Shared by the builder (portfolio.html) and the page people open (p.html).
   A portfolio's details travel inside the link itself, after the "#": the browser never sends that part
   to any server, and ProDecked stores nothing. encode() packs the details (compressed), decode() unpacks
   them, render() draws the page. Everything shown is escaped; links only open http(s) or mailto. */
(function(root){
"use strict";
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const MAX=400;   // longest text kept in any one field
const str=v=>typeof v==="string"?v.slice(0,MAX):"";
const arr=(v,n)=>Array.isArray(v)?v.slice(0,n||30):[];

/* ---------- packing into the link ---------- */
function b64u(bytes){let s="";for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function unb64u(s){s=s.replace(/-/g,"+").replace(/_/g,"/");while(s.length%4)s+="=";const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
async function pipe(bytes,stream){return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())}
async function encode(obj){
  const bytes=new TextEncoder().encode(JSON.stringify(obj));
  if(root.CompressionStream){try{return "z"+b64u(await pipe(bytes,new CompressionStream("deflate-raw")))}catch(e){}}
  return "j"+b64u(bytes);
}
async function decode(code){
  code=String(code||"").replace(/^#/,"").trim();
  if(!code)throw new Error("EMPTY");
  let bytes;
  try{bytes=unb64u(code.slice(1))}catch(e){throw new Error("BROKEN")}
  if(code[0]==="z"){
    if(!root.DecompressionStream)throw new Error("OLD_BROWSER");
    try{bytes=await pipe(bytes,new DecompressionStream("deflate-raw"))}catch(e){throw new Error("BROKEN")}
  }else if(code[0]!=="j")throw new Error("BROKEN");
  let d;try{d=JSON.parse(new TextDecoder().decode(bytes))}catch(e){throw new Error("BROKEN")}
  if(!d||typeof d!=="object"||!d.n)throw new Error("BROKEN");
  return d;
}

/* ---------- safe links ---------- */
function href(u){
  u=String(u||"").trim();if(!u)return "";
  if(/^mailto:[^\s"'<>]+$/i.test(u))return u;
  if(/^https?:\/\/[^\s"'<>]+$/i.test(u))return u;
  if(/^[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(u))return "https://"+u;
  return "";
}
function linkLabel(u){
  const h=u.replace(/^https?:\/\//i,"").replace(/^www\./i,"");
  if(/^linkedin\.com/i.test(h))return "LinkedIn";
  if(/^github\.com/i.test(h))return "GitHub";
  if(/^behance\.net/i.test(h))return "Behance";
  if(/^(instagram\.com|instagr\.am)/i.test(h))return "Instagram";
  if(/^(x|twitter)\.com/i.test(h))return "X";
  if(/^medium\.com/i.test(h))return "Medium";
  if(/^youtube\.com|^youtu\.be/i.test(h))return "YouTube";
  return h.split("/")[0];
}
const COLOR=c=>/^#[0-9a-f]{6}$/i.test(c||"")?c:"#1f6b61";
const PHOTO=p=>/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p||"")&&p.length<40000?p:"";

/* ---------- drawing the page ---------- */
function render(d,el,opts){
  opts=opts||{};
  const t=["clean","bold","dark"].includes(d.t)?d.t:"clean";
  const name=str(d.n),photo=PHOTO(d.ph);
  const links=[];
  if(str(d.e))links.push('<a class="pf-btn pf-main" href="mailto:'+esc(str(d.e))+'">Email me</a>');
  arr(d.l,4).map(str).forEach(u=>{const h=href(u);if(h)links.push('<a class="pf-btn" href="'+esc(h)+'" target="_blank" rel="noopener nofollow">'+esc(linkLabel(h))+"</a>")});
  if(str(d.p))links.push('<a class="pf-btn" href="tel:'+esc(str(d.p).replace(/[^\d+]/g,""))+'">'+esc(str(d.p))+"</a>");
  const sec=(id,title,body)=>body?'<section class="pf-sec" id="'+id+'"><h2>'+esc(title)+"</h2>"+body+"</section>":"";
  const list=a=>{a=arr(a).map(str).filter(Boolean);return a.length?'<ul class="pf-list">'+a.map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul>":""};
  const chips=a=>{a=arr(a,40).map(str).filter(Boolean);return a.length?'<ul class="pf-chips">'+a.map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul>":""};

  const exp=arr(d.x,8).map(x=>{x=arr(x,4);const pts=arr(x[3],8).map(str).filter(Boolean);
    return '<article class="pf-card"><div class="pf-card-h"><div><h3>'+esc(str(x[0])||str(x[1]))+"</h3>"+(x[0]&&x[1]?'<p class="pf-org">'+esc(str(x[1]))+"</p>":"")+"</div>"+
      (str(x[2])?'<span class="pf-when">'+esc(str(x[2]))+"</span>":"")+"</div>"+(pts.length?'<ul class="pf-list">'+pts.map(p=>"<li>"+esc(p)+"</li>").join("")+"</ul>":"")+"</article>"}).join("");
  const projects=arr(d.pr,10).map(str).filter(Boolean).map(p=>{const m=p.match(/^([^:–—]{3,60})[:–—]\s+(.+)$/);
    return '<article class="pf-card pf-proj">'+(m?"<h3>"+esc(m[1])+"</h3><p>"+esc(m[2].charAt(0).toUpperCase()+m[2].slice(1))+"</p>":"<p>"+esc(p)+"</p>")+"</article>"}).join("");
  const edu=arr(d.ed,8).map(e=>{e=arr(e,5).map(str);
    const right=[e[2],e[3]].filter(Boolean).map(esc).join(" · ");
    return '<div class="pf-edu"><div><h3>'+esc(e[0])+"</h3>"+(e[1]||e[4]?'<p class="pf-org">'+[e[1],e[4]].filter(Boolean).map(esc).join(", ")+"</p>":"")+"</div>"+(right?'<span class="pf-when">'+right+"</span>":"")+"</div>"}).join("");
  const wins=list([].concat(arr(d.ac),arr(d.ex),arr(d.ce)));
  const beyond=list(arr(d.xc))+(arr(d.in).length?'<p class="pf-note">Interests: '+esc(arr(d.in).map(str).filter(Boolean).join(", "))+"</p>":"");
  const skills=chips(d.s)+(arr(d.la).length?'<p class="pf-note">Languages: '+esc(arr(d.la).map(str).filter(Boolean).join(", "))+"</p>":"");
  const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("");

  el.className="pf pf-"+t;
  el.style.setProperty("--a",COLOR(d.c));
  el.innerHTML=
    '<header class="pf-hero"><div class="pf-wrap pf-hero-in">'+
      (photo?'<img class="pf-photo" alt="" src="'+photo+'">':'<span class="pf-photo pf-ini" aria-hidden="true">'+esc(initials)+"</span>")+
      '<div class="pf-id"><h1>'+esc(name)+"</h1>"+(str(d.h)?'<p class="pf-hl">'+esc(str(d.h))+"</p>":"")+
      (str(d.ci)?'<p class="pf-city">'+esc(str(d.ci))+"</p>":"")+
      (links.length?'<nav class="pf-links" aria-label="Contact">'+links.join("")+"</nav>":"")+"</div></div></header>"+
    '<main class="pf-wrap pf-body">'+
      sec("about","About me",str(d.a)?'<p class="pf-about">'+esc(str(d.a))+"</p>":"")+
      sec("work","Work and internships",exp)+
      sec("projects","Projects",projects?'<div class="pf-grid">'+projects+"</div>":"")+
      sec("leadership","Leadership",list(d.po))+
      sec("education","Education",edu)+
      sec("skills","Skills",skills)+
      sec("wins","Achievements and certificates",wins)+
      sec("beyond","Beyond the classroom",beyond)+
    "</main>"+
    '<footer class="pf-foot"><div class="pf-wrap">'+(opts.standalone?"Made with ProDecked's free portfolio maker":
      'Made with <a href="/portfolio">ProDecked</a>, a free portfolio maker for students. <a href="/portfolio">Make yours</a>. ProDecked doesn\'t store or check what\'s on this page.')+"</div></footer>";
}

/* ---------- the page people open: p.html#... ---------- */
const MSG={EMPTY:"This link has no portfolio in it.",BROKEN:"This portfolio link is incomplete. It may have been cut off when it was copied: ask for the full link again.",
  OLD_BROWSER:"Your browser is too old to open this page. Try Chrome, Safari or Firefox."};
async function boot(first){
  const el=document.getElementById("pf");
  try{
    const d=await decode(location.hash);
    render(d,el);
    document.title=str(d.n)+(str(d.h)?" · "+str(d.h):"")+" · Portfolio";
  }catch(e){
    el.className="pf pf-clean pf-err";
    el.innerHTML='<main class="pf-wrap pf-body"><section class="pf-sec"><h1>Portfolio not found</h1><p class="pf-about">'+esc(MSG[e.message]||MSG.BROKEN)+'</p><p><a class="pf-btn pf-main" href="/portfolio">Make your own portfolio, free</a></p></section></main>';
    document.title="Portfolio · ProDecked";
  }
  if(first)window.scrollTo(0,0);
}

root.PD_Portfolio={encode,decode,render,href};
if(typeof document!=="undefined"&&document.documentElement.dataset.viewer==="1"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>boot(true));else boot(true);
  window.addEventListener("hashchange",()=>boot(false));
}
})(typeof window!=="undefined"?window:globalThis);
