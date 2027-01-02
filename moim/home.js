(()=>{const $=i=>document.getElementById(i),M=Moim,calm=matchMedia("(prefers-reduced-motion:reduce)").matches;
/* 1. 뽑기: 보이면 한 번 저절로 돌고, 누를 때마다 다른 답이 나온다 */
const AN=[["토요일 7시","사당역"],["삼겹살","두 판부터"],["설거지는","진 팀이"],["이번 주말","합정역"],["오늘은","떡볶이"],["밥 먹고","게임 한 판"],["N분의 1","깔끔하게"],["일요일 낮","성수역"]];let an=0;
const pu=$("pu"),so=$("so"),pl=Pull($("pl"),{side:true,lines:AN[0],onend:end});function end(){pu.disabled=false;pu.textContent="한 번 더 뽑기"}
const go=()=>{pu.disabled=true;pu.textContent="뽑는 중";return pl.play(AN[an++%AN.length]).catch(()=>{pu.disabled=false;pu.textContent="돌려 보기"})};
pu.onclick=()=>{const q=go();q.then&&q.then(()=>{if(calm)end()})};so.onclick=()=>{const b=so.getAttribute("aria-pressed")!=="true";so.setAttribute("aria-pressed",b);so.textContent=b?"소리 끄기":"소리 켜기";pl.sound(b)};
if(calm)an=1;else{let t=0;new IntersectionObserver((e,o)=>{if(e[0].isIntersecting&&!t){t=1;o.disconnect();setTimeout(go,500)}},{threshold:.35}).observe($("pl"))}
/* 3. 노선도 */
const C=["#E4572E","#1557FF","#8A3FFC","#007A45"],D0=["노원","부평","수원","마곡"];$("ins").innerHTML=D0.map((n,i)=>`<label><i style="background:${C[i]}"></i><input value="${n}" maxlength="24" aria-label="친구 ${i+1} 출발역" autocomplete="off"><b></b></label>`).join("");const ip=[...$("ins").querySelectorAll("input")];
let shown=0;new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){o.disconnect();shown=1;map()}},{threshold:.45}).observe($("mcv"));
function map(){const I=ip.map(x=>Metro.find(x.value)),b=I.findIndex(j=>j<0);if(b>=0){const l=Metro.like(ip[b].value);$("me").textContent=`'${ip[b].value}' 역을 못 찾았어요.${l.length?" 혹시 "+l.join(", ")+"?":""}`;return}$("me").textContent="";const B=Metro.solve(I)[0];$("mx").textContent=Math.max(...B.t)+"분";document.querySelector(".mt h2").firstChild.textContent=Metro.S[I[B.t.indexOf(Math.max(...B.t))]][0]+" 사는 친구도";ip.forEach((x,i)=>x.nextElementSibling.textContent=B.t[i]+"분");(shown?Metro.play:Metro.draw)($("mcv"),I,I.map(j=>Metro.S[j][0]),B.j,C);$("mcv").setAttribute("aria-label",`만날 역은 ${Metro.name(B.j)}`)}
ip.forEach(x=>x.onchange=map);(document.fonts?document.fonts.load('800 40px "Pretendard Variable"',"역"):Promise.resolve()).then(map,map);
/* 4. 골라 쓰기: 화면에 들어오면 캡슐이 떨어져 튕긴다 */
document.querySelectorAll(".tl ul").forEach(ul=>{[...ul.children].forEach((l,i)=>l.style.setProperty("--i",i));if(!calm){ul.classList.add("wait");new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){o.disconnect();ul.classList.remove("wait");ul.classList.add("in");setTimeout(()=>ul.classList.remove("in"),2000)}},{threshold:.12}).observe(ul)}});
/* 5. 이용 현황: 방문 기록을 센 실제 숫자. 못 받으면 숨긴다. 도구별 숫자는 10명부터 */
const F=n=>Number(n).toLocaleString("ko-KR"),st=$("st"),no=$("nowon");let got=0;
const stat=()=>{if(document.hidden)return;fetch(M.API.replace(/moim$/,"moim-stats")).then(r=>r.ok?r.json():Promise.reject()).then(d=>{got=1;st.classList.remove("off");st.querySelectorAll("[data-s]").forEach(x=>{const k=x.dataset.s,n=k==="live"||k==="today"||k==="total"?Math.max(1,d[k]):d[k];x.textContent=F(n)+(k==="rooms"?"개":"명")});document.querySelectorAll("[data-n]").forEach(x=>{const n=d.tools[x.dataset.n]||0;x.hidden=n<10;x.textContent=F(n)+"명 사용"});no.textContent=d.live>2?`지금 ${F(d.live)}명이 쓰고 있어요`:`지금까지 ${F(d.total)}명이 썼어요`;no.classList.toggle("on",d.live>2)}).catch(()=>{if(!got)st.classList.add("off")})};
stat();setInterval(stat,60000);document.addEventListener("visibilitychange",stat)
})();

/* 로그인이 켜진 뒤에는 가입 안내를 바꾼다 */
(()=>{const q=document.getElementById("qj");if(!q)return;q.closest("details").addEventListener("toggle",()=>fetch(Moim.API.replace(/moim$/,"moim-talk"),{method:"POST",headers:{"content-type":"application/json"},body:'{"a":"hi"}'}).then(r=>r.json()).then(r=>{if(r.gate)q.textContent="네, 처음 한 번만요. 링크를 누르고 별명이랑 출발역을 적은 다음 카카오로 가입하면 적던 데서 이어져요. 전화번호랑 이메일은 안 받고 앱도 안 깔아요."}).catch(()=>{}),{once:true})})();
