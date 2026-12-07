const {chromium}=require('playwright');const fs=require('fs');
const [,,html,out,W,H,only]=process.argv;const path=require("path");
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});const p=await b.newPage({viewport:{width:+W,height:+H}});
await p.goto('file://'+path.resolve(html));await p.evaluate(()=>document.fonts.ready);
const cnt={};for(const d of fs.readdirSync('.'))if(/^[cri]_/.test(d))cnt[d]=fs.readdirSync(d).length;
const durs=await p.evaluate(()=>[...document.querySelectorAll('.s')].map(e=>+e.dataset.dur));fs.mkdirSync(out,{recursive:true});let g=0;
for(let s=0;s<durs.length;s++){await p.evaluate(i=>{document.querySelectorAll('.s').forEach((e,k)=>e.classList.toggle('on',k===i));
 // (2026-12-07) 보이는 장면의 패널 큰 글씨가 오른쪽으로 넘치면 글자 크기를 줄여 맞춤 (R247 '검 하나로 자세 바꿔 싸우기' 넘침)
 document.querySelectorAll('.s.on .panel h2').forEach(h=>{if(h.dataset.fit)return;h.dataset.fit=1;const max=h.parentElement.getBoundingClientRect().width-h.offsetLeft-56;let w=0;for(const r of h.getClientRects())w=Math.max(w,r.width);const r=document.createRange();r.selectNodeContents(h);w=Math.max(w,r.getBoundingClientRect().width);if(w>max){const fs=parseFloat(getComputedStyle(h).fontSize);h.style.fontSize=Math.floor(fs*max/w)+'px'}})},s);const n=Math.round(durs[s]*30);
 if(only!==undefined&&only!==''){ if(+only!==s){g+=n;continue} }
 for(let f=0;f<n;f++,g++){await p.evaluate(async([t,f,cnt,still])=>{document.getAnimations().forEach(a=>{a.pause();a.currentTime=t});
   const im=[...document.querySelectorAll('.s.on img[data-seg]')];await Promise.all(im.map(e=>{const c=cnt[e.dataset.seg];e.src=e.dataset.seg+'/'+String((f%c)+1).padStart(4,'0')+'.jpg';return e.decode().catch(()=>{})}))},[f*1000/30,f,cnt]);
  await p.screenshot({path:`${out}/${String(g).padStart(5,'0')}.jpg`,type:'jpeg',quality:92,clip:{x:0,y:0,width:+W,height:+H}})}}
await b.close();console.log(out,g)})();
