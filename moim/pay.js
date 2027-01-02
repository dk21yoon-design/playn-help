/* 정산 계산. 차수별로 낸 사람과 같이 먹은 사람이 달라도 한 번에 맞춘다. 방과 도구가 같이 쓴다 */
(g=>{
/* R: [{amt,payer,who:[이름]}]. 낸 사람이 같이 먹었으면 100원 밑은 낸 사람이 낸다. 안 먹었으면 1원까지 나눈다 */
function solve(R,unit=100){const owe={},paid={},add=(o,k,v)=>o[k]=(o[k]||0)+v;let sum=0;
for(const r of R){const n=r.who.length;if(!n||!(r.amt>0))continue;sum+=r.amt;add(paid,r.payer,r.amt);
if(r.who.includes(r.payer)){const s=Math.floor(r.amt/n/unit)*unit;for(const w of r.who)add(owe,w,w===r.payer?r.amt-s*(n-1):s)}
else{const s=Math.floor(r.amt/n),x=r.amt-s*n;r.who.forEach((w,i)=>add(owe,w,s+(i<x?1:0)))}}
const P=[...new Set([...Object.keys(paid),...Object.keys(owe)])],net=P.map(k=>({k,v:(paid[k]||0)-(owe[k]||0)})),moves=[],send=(d,c)=>{const v=Math.min(-d.v,c.v);d.v+=v;c.v-=v;moves.push({from:d.k,to:c.k,amt:v})};
for(const d of net)if(d.v<0){const c=net.find(c=>c.v===-d.v);if(c)send(d,c)}
for(;;){const c=net.reduce((a,b)=>b.v>a.v?b:a,{v:0}),d=net.reduce((a,b)=>b.v<a.v?b:a,{v:0});if(!c.v||!d.v)break;send(d,c)}
return{sum,owe,paid,moves}}
const won=n=>n.toLocaleString("ko-KR")+"원";
/* 단톡방에 붙일 글 */
const text=(t,R,nm,X=[],N=[])=>{const r=solve([...R,...X]);return`💸 ${t} 정산\n\n${R.map(x=>`${x.name} ${won(x.amt)} (${x.fund==="bet"?`${x.who.includes(x.payer)?"":nm(x.payer)+" 결제, "}내기 진 ${x.who.map(nm).join(", ")}`:`${nm(x.payer)} 결제, ${x.who.length}명`})`).concat(N).join("\n")}\n\n${r.moves.length?r.moves.map(m=>`${nm(m.from)} → ${nm(m.to)} ${won(m.amt)}`).join("\n"):"서로 보낼 돈이 없어요"}`};
g.Pay={solve,text,won}})(typeof window==="undefined"?globalThis:window);
