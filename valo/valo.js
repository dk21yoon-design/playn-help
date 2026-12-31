/* 발로란트 5:5 팀 짜기. 10명을 나누는 126가지를 전부 보고 역할 네 가지가 두 팀에 다 있는지, 티어 합과 제일 잘하는 사람끼리 차이를 비교한다 */
(function(root){
const TIERS=["아이언","브론즈","실버","골드","플래티넘","다이아","초월자","불멸","레디언트"],ROLES=["타격대","척후대","전략가","감시자"];
const score=(t,d)=>t==="레디언트"?24:t==="언랭"?score("골드",1):TIERS.indexOf(t)*3+(d-1);
const label=p=>p.tier==="레디언트"||p.tier==="언랭"?p.tier:`${p.tier} ${p.div}`;
const SPLIT=[];for(let m=1;m<1024;m+=2){let c=0;for(let i=0;i<10;i++)c+=m>>i&1;if(c===5)SPLIT.push(m)}
const can=(p,r)=>p.main===ROLES[r]?0:p.main==="상관없음"||p.sub==="상관없음"?1:p.sub===ROLES[r]?1.2:null;
/* 한 팀에서 네 역할을 서로 다른 네 명에게 맡긴다. 빈 역할은 9점 */
function seat(ps,T){let best=null;(function f(r,used,a,c){if(best&&c>=best.c)return;if(r===4){best={c,a:a.slice(),miss:a.filter(x=>x<0).length};return}
  T.forEach((i,k)=>{if(used>>k&1)return;const w=can(ps[i],r);if(w===null)return;a.push(i);f(r+1,used|1<<k,a,c+w);a.pop()});
  a.push(-1);f(r+1,used,a,c+9);a.pop()})(0,0,[],0);return best}
function solve(ps,o){o=o||{};const S=ps.map(p=>score(p.tier,p.div)),out=[];let full=0;
  for(const m of SPLIT){if(o.apart&&(m>>o.apart[0]&1)===(m>>o.apart[1]&1))continue;if(o.together&&(m>>o.together[0]&1)!==(m>>o.together[1]&1))continue;
    const A=[],B=[];for(let i=0;i<10;i++)(m>>i&1?A:B).push(i);const by=(x,y)=>S[y]-S[x];A.sort(by);B.sort(by);
    const a=seat(ps,A),b=seat(ps,B),miss=a.miss+b.miss;if(!miss)full++;
    const sum=Math.abs(A.reduce((t,i)=>t+S[i],0)-B.reduce((t,i)=>t+S[i],0)),top=Math.abs(S[A[0]]-S[B[0]]);let gap=0;for(let k=1;k<5;k++)gap+=Math.abs(S[A[k]]-S[B[k]]);
    out.push({m,A,B,a:a.a,b:b.a,miss,sum,top,c:miss*200+sum*6+top*4+gap+(a.c+b.c)%9*.8})}
  out.sort((x,y)=>x.c-y.c);return{all:out,best:out.slice(0,3),seen:out.length,full}}
const TA=[["레디언트|레디|래디","레디언트"],["불멸|불","불멸"],["초월자|초월|초","초월자"],["다이아몬드|다이아|다","다이아"],["플래티넘|플래|플레|플","플래티넘"],["골드|골","골드"],["실버|실","실버"],["브론즈|브","브론즈"],["아이언|아","아이언"],["언랭크|언랭|배치","언랭"]];
const RA={타격대:"타격대",타격:"타격대",듀얼:"타격대",척후대:"척후대",척후:"척후대",정찰:"척후대",전략가:"전략가",전략:"전략가",연막:"전략가",감시자:"감시자",감시:"감시자",상관없음:"상관없음",아무거나:"상관없음"};
function parse(t){return String(t).split(/\n/).map(x=>x.trim()).filter(Boolean).slice(0,10).map(l=>{const p={name:"",tier:"",div:1,main:"상관없음",sub:"상관없음"},r=[],w=l.replace(/^\d+[.)]\s*/,"").split(/[\s,\/|·]+/).filter(Boolean);
  w.forEach((x,i)=>{if(i===0){p.name=x;return}if(RA[x]){r.push(RA[x]);return}if(/^[1-3]$/.test(x)&&p.tier){p.div=+x;return}
    if(!p.tier)for(const[re,n]of TA){const m=x.match(new RegExp(`^(?:${re})([1-3])?$`));if(m){p.tier=n;if(m[1])p.div=+m[1];return}}});
  if(r[0]){p.main=r[0];p.sub=r[1]||r[0]}return p})}
const api={TIERS,ROLES,score,label,solve,parse,seat};if(typeof module!=="undefined")module.exports=api;else root.Valo=api})(this);
