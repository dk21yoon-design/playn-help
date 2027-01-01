/* 약속 만들기: 달력에서 날짜를 고르고 모임 이름을 적으면 방과 첫 약속이 같이 생긴다. 첫 화면에서는 우리 모임 목록만 쓴다 */
(()=>{const $=i=>document.getElementById(i),M=Moim,W="일월화수목금토",L=M.rooms();
if(L.length){$("mine").hidden=false;$("ml").innerHTML=L.map(r=>`<a href="/moim/room/?r=${M.esc(r.code)}" data-track="moim:reopen">${M.esc(r.name)}<span>다음 약속 잡기</span></a>`).join("")}
const f=$("f");if(!f)return;let days=[],kind="eat",made=null;const b=$("mk"),lab=d=>{const x=new Date(d);return`${x.getUTCMonth()+1}/${x.getUTCDate()}(${W[x.getUTCDay()]})`};
const say=()=>{b.disabled=!days.length;b.textContent=days.length?`날짜 ${days.length}개로 약속 만들기`:"날짜를 골라 주세요";$("pk").textContent=days.length?days.map(lab).join(", "):"되는 날을 7개까지 골라요. 친구들이 그중에서 눌러요.";$("pk").classList.toggle("on",!!days.length);$("er").textContent=""};
const C=Cal($("cal"),{fold:true,onchange:d=>{days=d;say()},onfull:n=>{$("pk").textContent=`날짜는 ${n}개까지 고를 수 있어요. 하나를 빼고 골라 주세요.`}});setTimeout(C.open,350);
f.querySelector(".kd").onclick=e=>{const k=e.target.dataset.k;if(!k)return;kind=k;f.querySelectorAll("[data-k]").forEach(x=>x.setAttribute("aria-pressed",x.dataset.k===k))};
f.onsubmit=async e=>{e.preventDefault();if(!days.length||b.disabled)return;b.disabled=true;b.textContent="만드는 중";$("er").textContent="";const n=$("nm").value.trim(),no=t=>{say();$("er").textContent=t};
if(!made){const r=await M.post({action:"create",name:n,test:/[?&]test=1/.test(location.search)});if(!r.ok)return no(r.error);made=r.code;M.keep(r.code,n,{owner:r.owner})}
const r=await M.post({code:made,action:"meet",days,kind});if(!r.ok)return no(r.error);location.href="/moim/room/?r="+made}})();
