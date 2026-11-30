/* ProDecked — CV import.
   Reads an old CV (PDF, Word .docx or plain text) inside the browser and sorts its text into the
   CV Builder's fields with simple rules. Nothing is uploaded and no AI service is used.
   Two parts:
     read(file)  -> Promise of lines [{t, size, x, page}]   (browser only)
     parse(lines) -> {data, filled, leftover}                (pure; also runs in Node for tests) */
(function(root){
"use strict";

/* =========================================================================
   1. Reading files
   ========================================================================= */
const PDFJS_SRC="assets/pdfjs/pdf.min.js",PDFJS_WORKER="assets/pdfjs/pdf.worker.min.js",JSZIP_SRC="assets/jszip.min.js";
const scripts={};
function loadScript(src,name){
  if(root[name])return Promise.resolve(root[name]);
  if(!scripts[src])scripts[src]=new Promise((res,rej)=>{const s=document.createElement("script");s.src=src;
    s.onload=()=>res(root[name]);s.onerror=()=>{delete scripts[src];rej(new Error("NETWORK"))};document.head.appendChild(s)});
  return scripts[src];
}
function bytes(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(new Uint8Array(fr.result));fr.onerror=()=>rej(new Error("READ"));fr.readAsArrayBuffer(file)})}

function kindOf(file,b){
  const n=(file.name||"").toLowerCase();
  if(b[0]===0x25&&b[1]===0x50&&b[2]===0x44&&b[3]===0x46)return "pdf";            // %PDF
  if(b[0]===0x50&&b[1]===0x4b)return /\.(pptx|xlsx)$/.test(n)?"other":"docx";       // zip
  if(b[0]===0xd0&&b[1]===0xcf)return "doc";                                          // old Word
  if(b[0]===0x7b&&b[1]===0x5c&&b[2]===0x72&&b[3]===0x74)return "rtf";               // {\rt
  if(/^image\//.test(file.type)||/\.(jpe?g|png|heic|webp|gif)$/.test(n))return "image";
  if(/\.(txt|md)$/.test(n)||file.type==="text/plain")return "txt";
  return "other";
}

async function read(file){
  if(file.size>15*1024*1024)throw new Error("TOO_BIG");
  const b=await bytes(file);
  const kind=kindOf(file,b);
  let lines;
  if(kind==="pdf")lines=await readPDF(b);
  else if(kind==="docx")lines=await readDOCX(b);
  else if(kind==="txt")lines=new TextDecoder().decode(b).split(/\r?\n/).map(t=>({t,size:0,x:0,page:1}));
  else throw new Error(kind==="doc"?"OLD_DOC":kind==="image"?"IMAGE":kind==="rtf"?"RTF":"UNKNOWN");
  lines=lines.map(l=>({...l,t:clean(l.t)})).filter(l=>l.t);
  const chars=lines.reduce((n,l)=>n+l.t.replace(/\s/g,"").length,0);
  if(chars<60)throw new Error(kind==="pdf"?"SCANNED":"EMPTY");
  return {kind,lines};
}

/* ---- PDF: rebuild lines from positioned text, one column at a time ---- */
async function readPDF(b){
  const lib=await loadScript(PDFJS_SRC,"pdfjsLib");
  lib.GlobalWorkerOptions.workerSrc=PDFJS_WORKER;
  let doc;
  try{doc=await lib.getDocument({data:b,isEvalSupported:false,disableFontFace:true,useSystemFonts:false}).promise}
  catch(e){throw new Error(e&&e.name==="PasswordException"?"PASSWORD":"BAD_PDF")}
  const out=[];
  const pages=Math.min(doc.numPages,6);
  for(let p=1;p<=pages;p++){
    const page=await doc.getPage(p);
    const vp=page.getViewport({scale:1});
    const tc=await page.getTextContent();
    const items=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>{
      const size=Math.hypot(i.transform[2],i.transform[3])||i.height||10;
      return {s:i.str,x:i.transform[4],y:i.transform[5],w:i.width||i.str.length*size*.5,size};
    });
    pdfLines(items,vp.width).forEach(l=>out.push({...l,page:p}));
  }
  return out;
}
function pdfLines(items,W){
  if(!items.length)return [];
  const cover=new Array(Math.ceil(W)+2).fill(0);
  items.forEach(i=>{for(let x=Math.max(0,Math.floor(i.x));x<=Math.min(W,Math.ceil(i.x+i.w));x++)cover[x]++});
  // the widest empty vertical band between lo and hi (a gap between columns)
  const minX=Math.min(...items.map(i=>i.x)),maxX=Math.max(...items.map(i=>i.x+i.w));
  const band=(lo,hi,min)=>{lo=Math.max(lo,minX+2);hi=Math.min(hi,maxX-2);let best=null;for(let x=Math.floor(lo),run=0;x<=Math.ceil(hi);x++){if(cover[x]<=2){run++;if(run>=min&&(!best||run>best.w))best={x:x-run+1,w:run}}else run=0}return best};
  const chars=a=>a.reduce((n,i)=>n+i.s.length,0);
  const split=b=>{const mid=b.x+b.w/2;return {mid,L:items.filter(i=>i.x+i.w<=mid),R:items.filter(i=>i.x>=mid),C:items.filter(i=>i.x<mid&&i.x+i.w>mid)}};
  const maxSize=a=>Math.max(0,...a.filter(i=>i.s.replace(/[^A-Za-z]/g,"").length>=4).map(i=>i.size));   // ignores an initials badge
  // 1. two real columns (sidebar or side panel): read the column with the name first, then the other
  const b=band(W*.2,W*.8,12);
  if(b){
    const {L,R,C}=split(b);
    if(L.length>=5&&R.length>=5&&chars(L)>chars(items)*.15&&chars(R)>chars(items)*.15){
      const colTop=Math.max(...L.concat(R).map(i=>i.y));
      const cols=maxSize(R)>maxSize(L)?[R,L]:[L,R];
      return [C.filter(i=>i.y>=colTop),...cols,C.filter(i=>i.y<colTop)].filter(g=>g.length).flatMap(g=>rowsOf(g));
    }
  }
  // 2. headings sitting in the left margin, beside their content
  const m=band(W*.08,W*.4,4);
  if(m){
    const {L,R,C}=split(m);
    const lr=rowsOf(L);
    if(lr.length>=3&&lr.every(r=>r.t.split(/\s+/).length<=4&&!/\d{3}/.test(r.t))&&chars(L)<chars(items)*.2){
      const heads=[];
      lr.forEach(r=>{const h=heads[heads.length-1];if(h&&h.y-r.y<Math.max(h.size,r.size)*1.7&&h.n<3){h.t+=" "+r.t;h.y2=r.y;h.n++}else heads.push({...r,n:1})});
      const body=rowsOf(R.concat(C));
      return heads.map(h=>({...h,side:0})).concat(body.map(r=>({...r,side:1}))).sort((a,b)=>Math.abs(b.y-a.y)<2?a.side-b.side:b.y-a.y)
        .map(({t,size,x})=>({t,size,x}));
    }
  }
  return rowsOf(items);
}
function rowsOf(g){
  g=g.slice().sort((a,b)=>b.y-a.y||a.x-b.x);
  const rows=[];
  g.forEach(i=>{const r=rows.find(r=>Math.abs(r.y-i.y)<Math.max(2,Math.min(r.size,i.size)*.5));if(r){r.items.push(i);r.size=Math.max(r.size,i.size)}else rows.push({y:i.y,size:i.size,items:[i]})});
  return rows.sort((a,b)=>b.y-a.y).map(r=>{
    r.items.sort((a,b)=>a.x-b.x);
    let t="",end=null;
    r.items.forEach(i=>{
      if(end!=null){const gap=i.x-end;if(gap>r.size*2.2)t+="\t";else if(gap>r.size*.9&&!/\s$/.test(t))t+=" · ";else if(gap>r.size*.12&&!/\s$/.test(t)&&!/^\s/.test(i.s))t+=" "}
      t+=i.s;end=i.x+i.w;
    });
    return {t,size:Math.round(r.size*10)/10,x:Math.round(r.items[0].x),y:r.y};
  });
}

/* ---- Word .docx: paragraphs, table rows (cells joined by tabs) and text boxes ---- */
async function readDOCX(b){
  const JSZip=await loadScript(JSZIP_SRC,"JSZip");
  let zip;try{zip=await JSZip.loadAsync(b)}catch(e){throw new Error("BAD_DOCX")}
  const f=zip.file("word/document.xml");if(!f)throw new Error("BAD_DOCX");
  const xml=new DOMParser().parseFromString(await f.async("string"),"application/xml");
  const body=xml.getElementsByTagName("w:body")[0];if(!body)throw new Error("BAD_DOCX");
  const out=[],boxes=[];
  const runText=(p,acc)=>{
    for(const n of p.childNodes){
      const nm=n.nodeName;
      if(nm==="w:t")acc.t+=n.textContent;
      else if(nm==="w:tab")acc.t+="\t";
      else if(nm==="w:br"||nm==="w:cr")acc.t+="\n";
      else if(nm==="w:sz"){const v=+n.getAttribute("w:val");if(v)acc.size=Math.max(acc.size,v/2)}
      else if(nm==="w:txbxContent"){boxes.push(n);continue}
      else if(nm==="mc:Fallback"||nm==="w:del"||nm==="w:instrText")continue;
      else if(n.childNodes&&n.childNodes.length)runText(n,acc);
    }
  };
  const para=p=>{
    const acc={t:"",size:0};runText(p,acc);
    const pr=p.getElementsByTagName("w:pPr")[0];
    if(pr){
      if(pr.getElementsByTagName("w:numPr").length&&acc.t.trim())acc.t="• "+acc.t;
      const st=pr.getElementsByTagName("w:pStyle")[0];const sv=st?st.getAttribute("w:val")||"":"";
      if(/^title$/i.test(sv))acc.size=Math.max(acc.size,28);
      else if(/heading/i.test(sv))acc.size=Math.max(acc.size,14);
      else if(/list/i.test(sv)&&acc.t.trim()&&!/^•/.test(acc.t))acc.t="• "+acc.t;
    }
    acc.t.split("\n").forEach(t=>out.push({t,size:acc.size,x:0,page:1}));
  };
  const walk=node=>{
    for(const n of node.childNodes){
      if(n.nodeName==="w:p")para(n);
      else if(n.nodeName==="w:tbl"){
        for(const tr of [...n.childNodes].filter(c=>c.nodeName==="w:tr")){
          const cells=[...tr.childNodes].filter(c=>c.nodeName==="w:tc").map(tc=>{
            const start=out.length;walk(tc);const got=out.splice(start);
            return {lines:got.filter(l=>l.t.trim()),size:Math.max(0,...got.map(l=>l.size))};
          });
          // a row of short single-line cells is a table row (e.g. marks table); otherwise keep each cell's lines
          const simple=cells.length>1&&cells.every(c=>c.lines.length<=1);
          if(simple){const t=cells.map(c=>c.lines.length?c.lines[0].t:"").join("\t").replace(/^\t+|\t+$/g,"");if(t.trim())out.push({t,size:Math.max(...cells.map(c=>c.size)),x:0,page:1})}
          else cells.forEach(c=>c.lines.forEach(l=>out.push(l)));
        }
      }
      else if(n.nodeName!=="w:sectPr"&&n.childNodes&&n.childNodes.length)walk(n);
    }
  };
  walk(body);
  while(boxes.length){const bx=boxes.shift();walk(bx)}
  return out;
}

/* =========================================================================
   2. Sorting text into CV fields
   ========================================================================= */
function unspace(t){
  // "P R O F I L E" or "C E RT I F I C AT E S" (letter-spaced headings) -> "PROFILE"
  return t.split("\t").map(p=>{const w=p.trim().split(/ +/);return w.length>=4&&w.every(x=>x.length<=2)&&w.filter(x=>x.length===1).length>=w.length*.6?w.join(""):p}).join("\t");
}
function clean(t){
  return unspace(String(t||"")).replace(/[   ]/g," ").replace(/[​-‍﻿]/g,"")
    .replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/ {2,}/g," ").replace(/ *\t */g,"\t").replace(/\t{2,}/g,"\t").trim();
}
const BULLET=/^\s*(?:[•●▪■◦○◆◇►▶➢➤➣➔→✓✔❖⦿∙·*\-–—»§-•]|o(?=\s)|\(?[0-9]{1,2}[.)]|\(?[a-h]\))\s*/;
const isBullet=t=>BULLET.test(t)&&!/^\s*[-–—]\s*\d{4}/.test(t);
const unbullet=t=>t.replace(BULLET,"").trim();
const norm=t=>unbullet(t).toLowerCase().replace(/[:：\-–—_|.]+\s*$/,"").replace(/^[^a-z0-9]+/,"").replace(/\s+/g," ").trim();

const HEADS=[
 ["summary",/^(profile|summary|professional summary|career summary|profile summary|summary of profile|about( me)?|career objective|objective|objectives|personal profile|introduction|personal statement|professional profile|career profile)$/],
 ["edu",/^(education(al)?( background| qualifications?| details| profile)?|academics?( qualifications?| details| background| profile| record| credentials)?|academic qualifications?|qualifications?|scholastic (record|profile)|educational qualifications?|education (and|&) qualifications?)$/],
 ["exp",/^((work|professional|relevant|internship|industry|job|corporate)\s*experiences?|experiences?|internships?|employment( history| details)?|work history|career history|internships? (and|&) (work )?experiences?|(work )?experiences? (and|&) internships?|work (and|&) internships?|internships? (and|&) trainings?|trainings? (and|&) internships?|industrial training|summer internships?)$/],
 ["por",/^(positions? of responsibilit(y|ies)|leadership( experience| roles| positions| and responsibilities)?|responsibilities( held)?|por|positions? held|leadership (and|&) (activities|initiatives|involvement)|leadership (and|&) extra[- ]?curricular( activities)?)$/],
 ["projects",/^((academic |key |personal |major |live |summer |research |college |course )?projects?( undertaken| work| (and|&) research)?)$/],
 ["achievements",/^(achievements?|awards?( (and|&) (honou?rs|achievements|recognitions?|certifications?))?|honou?rs( (and|&) (awards|achievements))?|accomplishments|scholastic achievements|academic achievements|academic (and|&) other achievements|recognitions?|key achievements|achievements (and|&) (awards|honou?rs)|awards (and|&) scholarships|scholarships( (and|&) awards)?)$/],
 ["extra",/^(extra[- ]?curricular( activities| achievements| involvement| engagements)?|co[- ]?curricular( activities| achievements)?|activities|other activities|volunteer(ing| work| experience)?|social (work|service)|sports( (and|&) games)?|community service|extra[- ]?curricular (and|&) co[- ]?curricular( activities)?|co[- ]?curricular (and|&) extra[- ]?curricular( activities)?)$/],
 ["skills",/^((key |technical |core |professional |it |computer |soft |relevant |software |hard )?skills?( set| (and|&) (abilities|competencies|tools|expertise))?|skillset|core competencies|competencies|technical proficiency|computer (knowledge|skills|proficiency)|it (knowledge|skills)|technical knowledge|software known|proficiency|software (skills|proficiency)|computer proficiency|areas of expertise|key strengths|strengths|tools( (and|&) technologies)?)$/],
 ["exams",/^((entrance|competitive|aptitude) (exam(ination)?s?|tests?)( scores?| (and|&) scores?)?|test scores?|exam scores?|standardi[sz]ed tests?( scores?)?|entrance scores?)$/],
 ["certs",/^(certifications?|certificates?|(online )?courses?( (and|&) certifications?)?|certifications? (and|&) (courses|trainings?|workshops)|online courses|trainings?|workshops( (and|&) seminars)?|professional development|licen[cs]es (and|&) certifications|additional courses)$/],
 ["languages",/^(languages?( known| proficiency| spoken)?|linguistic (skills|proficiency))$/],
 ["interests",/^(interests|hobbies( (and|&) interests)?|interests (and|&) hobbies|personal interests|areas of interest)$/],
 ["contact",/^(contact( details| information| info| me)?|get in touch)$/],
 ["personal",/^(personal (details|information|data|particulars)|other details|additional information)$/],
 ["drop",/^(declaration|references?|referees|signature|place|date|curriculum vitae|resume|résumé|bio[- ]?data|cv)$/]
];
const HEADS_NS=HEADS.map(([k,re])=>[k,new RegExp(re.source.replace(/ /g," ?").replace(/\\s\*/g,"\\s*"))]);
function headingOf(t){
  const u=unbullet(t);
  if(/^[a-z]/.test(u)||/[.,;]$/.test(u.trim()))return null;     // "skills." at the end of a sentence is not a heading
  const n=norm(t);
  if(!n||n.split(" ").length>7||/\d{3}/.test(n))return null;
  for(const [k,re] of HEADS)if(re.test(n))return k;
  if(!/ /.test(n)&&n.length>=6)for(const [k,re] of HEADS_NS)if(re.test(n))return k;   // letter-spaced heading, spaces lost
  return null;
}

const EMAIL=/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE=/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d[\d\s-]{6,12}\d/;
const LINK=/\b(?:https?:\/\/\S+|www\.\S+|(?:[a-z]{2,3}\.)?linkedin\.com\/\S+|github\.com\/\S+|behance\.net\/\S+|[a-z0-9-]+\.(?:me|io|dev|site|in)\b(?:\/\S*)?)/i;
const STATES="andhra pradesh|arunachal pradesh|assam|bihar|chhattisgarh|goa|gujarat|haryana|himachal pradesh|jharkhand|karnataka|kerala|madhya pradesh|maharashtra|manipur|meghalaya|mizoram|nagaland|odisha|orissa|punjab|rajasthan|sikkim|tamil nadu|telangana|tripura|uttar pradesh|uttarakhand|west bengal|delhi ncr|jammu and kashmir|india|uae|usa";
const CITIES=/\b(ahmedabad|gandhinagar|vadodara|baroda|surat|rajkot|bhavnagar|anand|mumbai|bombay|navi mumbai|thane|pune|nagpur|nashik|delhi|new delhi|noida|gurugram|gurgaon|faridabad|ghaziabad|bengaluru|bangalore|mysuru|mysore|chennai|coimbatore|hyderabad|secunderabad|kolkata|calcutta|jaipur|udaipur|jodhpur|indore|bhopal|lucknow|kanpur|varanasi|prayagraj|allahabad|patna|ranchi|bhubaneswar|chandigarh|ludhiana|amritsar|dehradun|kochi|cochin|thiruvananthapuram|trivandrum|visakhapatnam|vijayawada|guwahati|raipur|goa|panaji|mangaluru|mangalore|jamnagar|mehsana|dubai)\b/i;
const MONTH="(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE="(?:"+MONTH+"\\.?,?\\s*'?(?:(?:19|20)\\d\\d|\\d\\d)|\\d{1,2}[\\/.-](?:19|20)\\d\\d|(?:summer|winter)\\s+(?:19|20)\\d\\d|(?:19|20)\\d\\d)";
const RANGE=new RegExp("\\(?\\s*"+DATE+"(?:\\s*(?:-|–|—|to|till|until)\\s*(?:"+DATE+"|present|current|now|till date|today|ongoing|date|pursuing))?\\s*\\)?","i");
const DURATION=/\(\s*\d+(?:\.\d+)?\s*(?:months?|weeks?|days?|years?|yrs?|mos?)\s*\)|\b\d+(?:\.\d+)?\s*(?:months?|weeks?)\b/i;
const YEAR=/\b(?:19[5-9]\d|20[0-4]\d)\b/g;

const QUAL=/(\b(?:class|std\.?|standard|grade)\s*[-:]?\s*(?:x|xii|ix|xi|10|12|10th|12th)\b|\b(?:10th|12th)\b|\bs\.?\s?s\.?\s?c\b|\bh\.?\s?s\.?\s?c\b|\bs\.?s\.?l\.?c\b|\bhigher secondary\b|\bsenior secondary\b|\bsecondary\b|\bmatric(?:ulation)?\b|\bintermediate\b|\bb\.?\s?(?:com|sc|tech|e|a|ba|ed|arch|pharm|des|voc|lib)\b\.?|\bbba\b|\bbca\b|\bbms\b|\bbbm\b|\bbaf\b|\bbbi\b|\bm\.?\s?(?:com|sc|tech|a|ba|ca|ed|phil)\b\.?|\bmba\b|\bpgdm\b|\bpgdbm\b|\bpgp\b|\bph\.?\s?d\b|\bdiploma\b|\bbachelor(?:'?s)?\b|\bmaster(?:'?s)?\b|\b(?:post[- ]?)?graduation\b|\bipm\b|\bllb\b|\bllm\b|\bca\s+(?:inter(?:mediate)?|foundation|final)\b|\bcfa\b|\bdual degree\b|\bintegrated\b)/i;
const QUAL_CS=/\b(X|XII|IX|XI)(?:\s*(?:th|std|standard|class|grade))?\b/;
const INST=/\b(school|college|institute|institution|vidyalaya|vidyalay|vidyapith|vidyapeeth|academy|mahavidyalaya|niketan|convent|polytechnic|iim|iit|nit|iiit|nmims|bits|xavier'?s|christ|symbiosis|vidya|mandir|high school|public school|university|campus)\b/i;
const BOARD=/\b(CBSE|ICSE|ISC|IB|IGCSE|NIOS|GSEB|GSHSEB|MSBSHSE|HSC board|SSC board|state board|[A-Z][a-z]+ state board|[A-Z][A-Za-z]+ board|board of [A-Za-z ]+|cambridge|central board[A-Za-z ]*)\b/i;
const STREAM=/\b(science|commerce|arts|humanities|pcm|pcb|pcmb|pcmc|general)\b(?:\s*(?:stream|\(\w+\)))?/i;
const SCORE=new RegExp([
  "(?:cgpa|cpi|gpa|sgpa|ogpa) ?[:\\-–]? ?\\d{1,2}(?:\\.\\d{1,2})?(?: ?\\/ ?10(?:\\.0)?)?",
  "(?<![\\d.])\\d{1,2}(?:\\.\\d{1,2})? ?(?:\\/ ?10(?:\\.0)? ?)?(?:cgpa|cpi|gpa|sgpa|ogpa)",
  "(?:percentage|marks|score|aggregate|result) ?[:\\-–]? ?\\d{1,3}(?:\\.\\d{1,2})? ?%?",
  "(?<![\\d.])\\d{1,3}(?:\\.\\d{1,2})? ?(?:%|per ?cent|percent)",
  "(?<![\\d.])\\d{1,2}\\.\\d{1,2} ?\\/ ?10(?:\\.0)?"
].join("|"),"i");
const ROLE=/\b(intern(?:ship)?|trainee|analyst|associate|manager|executive|engineer|developer|consultant|assistant|coordinator|co-ordinator|volunteer|lead|head|member|officer|representative|designer|writer|editor|tutor|teacher|teaching|founder|co-founder|president|vice[- ]president|secretary|captain|researcher|research|specialist|apprentice|fellow|ambassador|director|instructor|mentor|faculty|cashier|sales|marketing|operations|freelance|freelancer|content|campus)\b/i;
const ORG=/\b(pvt|private|ltd|limited|inc|llp|llc|corp|corporation|company|co\.|technologies|technology|tech|solutions|bank|foundation|ngo|group|labs?|industries|enterprises|services|consultancy|consultants|trust|society|agency|studio|media|ventures|startup|motors|systems|software|infotech|global|international|hospital|school|college|university|institute|club|council|committee|cell|association|organi[sz]ation)\b/i;
const EXAMS=/\b(CAT|XAT|GMAT|GRE|SNAP|NMAT|CMAT|IPMAT|JIPMAT|CUET(?:[- ]UG)?|JEE(?: Main| Mains| Advanced)?|NEET|CLAT|AILET|SAT|TOEFL|IELTS|NPAT|GATE|UGAT|BITSAT|NIFT|NCHMCT|MAH[- ]?CET|MHT[- ]?CET|GUJCET|KCET|COMEDK|DU JAT|IIMB? ?UGAT)\b/;
const EXAM_SCORE=/percentile|%ile|\bscore|\brank|\bAIR\b|marks|band|\d{2,3}(?:\.\d+)?\s*%|\/\s*\d{3,4}/i;
const SPOKEN=/\b(english|hindi|gujarati|marathi|tamil|telugu|kannada|malayalam|bengali|bangla|punjabi|urdu|odia|oriya|assamese|sanskrit|konkani|sindhi|kashmiri|french|german|spanish|japanese|mandarin|chinese|korean|arabic|italian|russian|portuguese)\b/i;
const LABEL=/^([A-Za-z][A-Za-z .'’()\/&-]{1,30}?)\s*[:：]\s*(.*)$/;
const DROP_LABEL=/^(date of birth|d\.?o\.?b|birth ?date|born|age|gender|sex|nationality|religion|caste|category|marital status|father'?s? name|mother'?s? name|husband'?s? name|blood group|passport( no\.?| number)?|aadhaa?r|pan( no\.?)?|height|weight|place|date|signature|permanent address|correspondence address)$/i;

const titleCase=s=>s.toLowerCase().replace(/(^|[\s.'-])([a-z])/g,(m,a,b)=>a+b.toUpperCase());
const words=s=>s.split(/\s+/).filter(Boolean).length;
const tidy=s=>String(s||"").replace(/\t+/g,", ").replace(/\s*[,;|]\s*(?=[,;|]|$)/g,"").replace(/^[\s,;|:\-–—]+|[\s,;|:\-–—]+$/g,"").replace(/\(\s*\)/g,"").replace(/\s{2,}/g," ").trim();
const uniq=a=>{const seen=new Set();return a.filter(x=>{const k=x.toLowerCase();if(!x||seen.has(k))return false;seen.add(k);return true})};

function parse(rawLines){
  const L=rawLines.map(l=>typeof l==="string"?{t:clean(l),size:0,x:0,page:1}:{size:0,x:0,page:1,...l,t:clean(l.t)}).filter(l=>l.t);
  const d={name:"",headline:"",email:"",phone:"",city:"",link:"",summary:"",por:"",projects:"",achievements:"",extra:"",exams:"",certs:"",skills:"",languages:"",interests:"",edu:[],exp:[]};
  const leftover=[];const notUsed=[];
  const extraList={skills:[],languages:[],interests:[],exams:[]};

  /* body text size: the most common size, used to spot headings and the name */
  const sizes={};L.forEach(l=>{if(l.size)sizes[l.size]=(sizes[l.size]||0)+l.t.length});
  const body=+Object.keys(sizes).sort((a,b)=>sizes[b]-sizes[a])[0]||0;

  /* ---- split into sections ---- */
  const secs=[{k:"header",lines:[]}];
  const knownHeadSizes=[];
  let multi=null;   // two headings side by side ("SKILLS    ENTRANCE EXAMS"): their content lines are split by the same gap
  L.forEach(l=>{
    const tabs=l.t.split("\t");
    if(tabs.length>1){
      const ks=tabs.map(headingOf);
      if(ks.every(Boolean)){multi=ks.map((k,i)=>{const s={k,title:tabs[i],lines:[]};secs.push(s);return s});multi.x=l.x;knownHeadSizes.push(l.size);return}
      if(multi&&tabs.length<=multi.length){tabs.forEach((p,i)=>{if(p.trim())multi[i].lines.push({...l,t:p})});return}
    }
    // a wrapped line under side-by-side headings: left or right column by where it starts
    if(multi&&!headingOf(l.t)){(l.x>multi.x+120?multi[multi.length-1]:multi[0]).lines.push(l);return}
    multi=null;
    let k=headingOf(l.t);
    if(k){knownHeadSizes.push(l.size);secs.push({k,title:unbullet(l.t),lines:[]});return}
    // "Skills: Excel, Word" written on one line
    const m=l.t.match(LABEL);
    if(m){const hk=headingOf(m[1]);if(hk&&hk!=="drop"&&hk!=="contact"&&hk!=="personal"&&m[2].trim()){
      const kk=hk==="languages"&&!SPOKEN.test(m[2])?"skills":hk;   // "Languages: Python, Java" are programming skills
      if(["skills","languages","interests","exams"].includes(kk)){extraList[kk].push(m[2]);return}
      secs.push({k:hk,title:m[1],lines:[{...l,t:m[2]}],oneShot:true});return}}
    secs[secs.length-1].lines.push(l);
  });
  // after a one-line section, following lines go back to the section before it
  for(let i=1;i<secs.length;i++)if(secs[i].oneShot&&secs[i].lines.length>1){
    const rest=secs[i].lines.splice(1);let j=i-1;while(j>0&&secs[j].oneShot)j--;secs[j].lines.push(...rest);
  }
  // unknown headings: a short line set like the known headings (bigger than body text), with no digits
  if(knownHeadSizes.length&&body){
    const hs=Math.min(...knownHeadSizes.filter(Boolean).concat([999]));
    if(hs<999&&hs>body+.4){
      for(let i=0;i<secs.length;i++){const s=secs[i];if(s.k==="header")continue;
        for(let j=0;j<s.lines.length;j++){const l=s.lines[j];
          if(l.size>=hs-.2&&words(l.t)<=5&&!/\d/.test(l.t)&&!isBullet(l.t)&&!EMAIL.test(l.t)){
            const rest=s.lines.splice(j);rest.shift();secs.splice(i+1,0,{k:"other",title:l.t,lines:rest});break}}}
    }
  }

  /* ---- labelled lines anywhere: Email:, Phone:, Languages known:, Date of birth: ... ---- */
  secs.forEach(s=>{s.lines=s.lines.filter(l=>{
    const m=l.t.match(LABEL);if(!m)return true;
    const lab=m[1].trim().toLowerCase(),val=m[2].trim();
    if(/^(e-?mail( id| address)?|mail)$/.test(lab)){const e=val.match(EMAIL);if(e&&!d.email)d.email=e[0];return false}
    if(/^(phone|mobile|mob\.?|cell|contact( no\.?| number)?|tel(ephone)?|ph\.?|whatsapp|phone no\.?|mobile no\.?)$/.test(lab)){const p=val.match(PHONE);if(p&&!d.phone)d.phone=fmtPhone(p[0]);return false}
    if(/^(linkedin|website|portfolio|github|blog|web)$/.test(lab)){if(val&&!d.link)d.link=val.replace(/^https?:\/\//,"").replace(/\/$/,"");return false}
    if(/^(address|location|city|current location|residence|current address|present address|hometown|based in)$/.test(lab)){if(!d.city)d.city=cityFrom(val);return false}
    if(/^(name|full name|candidate name)$/.test(lab)){if(val&&!d.name)d.name=fixName(val);return false}
    if(/^(languages?( known| spoken)?|linguistic proficiency)$/.test(lab)){extraList[SPOKEN.test(val)?"languages":"skills"].push(val);return false}
    if(/^(hobbies|interests|hobbies (and|&) interests|areas of interest)$/.test(lab)){extraList.interests.push(val);return false}
    if(DROP_LABEL.test(lab)){notUsed.push(l.t);return false}
    return true;
  })});

  /* ---- header: name, contact details, headline ---- */
  const head=secs.filter(s=>s.k==="header"||s.k==="contact").flatMap(s=>s.lines);
  if(!d.name){
    const firstPage=L.filter(l=>l.page===1);
    const cands=head.filter(l=>looksLikeName(l.t));
    let best=null;
    if(body)best=cands.filter(l=>l.size>=body*1.25).sort((a,b)=>b.size-a.size)[0];
    if(!best){const big=firstPage.filter(l=>body&&l.size>=body*1.6&&looksLikeName(l.t)).sort((a,b)=>b.size-a.size)[0];best=big||cands[0]}
    if(best){d.name=fixName(best.t);best.used=true;}
    // an initials badge ("NK") on its own line is not wanted anywhere
    head.forEach(l=>{if(!l.used&&/^[A-Z]{1,3}$/.test(l.t.trim())&&d.name&&initialsOf(d.name)===l.t.trim())l.used=true});
  }else head.forEach(l=>{if(fixName(l.t)===d.name)l.used=true});
  // email/phone/link can be anywhere in the CV
  if(!d.email){const l=L.find(l=>EMAIL.test(l.t));if(l)d.email=l.t.match(EMAIL)[0]}
  if(!d.phone){const l=L.find(l=>{const m=l.t.replace(EMAIL,"").match(PHONE);return m&&digits(m[0])>=10&&digits(m[0])<=13});if(l)d.phone=fmtPhone(l.t.replace(EMAIL,"").match(PHONE)[0])}
  if(!d.link){const l=L.find(l=>LINK.test(l.t.replace(EMAIL,"")));if(l)d.link=l.t.replace(EMAIL,"").match(LINK)[0].replace(/^https?:\/\//,"").replace(/[\/,;.]+$/,"")}
  const headLeft=[];
  const ini=d.name?initialsOf(d.name):"";
  head.forEach(l=>{
    if(l.used)return;
    if(ini&&l.t.startsWith(ini+" "))l.t=l.t.slice(ini.length+1).replace(/^[\s·•|]+/,"");
    const contact=EMAIL.test(l.t)||LINK.test(l.t)||(l.t.match(PHONE)&&digits(l.t.match(PHONE)[0])>=10)||/\t/.test(l.t);
    const parts=contact?l.t.split(/\t|\s+\|\s+|\s+[•·●◆▪|]\s+|\s{2,}/).map(s=>s.trim()).filter(Boolean):[l.t];
    parts.forEach(p=>{
      let q=p.replace(EMAIL,"").replace(LINK,"");
      const ph=q.match(PHONE);if(ph&&digits(ph[0])>=10)q=q.replace(ph[0],"");
      q=q.replace(/^(e-?mail|phone|mobile|mob|tel|linkedin|address|contact)\s*[:：]?/i,"").replace(/[\s,|:•·\-–—()]+/g," ").trim();
      if(!q)return;
      if(/^(curriculum vitae|resume|résumé|bio[- ]?data|cv)$/i.test(q))return;
      if(!d.city&&(CITIES.test(q)||new RegExp("\\b("+STATES+")\\b","i").test(q))&&words(q)<=8&&!/[a-z]{3,}\s+(student|at|in)\b/i.test(q)){d.city=cityFrom(p);return}
      headLeft.push(p);
    });
  });
  headLeft.forEach(p=>{
    if(!d.headline&&words(p)<=14&&!/[.]\s+[A-Z]/.test(p)){d.headline=p.replace(/\s*\t\s*/g," · ");return}
    if(words(p)>12){d.summary=(d.summary?d.summary+" ":"")+p;return}
    leftover.push(p);
  });

  /* ---- contact details that wrapped into another section are not content ---- */
  secs.forEach(s=>{if(s.k==="header"||s.k==="contact")return;s.lines=s.lines.filter(l=>{
    const rest=l.t.replace(EMAIL,"").replace(LINK,"").replace(PHONE,m=>digits(m)>=10?"":m).replace(/[\s·|,•]+/g,"");
    return rest.length>0&&!(ini&&l.t.trim()===ini);
  })});

  /* ---- each section ---- */
  const listInto=(key,lines)=>{const it=listItems(lines);if(it.length)d[key]=(d[key]?d[key]+"\n":"")+it.join("\n")};
  secs.forEach(s=>{
    const lines=s.lines;if(!lines.length)return;
    switch(s.k){
      case "header":case "contact":break;
      case "summary":{const t=lines.map(l=>unbullet(l.t)).join(" ").replace(/\t/g," ").replace(/\s+/g," ").trim();d.summary=(d.summary&&d.summary!==t?d.summary+" ":"")+t;break}
      case "edu":d.edu.push(...parseEdu(lines,leftover));break;
      case "exp":d.exp.push(...parseExp(lines));break;
      case "por":case "projects":case "achievements":case "extra":case "certs":listInto(s.k,lines);break;
      case "exams":extraList.exams.push(...listItems(lines));break;
      case "skills":case "languages":case "interests":extraList[s.k].push(...lines.map(l=>l.t));break;
      case "personal":lines.forEach(l=>{if(CITIES.test(l.t)&&!d.city)d.city=cityFrom(l.t);else notUsed.push(l.t)});break;
      case "drop":break;
      default:leftover.push((s.title?s.title.toUpperCase()+": ":"")+listItems(lines).join("; "));
    }
  });

  // entrance-exam scores written under achievements or activities move to Entrance exams
  ["achievements","extra","certs"].forEach(k=>{
    if(!d[k])return;const keep=[];
    d[k].split("\n").forEach(x=>{if(EXAMS.test(x)&&EXAM_SCORE.test(x))extraList.exams.push(x);else keep.push(x)});
    d[k]=keep.join("\n");
  });
  d.exams=uniq(extraList.exams.map(unbullet)).join("\n");
  d.skills=uniq(splitTags(extraList.skills)).join(", ");
  d.languages=uniq(splitTags(extraList.languages)).join(", ");
  d.interests=uniq(splitTags(extraList.interests)).join(", ");
  d.summary=d.summary.trim();

  const filled=[];
  if(d.name)filled.push("name");
  ["email","phone","city","link"].some(k=>d[k])&&filled.push("contact details");
  if(d.headline)filled.push("headline");
  if(d.summary)filled.push("summary");
  if(d.edu.length)filled.push(d.edu.length+" education "+(d.edu.length>1?"entries":"entry"));
  if(d.exp.length)filled.push(d.exp.length+(d.exp.length>1?" jobs or internships":" job or internship"));
  [["por","positions of responsibility"],["projects","projects"],["achievements","achievements"],["extra","activities"],["skills","skills"],["exams","entrance exams"],["certs","certificates"],["languages","languages"],["interests","interests"]]
    .forEach(([k,n])=>{if(d[k])filled.push(n)});
  return {data:d,filled,leftover:leftover.filter(Boolean),notUsed};
}

/* ---- helpers ---- */
function initialsOf(n){return n.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0].toUpperCase()).join("")}
function digits(s){return (s.match(/\d/g)||[]).length}
function fmtPhone(p){
  const ds=p.replace(/[^\d+]/g,"");
  const m=ds.match(/^(?:\+?91|0)?(\d{10})$/);
  if(m)return "+91 "+m[1].slice(0,5)+" "+m[1].slice(5);
  return p.replace(/\s+/g," ").trim();
}
function looksLikeName(t){
  const s=t.replace(/\t.*/,"").trim();
  if(!/^[A-Za-z][A-Za-z.'’ -]+$/.test(s))return false;
  const w=words(s);if(w<1||w>5||s.length>40)return false;
  if(s.replace(/[^A-Za-z]/g,"").length<4||(w===1&&s.length<=3))return false;   // an initials badge like "NK"
  if(headingOf(s)||/^(curriculum vitae|resume|bio-?data)$/i.test(s))return false;
  if(ROLE.test(s)&&w>2)return false;
  if(INST.test(s)||QUAL.test(s))return false;
  return true;
}
function fixName(t){
  let s=t.replace(/\t.*/,"").replace(/\s+/g," ").trim();
  if(s===s.toUpperCase()||s===s.toLowerCase())s=titleCase(s);
  return s;
}
function cityFrom(v){
  const m=v.match(CITIES);if(m)return titleCase(m[0]);
  const parts=v.split(/[,\n]/).map(s=>s.replace(/\b\d{5,6}\b/g,"").replace(/[-–]+\s*$/,"").trim()).filter(Boolean);
  const st=new RegExp("^("+STATES+")$","i");
  for(let i=parts.length-1;i>=0;i--)if(!st.test(parts[i])&&!/\d/.test(parts[i]))return parts[i];
  return parts[0]||"";
}
function splitTags(arr){
  const out=[];
  arr.forEach(raw=>String(raw).split("\n").forEach(line=>{
    let t=unbullet(line);
    const m=t.match(/^([A-Za-z][A-Za-z &\/().-]{1,30})\s*[:：\-–]\s+(.+)$/);if(m&&words(m[1])<=4)t=m[2];
    t.split(/\s*(?:[,;|•·●▪\t]|\s{2,}|\s+[-–]\s+(?=[A-Z]))\s*/).forEach(x=>{x=x.replace(/^and\s+/i,"").replace(/[.]+$/,"").trim();if(x&&x.length<=60)out.push(x)});
  }));
  return out;
}
/* turn lines into list items: bullets start a new item; wrapped lines join the item above */
function listItems(lines){
  const anyBullet=lines.some(l=>isBullet(l.t));
  const items=[];let lastX=null,lastBulletX=null;
  lines.forEach(l=>{
    const b=isBullet(l.t),t=unbullet(l.t).replace(/\t+/g," · ");
    if(!t)return;
    const prev=items[items.length-1];
    let cont=false;
    if(prev&&!b){
      if(/^[a-z(&]/.test(t)||/(,|&|\band|\bof|\bthe|\bin|\bfor|\bto|\bwith|\bat|\bby|\bon|-)$/i.test(prev))cont=true;
      else if(anyBullet&&lastBulletX!=null&&l.x>lastBulletX+3&&l.x>0)cont=true;
      else if(anyBullet&&lastBulletX!=null&&!/[.!?:)]$/.test(prev)&&!l.x)cont=true;
    }
    if(cont)items[items.length-1]=prev+" "+t;else items.push(t);
    if(b){lastBulletX=l.x}else if(!cont)lastBulletX=null;
    lastX=l.x;
  });
  return items.map(s=>s.replace(/\s+/g," ").trim()).filter(Boolean);
}

/* ---- education ---- */
const EDU_HEAD_WORDS=/\b(qualification|degree|course|board|university|institute|institution|school|college|year|percentage|marks|cgpa|score|class|exam|examination|passing|grade|cpi|gpa|stream|result|duration|institute name)\b/gi;
function colKind(h){
  h=h.toLowerCase();
  if(/marks|percent|%|cgpa|cpi|gpa|score|grade|result|aggregate/.test(h))return "score";
  if(/year|passing|batch|duration|session/.test(h))return "year";
  if(/board|universit/.test(h))return "board";
  if(/school|college|institut/.test(h))return "inst";
  if(/qualification|degree|exam|course|class|standard|programme|program/.test(h))return "q";
  return null;
}
function parseEdu(lines,leftover){
  const rows=[],direct=[];let cur=null,cols=null;
  lines.forEach(l=>{
    const t=unbullet(l.t);
    const hw=new Set((t.match(EDU_HEAD_WORDS)||[]).map(w=>w.toLowerCase()));
    if(hw.size>=3&&!/\d/.test(t)){                                // a table's header row
      const cells=t.split("\t");const ks=cells.map(colKind);
      cols=cells.length>=3&&ks.filter(Boolean).length>=3&&new Set(ks.filter(Boolean)).size===ks.filter(Boolean).length?ks:null;
      return;
    }
    if(cols){const cells=t.split("\t");
      if(cells.length===cols.length){
        const e={q:"",board:"",inst:"",year:"",score:""};
        cells.forEach((c,i)=>{if(cols[i])e[cols[i]]=c.trim()});
        if(e.score)e.score=SCORE.test(e.score)?fmtScore(e.score):/^\d{1,3}(\.\d{1,2})?$/.test(e.score)?fmtScore(e.score+(+e.score<=10?" CGPA":"%")):e.score;
        if(e.year){const ys=e.year.match(YEAR)||[];if(ys.length>1)e.year=ys[0]+" – "+ys[ys.length-1]}
        const sm2=e.q.match(/\((science|commerce|arts|humanities|pcm|pcb|pcmb)\)/i);
        if(sm2){e.board=e.board?e.board+", "+titleCase(sm2[1]):titleCase(sm2[1]);e.q=tidy(e.q.replace(sm2[0],""))}
        e.q=prettyQual(e.q);
        direct.push({at:rows.length,e});return;
      }
      cols=null;
    }
    const hasQ=QUAL.test(t)||QUAL_CS.test(t);
    const hasY=(t.match(YEAR)||[]).length>0;
    const tabRow=t.split("\t").length>=3;
    if(!cur||tabRow||(hasQ&&cur.q)||(hasQ&&cur.hasInfo&&!cur.qPending)||(hasY&&cur.hasY&&(hasQ||INST.test(t)))){
      cur={text:[],q:false,hasY:false,hasInfo:false};rows.push(cur);
    }
    cur.text.push(t);
    if(hasQ)cur.q=true;if(hasY)cur.hasY=true;
    if(SCORE.test(t)||hasY||INST.test(t))cur.hasInfo=true;
  });
  // merge a row that has no qualification into the one before it (wrapped lines)
  rows.forEach((r,i)=>r.i=i);
  const merged=[];
  rows.forEach(r=>{if(!r.q&&merged.length&&!r.text.some(t=>t.split("\t").length>=3))merged[merged.length-1].text.push(...r.text);else merged.push(r)});
  const out=merged.map(r=>({at:r.i,e:eduFields(r.text)})).concat(direct).sort((a,b)=>a.at-b.at);
  return out.map(x=>x.e).filter(e=>e.q||e.inst||e.board);
}
function eduFields(texts){
  const e={q:"",board:"",inst:"",year:"",score:""};
  let all=texts.join("\t");
  // year or year range
  const rm=all.match(new RegExp("("+DATE+")\\s*(?:-|–|—|to)\\s*("+DATE+"|present|pursuing|ongoing|current)","i"));
  if(rm){const ys=rm[0].match(YEAR)||[];const end=/present|pursuing|ongoing|current/i.test(rm[2])?"Present":ys[ys.length-1];e.year=ys[0]&&end&&ys[0]!==end?ys[0]+" – "+end:(end||ys[0]||"");all=all.replace(rm[0],"\t")}
  else{const ys=all.match(YEAR);if(ys){e.year=ys[ys.length-1];all=all.replace(new RegExp("(?:(?:passing|passed|graduat\\w*|year|batch|class of)\\s*(?:out)?\\s*(?:year)?\\s*[:\\-–]?\\s*)?(?:"+MONTH+"\\.?,?\\s*)?"+ys[ys.length-1],"i"),"\t");
    if(/\b(pursuing|expected|ongoing)\b/i.test(all)&&!/present/i.test(e.year))e.year=(e.year?"Expected "+e.year:"Pursuing");}}
  // marks
  const sm=all.match(SCORE);
  if(sm){e.score=fmtScore(sm[0]);all=all.replace(sm[0],"\t")}
  // table cell that is just a number: marks
  let segs=all.split(/\t|\s+\|\s+|\s+[–—·•]\s+|\s+-\s+|;\s+|\n/).map(s=>s.trim()).filter(s=>s&&!/^[,.:()\-–—]+$/.test(s));
  if(!e.score){const i=segs.findIndex(s=>/^\d{1,3}(\.\d{1,2})?$/.test(s)&&+s<=100);if(i>=0){e.score=fmtScore(segs[i]+(+segs[i]<=10?" CGPA":"%"));segs.splice(i,1)}}
  segs=segs.map(s=>s.replace(/^(?:year|marks|percentage|score|board|university|institute|school|college|degree|qualification|course|cgpa)\s*[:：]\s*/i,"").trim()).filter(Boolean);
  const rest=[];
  segs.forEach(s=>{
    // "B.Com (Hons), Gujarat University" — split on commas but keep "College, City" together later
    s.split(/,\s+/).forEach((p,i,arr)=>{
      p=p.trim();if(!p)return;
      const qm=p.match(QUAL)||p.match(QUAL_CS);
      if(qm&&!e.q&&!(INST.test(p)&&!/^(class|std|standard|grade|b\.|m\.|bachelor|master|diploma|pg|post)/i.test(p))){
        let q=p;const bm=q.match(BOARD);if(bm&&!e.board){e.board=bm[0].replace(/\s+/g," ");q=q.replace(bm[0],"")}
        e.q=tidy(q.replace(/\(\s*\)/g,""));return;
      }
      const bm=p.match(BOARD);
      if(bm&&!e.board&&words(p)<=6){e.board=tidy(p);return}
      if(/\buniversity\b|\bvishwavidyalaya\b/i.test(p)&&!/\b(school|college|institute|vidyalaya)\b/i.test(p)&&!e.board){e.board=tidy(p);return}
      if(INST.test(p)&&!e.inst){e.inst=tidy(p);return}
      if(STREAM.test(p)&&words(p)<=3){e.board=e.board?e.board+", "+tidy(p):tidy(p);return}
      rest.push(p);
    });
  });
  // what's left (often the city after the college name) joins the school or college
  rest.forEach(p=>{p=tidy(p);if(!p)return;if(e.inst)e.inst+=", "+p;else if(!e.q)e.q=p;else e.inst=p});
  // "Nirma University, Ahmedabad": the university is also the place of study
  if(/university|vishwavidyalaya/i.test(e.board)&&!/\b(CBSE|ICSE|board)\b/i.test(e.board)&&(!e.inst||!INST.test(e.inst))){e.inst=e.inst?e.board+", "+e.inst:e.board;e.board=""}
  // stream written inside the qualification, e.g. "Class 12 (Commerce)"
  if(e.q){const sm2=e.q.match(/\((science|commerce|arts|humanities|pcm|pcb|pcmb)\)/i);if(sm2&&!/,/.test(e.board)){e.board=e.board?e.board+", "+titleCase(sm2[1]):titleCase(sm2[1]);e.q=tidy(e.q.replace(sm2[0],""))}}
  e.q=prettyQual(e.q);
  ["q","board","inst"].forEach(k=>e[k]=tidy(e[k]));
  return e;
}
function prettyQual(q){
  if(!q)return q;
  const t=q.trim().replace(/\.$/,"");
  let m;
  if((m=t.match(/^(?:class|std\.?|standard|grade)?\s*[-:]?\s*(x|10|10th|s\.?s\.?c|secondary|matric(?:ulation)?)(?:\s*(?:th|std|standard|class|grade))?$/i))&&!/higher|senior/i.test(t))return "Class 10";
  if(/^(?:class|std\.?|standard|grade)?\s*[-:]?\s*(xii|12|12th|h\.?s\.?c|higher secondary|senior secondary|intermediate)(?:\s*(?:th|std|standard|class|grade))?$/i.test(t))return "Class 12";
  return t;
}
function fmtScore(s){
  s=s.replace(/\s+/g," ").trim();
  let m;
  if((m=s.match(/(\d{1,2}(?:\.\d{1,2})?)\s*(?:\/\s*10(?:\.0)?)?\s*(cgpa|cpi|gpa|sgpa|ogpa)/i)))return m[1]+" "+m[2].toUpperCase();
  if((m=s.match(/(cgpa|cpi|gpa|sgpa|ogpa)\s*[:\-–]?\s*(\d{1,2}(?:\.\d{1,2})?)/i)))return m[2]+" "+m[1].toUpperCase();
  if((m=s.match(/(\d{1,2}\.\d{1,2})\s*\/\s*10/)))return m[1]+" CGPA";
  if((m=s.match(/(\d{1,3}(?:\.\d{1,2})?)/)))return m[1]+"%";
  return s;
}

/* ---- work and internships ---- */
function parseExp(lines){
  const out=[];let cur=null;
  const anyBullet=lines.some(l=>isBullet(l.t));
  const newEntry=x=>{cur={role:"",org:"",dur:"",pts:[],titles:0,x};out.push(cur)};
  let lastBulletX=null;
  lines.forEach(l=>{
    const b=isBullet(l.t),t=unbullet(l.t);
    if(!t)return;
    const hasDate=RANGE.test(t)&&/(19|20)\d\d|present|current/i.test(t.match(RANGE)[0]);
    const short=words(t.replace(RANGE,""))<=12;
    const indented=cur&&cur.x!=null&&l.x>cur.x+3&&!hasDate;
    if(b||indented){if(!cur)newEntry(null);
      if(!b&&cur.pts.length&&(/^[a-z(&]/.test(t)||l.x>lastBulletX+3))cur.pts[cur.pts.length-1]+=" "+t;else cur.pts.push(t);
      if(b||lastBulletX==null)lastBulletX=l.x;return}
    // a wrapped line of the bullet above
    if(cur&&cur.pts.length&&!hasDate&&(/^[a-z(&]/.test(t)||/(,|&|\band|\bof|\bthe|\bin|\bfor|\bto|\bwith|\bat|\bby|-)$/i.test(cur.pts[cur.pts.length-1])||(lastBulletX!=null&&l.x>lastBulletX+3))){cur.pts[cur.pts.length-1]+=" "+t;return}
    const titleLike=(hasDate||short)&&!/[.]$/.test(t)&&!/^[a-z]/.test(t);
    if(!titleLike){if(!cur)newEntry(null);cur.pts.push(t);lastBulletX=null;return}
    // a title line: role, organisation, dates
    if(!cur||cur.pts.length||(cur.role&&cur.org)||(hasDate&&cur.dur)||cur.titles>=3)newEntry(l.x||null);
    cur.titles++;
    lastBulletX=null;
    let rest=t;
    if(hasDate){const dm=rest.match(RANGE)[0];if(!cur.dur)cur.dur=fmtRange(dm);rest=rest.replace(dm," ")}
    rest=rest.replace(DURATION," ");
    const parts=rest.split(/\t|\s+\|\s+|\s+[–—-]\s+|,\s+|\s+@\s+|\s+at\s+(?=[A-Z])/).map(s=>tidy(s)).filter(s=>s&&!/^(remote|onsite|on-site|hybrid|part[- ]time|full[- ]time|virtual|online)$/i.test(s));
    const unk=[],places=[];
    parts.forEach(p=>{
      if(CITIES.test(p)&&words(p)<=3){places.push(p);return}
      const r=ROLE.test(p),o=ORG.test(p);
      if(r&&!o&&!cur.role)cur.role=p;
      else if(o&&!r&&!cur.org)cur.org=p;
      else unk.push(p);
    });
    unk.forEach(p=>{
      if(!cur.role&&(cur.org||ROLE.test(p)))cur.role=p;
      else if(!cur.org)cur.org=p;
      else if(!cur.role)cur.role=p;
      else cur.pts.push(p);
    });
    places.forEach(p=>{if(cur.org){if(!cur.org.toLowerCase().includes(p.toLowerCase()))cur.org+=", "+p}else cur.org=p});
  });
  return out.filter(e=>e.role||e.org||e.pts.length).map(e=>({role:e.role,org:e.org,dur:e.dur,pts:e.pts.join("\n")}));
}
function fmtRange(s){
  return s.replace(/^[\s(]+|[\s)]+$/g,"").replace(/\s*(?:-|–|—|\bto\b|\btill\b|\buntil\b)\s*/i," to ").replace(/\s+/g," ")
    .replace(/\b(present|current|now|till date|today|ongoing|date)\b/i,"Present").trim();
}

const api={read,parse,_internal:{pdfLines,listItems,parseEdu,parseExp,headingOf}};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PD_CVImport=api;
})(typeof window!=="undefined"?window:globalThis);
