/* 업데이트 소식. news.json 맨 위에 한 줄을 넣으면 첫 화면과 /moim/news/ 에 같이 나온다. k: want 요청 반영(r 요청 받은 때) · fix 고침 · new 새로 나옴 */
window.News=(()=>{const E=Moim.esc,T={want:"요청 반영",fix:"고쳤어요",new:"새로 나왔어요"},at=s=>Date.parse(s+":00+09:00"),day=s=>{const[,m,d]=s.slice(0,10).split("-").map(Number);return`${m}월 ${d}일`};
const ago=s=>{const m=(Date.now()-at(s))/6e4;return m<2?"방금":m<60?Math.floor(m)+"분 전":m<1440?Math.floor(m/60)+"시간 전":day(s)},took=x=>{const m=Math.round((at(x.t)-at(x.r))/6e4);return m<60?m+"분":m<1440?Math.floor(m/60)+"시간"+(m%60?" "+m%60+"분":""):Math.floor(m/1440)+"일"};
const row=(x,full)=>`<li><time datetime="${E(x.t)}+09:00">${full?E(x.t.slice(11)):ago(x.t)}</time><div><span class="ut ${E(x.k)}">${T[x.k]||""}${x.r?" · "+took(x)+" 만에":""}</span><b>${E(x.h)}</b>${x.p?`<p>${E(x.p)}</p>`:""}${x.u&&x.u.startsWith("/")?`<a href="${E(x.u)}" data-track="moim:news:go">${E(x.l)}</a>`:""}</div></li>`;
const get=()=>fetch("/moim/news.json",{cache:"no-cache"}).then(r=>r.json()).then(L=>L.filter(x=>at(x.t)<=Date.now()+6e5));
return{get,row,day}})();
(()=>{const h=document.getElementById("nl"),p=document.getElementById("nall");if(h)News.get().then(L=>{h.innerHTML=L.slice(0,4).map(x=>News.row(x)).join("")}).catch(()=>{document.getElementById("news").hidden=true});
if(p)News.get().then(L=>{const G={};L.forEach(x=>(G[x.t.slice(0,10)]=G[x.t.slice(0,10)]||[]).push(x));p.innerHTML=Object.keys(G).sort().reverse().map(d=>`<section><h2>${News.day(d)}</h2><ul class="nl">${G[d].map(x=>News.row(x,1)).join("")}</ul></section>`).join("")}).catch(()=>{p.innerHTML="<p>소식을 못 불러왔어요. 새로 고쳐 주세요.</p>"})})();
