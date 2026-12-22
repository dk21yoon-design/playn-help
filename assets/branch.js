/* 지점 페이지 공통: 요금 계산기 + 예약 버튼. 지점은 <html data-branch data-b> 로 구분 */
(function(){const BRN=document.documentElement.dataset.branch,$=i=>document.getElementById(i),ymd=d=>d.toISOString().slice(0,10),add=(s,n)=>ymd(new Date(new Date(s+"T00:00:00Z").getTime()+n*864e5));let M=null;
const TN={A:"평일",B:"금요일·공휴일 전날",C:"토요일·연휴 중",D:"일요일·공휴일 당일"};
function tier(d){if((M.force_c||[]).includes(d.slice(5)))return"C";const off=x=>(M.holidays||[]).includes(x)||[0,6].includes(new Date(x+"T00:00:00Z").getUTCDay());const a=off(d),b=off(add(d,1));return!a&&!b?"A":!a&&b?"B":a&&b?"C":"D"}
function calc(){if(!M)return;const d=$("pcD").value,k=$("pcK").value,n=Math.max(1,Math.min(BRN==="연트럴파크점"?7:16,+$("pcN").value||1)),o=$("pcO");if(!d){o.textContent="날짜를 골라주세요";return}
const t=tier(d),base=M.prices?.[BRN]?.[k]?.[t];if(!base){o.textContent="요금은 010-8339-5818로 문의해 주세요";return}
const extra=Math.max(0,n-5)*20000,bbq=$("pcB").checked?n*10000:0,tot=base+extra+bbq,per=Math.ceil(tot/n/100)*100;
o.innerHTML=`<span class="tier">${TN[t]} 요금</span> 총 <b>${tot.toLocaleString()}원</b><br><span class="per">${n}명이면 1인 <b>${per.toLocaleString()}원</b></span><br><small>기본 ${base.toLocaleString()}원${extra?` + 인원 추가 ${extra.toLocaleString()}원`:""}${bbq?` + 바베큐 ${bbq.toLocaleString()}원`:""} · 보증금 별도(퇴실 후 환급)</small>`}
const t0=new Date(Date.now()+9*36e5);$("pcD").value=ymd(t0);$("pcD").min=ymd(t0);["pcD","pcK","pcN","pcB"].forEach(i=>$(i).addEventListener("input",calc));
fetch("https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-posts?meta=1").then(r=>r.json()).then(j=>{M=j;calc()}).catch(()=>{$("pcO").textContent="요금표를 참고해 주세요"})})();
;(function(){var a=document.querySelector('.pcalc a.btn');if(!a)return;var up=function(){var d=document.getElementById('pcD'),k=document.getElementById('pcK'),n=document.getElementById('pcN');var u=new URLSearchParams({b:document.documentElement.dataset.b});if(d&&d.value)u.set('date',d.value);if(k&&k.value)u.set('pkg',k.value);if(n&&n.value)u.set('people',n.value);a.href='/book/?'+u.toString()};['pcD','pcK','pcN'].forEach(function(i){var e=document.getElementById(i);if(e)e.addEventListener('input',up)});up()})()
