/* 위로 올렸다 내렸다 하지 않게 한다
   1) 폰: 고르는 칸이 화면 위로 지나가면 아래에 "다시 고르기"가 뜨고, 누르면 고르는 칸이 아래에서 올라온다
   2) data-tabs: 누르면 그 자리에서 내용만 바뀐다 */
(()=>{const d=document,S=d.createElement("style"),slow=matchMedia("(prefers-reduced-motion:reduce)").matches,mq=matchMedia("(max-width:900px)");
S.textContent=`.upb{position:fixed;left:50%;translate:-50% 0;bottom:max(14px,env(safe-area-inset-bottom));z-index:29;min-height:54px;padding:0 26px;border:0;border-radius:99px;background:var(--ink,#3B0A0A);color:#fff;font:800 17px/1 "Pretendard Variable",Pretendard,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 6px 20px #3B0A0A40}.upb[hidden],.upk[hidden],.upx[hidden]{display:none!important}.upk{position:fixed;inset:0;z-index:40;background:#3B0A0A80}.wk>.in.ups{position:fixed!important;inset:auto 0 0!important;z-index:41;max-height:84vh;max-height:84dvh;overflow-y:auto;overscroll-behavior:contain;background:#fff;border-radius:26px 26px 0 0;padding:70px var(--p,20px) max(24px,env(safe-area-inset-bottom));animation:${slow?"none":"upin .26s cubic-bezier(.2,.8,.2,1)"}}@keyframes upin{from{transform:translateY(60%)}}.upx{position:fixed;right:var(--p,20px);z-index:42;min-height:46px;padding:0 18px;border:2px solid var(--ink,#3B0A0A);border-radius:99px;background:#fff;color:var(--ink,#3B0A0A);font:800 16px/1 "Pretendard Variable",Pretendard,sans-serif;cursor:pointer}body.upo{overflow:hidden}`;d.head.append(S);
const mk=(c,t)=>{const b=d.createElement("button");b.type="button";b.className=c;b.textContent=t;b.hidden=true;d.body.append(b);return b};
const w=d.querySelector(".wk");if(w){const B=mk("upb","다시 고르기"),X=mk("upx","결과 보기"),K=d.createElement("div");K.className="upk";K.hidden=true;d.body.append(K);let I=null,H=null;
const box=()=>{const i=w.querySelector(":scope>.in");return i&&i.nextElementSibling&&getComputedStyle(i).display!=="contents"?i:null};
const look=()=>{if(I){if(!mq.matches)shut();return}const i=mq.matches&&box(),p=d.querySelector(".pil");if(!i||p&&!p.hidden){B.hidden=true;return}const r=i.getBoundingClientRect(),z=w.getBoundingClientRect();B.hidden=!(r.bottom<90&&z.bottom>innerHeight*.45)};
const place=()=>{if(I)X.style.top=Math.max(8,I.getBoundingClientRect().top+12)+"px"};
const show=()=>{const i=box();if(!i)return;H=d.createElement("div");H.style.height=i.offsetHeight+"px";i.before(H);I=i;i.classList.add("ups");i.scrollTop=0;d.body.classList.add("upo");K.hidden=X.hidden=false;B.hidden=true;X.style.top=innerHeight-i.offsetHeight+12+"px";X.focus({preventScroll:true});window.pnTrack&&pnTrack("moim:up:open")};
const shut=()=>{if(!I)return;I.classList.remove("ups");H.remove();I=H=null;d.body.classList.remove("upo");K.hidden=X.hidden=true;look()};
const top=()=>{const o=w.querySelector(":scope>.re,:scope>#o"),h=d.querySelector("header");if(o)scrollTo({top:o.getBoundingClientRect().top+scrollY-(h?h.offsetHeight:0)-16,behavior:slow?"auto":"smooth"})};
B.onclick=show;K.onclick=shut;X.onclick=()=>{shut();top()};d.addEventListener("keydown",e=>{if(e.key==="Escape")shut()});
w.addEventListener("click",e=>{if(I&&e.target.closest("#go")){shut();setTimeout(top,60)}});
addEventListener("scroll",look,{passive:true});addEventListener("resize",()=>{look();place()});if(window.ResizeObserver)new ResizeObserver(()=>{look();place()}).observe(w);setInterval(place,400);look()}
d.querySelectorAll("[data-tabs]").forEach(n=>{const A=[...n.querySelectorAll("a[href^='#']")],P=A.map(a=>d.getElementById(a.hash.slice(1))),h=d.querySelector("header");
const fit=()=>n.style.top=(h?h.offsetHeight-1:0)+"px";fit();addEventListener("resize",fit);
const go=(i,mv)=>{P.forEach((p,j)=>p.hidden=j!==i);A.forEach((a,j)=>j===i?a.setAttribute("aria-current","true"):a.removeAttribute("aria-current"));n.scrollTo({left:A[i].offsetLeft-n.clientWidth/2+A[i].offsetWidth/2,behavior:mv&&!slow?"smooth":"auto"});
if(mv){const t=n.parentElement.getBoundingClientRect().top+scrollY+parseFloat(getComputedStyle(n.parentElement).paddingTop)-(h?h.offsetHeight:0);if(scrollY>t)scrollTo({top:t,behavior:"auto"})}};
A.forEach((a,i)=>a.addEventListener("click",e=>{e.preventDefault();go(i,1);history.replaceState(null,"",a.hash)}));const s=A.findIndex(a=>a.hash===location.hash);go(s<0?0:s,0)})})();
