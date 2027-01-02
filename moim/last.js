/* 막차: 집까지 가는 마지막 열차를 거꾸로 계산한다. metro.js 다음에 불러온다.
   자료: 서울교통공사 지하철 호선별 첫차와 막차 정보(1~9호선, 2027-01-02 받음). 이 표에는 역마다 마지막 열차 한 대만 있어서
   갈아타는 시각이 빠듯하면 열차 간격 12분을 빼고 잡는다(실제보다 이르게 나온다).
   Last.load() → Last.home(출발역 번호, 집 역 번호, 요일 1평일 2토 3일) → {t:분(24시 넘으면 1440+), legs} 또는 null */
window.Last=(()=>{let X=null,C={};const GAP=12,SWAP=5;const load=()=>X||(X=fetch("/moim/last.json?v=0102l").then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{d.N={};for(const l in d.E)for(const u of"12"){const m=new Map();for(const[a,b,c]of d.E[l]){const[x,y]=u==="1"?[a,b]:[b,a];(m.get(x)||m.set(x,[]).get(x)).push([y,c])}d.N[l+u]=m}d.T={};for(const l in d.D)for(const k in d.D[l])d.T[l+k]=new Map(d.D[l][k].map(r=>[r[0],r]));d.L={};for(const l in d.E){const s=new Set(d.E[l].flatMap(e=>[e[0],e[1]]));d.L[l]=[...s]}return X=d}).catch(e=>{X=null;throw e}));
/* 한 방향으로 달리는 선로에서 s부터 모든 역까지의 길 */
const tree=(k,s)=>{const q=k+"|"+s;if(C[q])return C[q];const d=new Map([[s,0]]),p=new Map(),Q=[s];while(Q.length){let n=0;for(let i=1;i<Q.length;i++)if(d.get(Q[i])<d.get(Q[n]))n=i;const u=Q.splice(n,1)[0];for(const[v,c]of X.N[k].get(u)||[])if(!d.has(v)||d.get(v)>d.get(u)+c){d.set(v,d.get(u)+c);p.set(v,u);if(!Q.includes(v))Q.push(v)}}return C[q]={d,p}};
const way=(k,s,e)=>{const t=tree(k,s);if(!t.d.has(e))return null;const o=[e];while(o[0]!==s)o.unshift(t.p.get(o[0]));return o};
/* s에서 a까지 한 번에 가는 마지막 열차가 s를 떠나는 시각. 가는 길의 역마다 마지막 열차를 보고, 그 열차가 s를 지나왔고 a까지 가면 쓴다 */
const leg=(l,w,s,a)=>{const q="L"+l+w+"|"+s+"|"+a;if(q in C)return C[q];let b=null;for(const u of"12"){const k=l+u,P=way(k,s,a),T=X.T[l+w+u];if(!P||!T)continue;const ride=tree(k,s).d;for(const z of P){if(z===a)break;const r=T.get(z);if(!r)continue;const W=z===r[3]?[z]:way(k,z,r[3]);if(!W||!W.includes(a))continue;if(z!==s){if(r[2]<0)continue;const O=way(k,r[2],z);if(!O||!O.includes(s))continue}const t=r[1]-ride.get(z);if(!b||t>b.t)b={t,ride:ride.get(a),u,to:r[3]}}}return C[q]=b};
/* 집에서부터 거꾸로, 가장 늦게 떠나도 되는 시각이 큰 역부터 정한다 */
const home=(from,to,w)=>{if(from===to)return{t:1e9,legs:[]};const V=new Map([[to,{v:1e9,n:0}]]),S=new Set();for(;;){let j=-1;for(const[k,x]of V)if(!S.has(k)&&(j<0||x.v>V.get(j).v))j=k;if(j<0)return null;if(j===from)break;S.add(j);const J=V.get(j);if(J.n>3)continue;const lim=j===to?1e9:J.v-SWAP;for(const l in X.L){if(!X.L[l].includes(j))continue;for(const s of X.L[l]){if(S.has(s))continue;const g=leg(l,w,s,j);if(!g)continue;const v=Math.floor(g.t+g.ride<=lim?g.t:Math.min(g.t,lim-g.ride-GAP)),o=V.get(s);if(!o||v>o.v||(v===o.v&&J.n+1<o.n))V.set(s,{v,n:J.n+1,l,to:j,end:g.to,ride:g.ride})}}}
const L=[];let s=from;while(s!==to){const x=V.get(s);L.push({l:x.l,from:s,to:x.to,end:x.end,t:x.v,ride:x.ride});s=x.to}return{t:L[0].t,legs:L}};
const hm=t=>{t=((t%1440)+1440)%1440;const h=Math.floor(t/60),m=t%60;return`${h<4?h?"새벽":"밤":h<12?"오전":h<18?"오후":"밤"} ${h%12||12}시${m?" "+m+"분":""}`};
/* 지금이 어느 영업일인가: 새벽 4시 전은 어제 */
const now=(d=new Date())=>{const k=new Date(d.getTime()+9*36e5),h=k.getUTCHours();let m=h*60+k.getUTCMinutes()+k.getUTCSeconds()/60;let day=k.getUTCDay();if(h<4){m+=1440;day=(day+6)%7}return{m,w:day===0?3:day===6?2:1}};
/* 서울 중형택시 예상 요금(서울시 2026-04-03 안내): 1.6km 4,800원, 131m마다 100원, 22~23시·02~04시 20%, 23~02시 40%. 길은 직선거리의 1.35배, 신호 대기를 거리 요금의 12%로 본다 */
const taxi=(km,t)=>{const h=Math.floor((((t%1440)+1440)%1440)/60),x=h>=23||h<2?[6700,140]:h===22||h===2||h===3?[5800,120]:[4800,100],d=km*1.35;return Math.round((x[0]+Math.max(0,d-1.6)*1000/131*x[1]*1.12)/100)*100};
return{load,home,hm,now,taxi,lines:()=>X.L}})();
