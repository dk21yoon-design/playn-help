/* 약속 만들기: 달력에서 날짜를 고르고 모임 이름을 적으면 방과 첫 약속이 같이 생긴다. 첫 화면에서는 우리 모임 목록만 쓴다 */
(()=>{const $=i=>document.getElementById(i),M=Moim,W="일월화수목금토",L=M.rooms();
if(L.length){$("mine").hidden=false;$("ml").innerHTML=L.map(r=>`<a href="/moim/room/?r=${M.esc(r.code)}" data-track="moim:reopen">${M.esc(r.name)}<span>다음 약속 잡기</span></a>`).join("")}
const f=$("f");if(!f)return;let days=[],kind="eat",made=null,go=null,P=M.plan(),mine=null,sel="";const b=$("mk"),lab=d=>{const x=new Date(d);return`${x.getUTCMonth()+1}/${x.getUTCDate()}(${W[x.getUTCDay()]})`};
const say=()=>{b.disabled=!days.length;b.textContent=days.length?`날짜 ${days.length}개로 약속 만들기`:"날짜를 골라 주세요";$("pk").textContent=days.length?days.map(lab).join(", "):"되는 날을 7개까지 골라요. 친구들이 그중에서 눌러요.";$("pk").classList.toggle("on",!!days.length);$("er").textContent=""};
/* 만날 곳 찾기에서 넘어왔으면 찾은 곳과 출발지를 이어받고 가까운 주말을 미리 골라 둔다 */
const T0=Date.now()+9*36e5,iso=n=>new Date(T0+n*864e5).toISOString().slice(0,10),wd=new Date(T0).getUTCDay(),fri=wd===0?-2:5-wd,wk=n=>[0,1,2].map(i=>fri+n*7+i).filter(x=>x>=0).map(iso),QK=[["이번 주말",wk(0)],["다음 주말",wk(1)],["앞으로 7일",[0,1,2,3,4,5,6].map(iso)]],qk=()=>{$("qk").innerHTML=QK.map(([n],i)=>`<button type="button" data-q="${i}" aria-pressed="${sel===String(i)}" data-track="moim:new:quick">${n}</button>`).join("")};
const plan=()=>{const o=$("pl");o.hidden=!P;$("stw").hidden=!P||P.k==="trip";if(!P)return;o.innerHTML=`<b>${M.esc(P.at)}${P.k==="trip"?"":"에서 만나요"}</b><span>${M.esc(P.from.map(x=>x.split(" ").pop()).join(", "))}에서 출발하는 걸로 찾은 곳이에요. 방에 같이 넣어 둘게요.</span><button type="button" data-track="moim:new:noplan" aria-label="찾은 곳 빼기">×</button>`;o.querySelector("button").onclick=()=>{M.LS("moim_plan",null);P=null;plan()};$("stc").innerHTML=P.from.map(x=>`<button type="button" data-st="${M.esc(x)}" aria-pressed="${mine===x}" data-track="moim:new:mine">${M.esc(x.split(" ").pop())}</button>`).join("")};
$("stc").onclick=e=>{const x=e.target.dataset.st;if(x===undefined)return;mine=mine===x?null:x;plan()};
const J=/[#&][te]=/.test(location.hash)?(M.LS("moim_go")||{}).job:null;if(J&&J.days){days=J.days;kind=J.kind;made=J.made||null;mine=J.mine||null;$("nm").value=J.name;f.querySelectorAll("[data-k]").forEach(x=>x.setAttribute("aria-pressed",x.dataset.k===kind));say()}
const C=Cal($("cal"),{fold:true,days,onchange:d=>{days=d;if(sel){sel="";qk()}say()},onfull:n=>{$("pk").textContent=`날짜는 ${n}개까지 고를 수 있어요. 하나를 빼고 골라 주세요.`}});setTimeout(C.open,350);plan();qk();if(P&&!J){if(!$("nm").value)$("nm").value=(P.at+" 모임").slice(0,20);C.set([...wk(0),...wk(1)].slice(0,6))}
$("qk").onclick=e=>{const q=e.target.dataset.q;if(q===undefined)return;C.set(QK[q][1]);sel=q;qk()};
f.querySelector(".kd").onclick=e=>{const k=e.target.dataset.k;if(!k)return;kind=k;f.querySelectorAll("[data-k]").forEach(x=>x.setAttribute("aria-pressed",x.dataset.k===k))};
go=async()=>{if(!days.length||b.disabled)return;b.disabled=true;b.textContent="만드는 중";$("er").textContent="";const n=$("nm").value.trim(),no=(r,x)=>{say();if(r.login){Join.need({days,kind,name:n,made,mine,at:P?P.at:""});return}$("er").textContent=r.error};
if(!made){const r=await M.post({action:"create",name:n,test:/[?&]test=1/.test(location.search)});if(!r.ok)return no(r);made=r.code;M.keep(r.code,n,{owner:r.owner})}
const r=await M.post({code:made,action:"meet",days,kind});if(!r.ok)return no(r);
/* 만든 사람은 이름을 또 묻지 않고 바로 앉힌다. 실패해도 방에서 이어서 적으면 된다 */
if(P){await M.planApi({code:made,owner:(M.rooms().find(x=>x.code===made)||{}).owner,plan:P});M.LS("moim_plan",null)}
const pr=M.LS("moim_profile")||{},h=pr.nick?null:await Join.hi(),nick=pr.nick||(h&&h.me?h.me.nick:"");if(nick){const s=await M.post({code:made,action:"member",nick,station:mine||pr.station||"",avoid:pr.avoid||[],lol:pr.lol||null});if(s.ok&&s.me)M.LS("moim_me_"+made,s.me)}
location.href="/moim/room/?r="+made};f.onsubmit=e=>{e.preventDefault();go()};
Join.back((j,ok)=>{if(ok&&j&&days.length)go()},t=>{$("er").textContent=t});Join.hi().then(r=>{if(r.ok&&r.gate&&!r.me)$("nt").textContent+=" 처음 한 번만 카카오로 가입해요."})})();
