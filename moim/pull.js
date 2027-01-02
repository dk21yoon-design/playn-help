/* 뽑기 영상: 손이 기계를 돌리고 꺼낸 종이에 lines 를 적는다. 첫 화면과 약속 정해진 화면이 같이 쓴다.
   Pull(box,{lines,end,onend,side}) side: 왼쪽에 글이 있는 화면. 손이 상자 왼쪽 끝에서 잘리지 않게 맞춘다 → {play(lines),sound(bool),size()} */
window.Pull=(box,o)=>{const calm=matchMedia("(prefers-reduced-motion:reduce)").matches,E=s=>String(s).replace(/[&<>"]/g,c=>"&#"+c.charCodeAt(0)+";"),B="/moim/img/b/";
box.classList.add("pull");box.innerHTML=`<div class="pull-s"><video muted playsinline preload="${o.end||calm?"none":"auto"}" poster="${B}pull${o.end||calm?1:0}.webp" src="${B}pull${Math.min(innerWidth,innerHeight)*(devicePixelRatio||1)>800&&innerWidth>820?"":"-s"}.mp4" tabindex="-1"></video><img src="${B}pull1.webp" width="1920" height="1080" alt=""><p aria-live="polite"></p></div>`;
const s=box.firstChild,v=s.firstChild,im=s.children[1],p=s.lastChild;let done=!!o.end||calm,w=0,W=0,raf=0,told=0;const F=()=>o.side&&w?Math.max(0,.54-W/w)+W/w/2:.36;let f=done?.36:.78;
const write=L=>{const n=Math.max(...L.map(t=>[...t].reduce((a,c)=>a+(c.charCodeAt(0)>255?1:.55),0)));p.style.fontSize=Math.min(5.2,19.5/n,10/L.length)+"cqw";p.innerHTML=L.map(E).join("<br>")};
const put=()=>{s.style.transform=`translateX(${Math.min(0,Math.max(W-w,W/2-f*w))}px)`};
const size=()=>{W=box.clientWidth;const H=box.clientHeight,h=Math.max(H,W*9/16);w=h*16/9;s.style.width=w+"px";s.style.height=h+"px";s.style.top=H-h+"px";if(done)f=F();put()};
const fin=()=>{done=true;f=F();put();box.classList.add("say");box.classList.remove("run");if(!told){told=1;o.onend&&o.onend()}};
const tick=()=>{const t=v.currentTime,k=Math.min(1,Math.max(0,(t-2.75)/.95));f=.78-(.78-F())*k*k*(3-2*k);put();if(t>6.85)fin();if(!v.ended&&!v.paused)raf=requestAnimationFrame(tick);else if(t>6.5)fin()};
v.onplay=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(tick)};v.onended=fin;
const api={size,sound:b=>{v.muted=!b},play:L=>{told=0;if(L)write(L);if(calm){fin();return Promise.resolve()}const re=done;box.classList.remove("say");box.classList.add("run");done=false;if(re){im.style.transition="none";im.style.opacity=1;v.currentTime=0;setTimeout(()=>{im.style.transition="opacity .35s";im.style.opacity=0},60)}f=.78;if(!re)put();return v.play().catch(e=>{box.classList.remove("run");throw e})}};
write(o.lines);im.style.opacity=0;if(done){im.style.opacity=1;box.classList.add("say")}new ResizeObserver(size).observe(box);size();return api};
