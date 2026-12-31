/* 내전 5:5 팀 짜기. 10명을 5:5로 나누는 126가지 × 자리 배정 120×120 = 1,814,400가지를 전부 비교한다 */
(function(root){
const TIERS=["아이언","브론즈","실버","골드","플래티넘","에메랄드","다이아","마스터","그랜드마스터","챌린저"];
const LANES=["탑","정글","미드","원딜","서폿"];
const TOP={마스터:28,그랜드마스터:31,챌린저:34};
/* 티어 점수: 아이언 4 = 0, 한 단계(예: 골드 3 → 골드 2)에 1점 */
function score(t,d){if(t==="언랭")return score("골드",4);if(t in TOP)return TOP[t];return TIERS.indexOf(t)*4+(4-d)}
const label=p=>p.tier in TOP||p.tier==="언랭"?p.tier:`${p.tier} ${p.div}`;
const PERM=[];(function f(a,r){if(!r.length)return PERM.push(a);r.forEach((x,i)=>f([...a,x],r.filter((_,j)=>j!==i)))})([],[0,1,2,3,4]);
const SPLIT=[];for(let m=0;m<1024;m++){if(!(m&1))continue;let c=0;for(let i=0;i<10;i++)c+=m>>i&1;if(c===5)SPLIT.push(m)}
/* 자리 부담: 주 라인 0, 부 라인 1, 상관없음 0, 못 하는 라인 9 */
const pain=(p,l)=>p.main==="상관없음"||p.main===LANES[l]?0:p.sub==="상관없음"||p.sub===LANES[l]?1:9;
function solve(ps,opt){opt=opt||{};const S=ps.map(p=>score(p.tier,p.div)),keep=opt.keep||3,out=[];let seen=0,fit=0;
  const ok=m=>!(opt.apart&&(m>>opt.apart[0]&1)===(m>>opt.apart[1]&1))&&!(opt.together&&(m>>opt.together[0]&1)!==(m>>opt.together[1]&1));
  const push=r=>{const same=out.findIndex(x=>x.m===r.m);if(same>=0){if(out[same].c<=r.c)return;out.splice(same,1)}
    let i=out.length;while(i&&out[i-1].c>r.c)i--;out.splice(i,0,r);if(out.length>keep)out.pop()};
  for(const m of SPLIT){if(!ok(m))continue;const A=[],B=[];for(let i=0;i<10;i++)(m>>i&1?A:B).push(i);
    const sum=A.reduce((a,i)=>a+S[i],0)-B.reduce((a,i)=>a+S[i],0);
    if(opt.aram){seen++;fit++;push({m,c:Math.abs(sum),sum:Math.abs(sum),A,B});continue}
    const P=T=>PERM.map(q=>{let c=0;for(let l=0;l<5;l++)c+=pain(ps[T[q[l]]],l);return{t:q.map(x=>T[x]),c}});
    const pa=P(A),pb=P(B);
    for(const a of pa)for(const b of pb){seen++;if(a.c<9&&b.c<9)fit++;let gap=0,big=0;for(let l=0;l<5;l++){const g=Math.abs(S[a.t[l]]-S[b.t[l]]);gap+=g;if(g>big)big=g}
      /* 못 하는 라인은 되도록 안 보내고, 팀 합계 차이, 제일 크게 벌어진 라인, 라인 차이 합 순으로 줄인다 */
      const c=(a.c+b.c>=9?1000*Math.floor((a.c+b.c)/9):0)+Math.abs(sum)*3+big*4+gap*2+(a.c+b.c)%9*1.5;
      if(out.length<keep||c<out[out.length-1].c||out.some(x=>x.m===m&&c<x.c))push({m,c,sum:Math.abs(sum),gap,big,off:a.c+b.c,A:a.t,B:b.t})}}
  return{best:out,seen,fit}}
/* 붙여넣기: "민수 골드2 미드 정글" 같은 줄을 읽는다 */
const TA=[["그랜드마스터|그마|gm","그랜드마스터"],["챌린저|챌","챌린저"],["마스터|마","마스터"],["다이아몬드|다이아|다","다이아"],["에메랄드|에메|에","에메랄드"],["플래티넘|플래|플레|플","플래티넘"],["골드|골","골드"],["실버|실","실버"],["브론즈|브","브론즈"],["아이언|아","아이언"],["언랭크|언랭|배치","언랭"]];
const LA={탑:"탑",정글:"정글",미드:"미드",원딜:"원딜",바텀:"원딜",서폿:"서폿",서포터:"서폿",서포트:"서폿",상관없음:"상관없음",아무데나:"상관없음"};
function parse(txt){return String(txt).split(/\n/).map(x=>x.trim()).filter(Boolean).slice(0,10).map(line=>{const p={name:"",tier:"",div:4,main:"상관없음",sub:"상관없음"},ln=[];
  let w=line.replace(/^\d+[.)]\s*/,"").split(/[\s,\/|·]+/).filter(Boolean);
  w.forEach((x,i)=>{if(i===0&&w.length>1){p.name=x;return}
    if(LA[x]){ln.push(LA[x]);return}
    if(/^[1-4]$/.test(x)&&p.tier){p.div=+x;return}
    if(!p.tier)for(const[re,t]of TA){const m=x.toLowerCase().match(new RegExp(`^(?:${re})([1-4])?$`));if(m){p.tier=t;if(m[1])p.div=+m[1];return}}
    if(!p.name)p.name=x});
  if(w.length===1&&!p.name)p.name=w[0];
  if(ln[0])p.main=ln[0];if(ln[1])p.sub=ln[1];return p})}
const api={TIERS,LANES,score,label,solve,parse,SPLIT,PERM};
if(typeof module!=="undefined")module.exports=api;else root.Naejeon=api;
})(this);
