/* 전국 밥집·술집·놀 곳. 자료: 소상공인시장진흥공단 상가(상권)정보 2026년 9월(이용허락범위 제한 없음), 무한리필 가격은 저장맵
   Spot.find({la,lo,stage,kinds,n}) → 가까운 순서 [{n,k,la,lo,d,g,p?,id?}]. 위치는 이 기기 안에서만 계산하고 서버로 보내지 않는다 */
window.Spot=(()=>{const B="/moim/spot/",V="?v=0102n",M={};let X=null;const idx=()=>X||(X=fetch(B+"index.json"+V).then(r=>{if(!r.ok)throw 0;return r.json()}).catch(e=>{X=null;throw e}));
const m=(a,b,c,d)=>Math.hypot((a-c)*1.11,(b-d)*.885),box=(t,a,b)=>m(a,b,Math.max(t[1],Math.min(a,t[3])),Math.max(t[2],Math.min(b,t[4])));
const tile=(s,t)=>{const k=s+t[0];return M[k]||(M[k]=fetch(B+k+".txt"+V).then(r=>{if(!r.ok)throw 0;return r.text()}).then(x=>{const L=x.split("\n"),D=L[0].split("|");return L.slice(1).map(l=>{const[n,k,a,b,g]=l.split("\t");return{n,k:+k,la:t[1]+parseInt(a,36),lo:t[2]+parseInt(b,36),g:D[parseInt(g,36)]}})}).catch(e=>{delete M[k];throw e}))};
const nz=t=>t.replace(/[\s·&().,'-]/g,"");
/* ok: 가게를 거르는 함수, far: 이 거리(m)보다 먼 칸은 안 읽는다 */
async function find({la,lo,stage,kinds,n=5,ok=null,far=1e9}){const I=await idx(),a=Math.round(la*1e5),b=Math.round(lo*1e5),want=kinds&&kinds.length?new Set(kinds):null,T=I.t[stage].map(t=>[box(t,a,b),t]).sort((x,y)=>x[0]-y[0]);let R=[];
if(stage===0&&want&&want.has(17))R=I.m.map(f=>({n:f[0],k:17,la:f[1],lo:f[2],ap:f[3],p:f[4],w:f[5],id:f[6],s:f[7],g:"",d:m(a,b,f[1],f[2])}));if(ok)R=R.filter(ok);const own=R.slice();
for(let i=0;i<T.length;i+=3){if(T[i][0]>far)break;R.sort((x,y)=>x.d-y.d);if(R.length>=n&&R[n-1].d<=T[i][0])break;const G=await Promise.all(T.slice(i,i+3).map(t=>tile(stage,t[1])));for(const L of G)for(const f of L){if(want&&!want.has(f.k)||ok&&!ok(f))continue;const c=own.find(o=>m(o.la,o.lo,f.la,f.lo)<60&&(nz(f.n).includes(nz(o.n))||nz(o.n).includes(nz(f.n))));if(c){c.g=f.g;continue}R.push({...f,d:m(a,b,f.la,f.lo)})}}
return R.filter(f=>f.d<=far).sort((x,y)=>x.d-y.d).slice(0,n).map(f=>({...f,kn:I.k[f.k][0],la:f.la/1e5,lo:f.lo/1e5,d:Math.round(f.d)}))}
const walk=d=>{const t=Math.max(1,Math.round(d*1.3/67));return t<=30?`걸어서 ${t}분`:`${(d/1000).toFixed(1)}km`},url=f=>f.id?`https://map.naver.com/p/entry/place/${f.id}`:"https://map.naver.com/p/search/"+encodeURIComponent(f.n+(f.g?" "+f.g:""));
return{idx,find,walk,url,SRC:"가게 자료는 소상공인시장진흥공단 상가정보(2026년 9월)예요. 그 뒤에 문을 닫은 집이 있을 수 있으니 영업시간은 네이버 지도에서 확인하세요."}})();
