// 차 나누기: 사람마다 '집을 나와 목적지에 닿을 때까지' 걸리는 시간을 더해 가장 작은 배치를 찾는다
const STOP=10,K=1.1;
const CI=C.map(c=>N[c]);
function solve(mem,o){
  const dr=mem.filter(m=>m.seats>0),ps=mem.filter(m=>!m.seats),n=ps.length,k=dr.length;
  if(!k)return{err:'차주가 없어요. 차 있는 분을 넣어 주세요.'};
  const cap=dr.map(d=>d.seats-1),room=cap.reduce((a,b)=>a+b,0);
  if(n>room)return{err:`자리가 ${n-room}개 모자라요. 차를 더 넣거나 자리 수를 늘려 주세요.`};
  if(!n)return{err:'같이 탈 사람이 들어오면 여기에 배치가 나와요.'};
  const w=o.mode=='driver'?6:1,P=ps.map(p=>TM[N[p.station]]),pen=t=>t+Math.max(0,t-45),E=C.map((_,m)=>DE[CI[m]][o.dest]*K);
  const H=dr.map(d=>({d:DR[N[d.station]],e:DE[N[d.station]][o.dest]*K}));
  // 차마다 들를 수 있는 길. a=첫 번째 역, b=두 번째 역(-1이면 한 곳), ga·gb=그 역에서 목적지까지
  const R=H.map(h=>{const r=[];for(let a=0;a<C.length;a++){const x=h.d[a]*K;r.push({a,b:-1,ga:E[a],gb:0,car:x+STOP+E[a]});
    if(o.two&&o.mode!='one')for(let b=0;b<C.length;b++)if(b!=a){const y=DR[CI[a]][b]*K+STOP,c=x+STOP+y+E[b];if(c<=h.e+75)r.push({a,b,ga:y+E[b],gb:E[b],car:c})}}return r});
  const memo=dr.map(()=>new Map());
  const cost=(c,set)=>{const key=set.join();let v=memo[c].get(key);if(v)return v;
    if(!set.length)v={c:H[c].e*w,r:null};else{v={c:1e9};for(const r of R[c]){let s=r.car*w;for(const i of set){const x=pen(P[i][r.a])+r.ga;s+=r.b<0?x:Math.min(x,pen(P[i][r.b])+r.gb);if(s>=v.c)break}
      if(s<v.c-1e-9)v={c:s,r}}}
    memo[c].set(key,v);return v};
  let best={c:1e9};
  if(o.mode=='one'){
    for(let a=0;a<C.length;a++){let s=0;for(const h of H)s+=h.d[a]*K+STOP+E[a];for(const p of P)s+=pen(p[a])+E[a];if(s<best.c)best={c:s,a}}
    const g=dr.map(()=>[]);let c=0;for(let i=0;i<n;i++){let t=0;while(g[c].length>=cap[c]&&t++<k)c=(c+1)%k;g[c].push(i);c=(c+1)%k}
    best={g,r:g.map((s,c)=>R[c][best.a])}
  }else{
    const total=g=>g.reduce((s,x,c)=>s+cost(c,x).c,0);
    if(k==1)best={g:[ps.map((_,i)=>i)]};
    else if(k==2&&n<=11){for(let m=0;m<1<<n;m++){const g=[[],[]];for(let i=0;i<n;i++)g[m>>i&1].push(i);if(g[0].length>cap[0]||g[1].length>cap[1])continue;const c=total(g);if(c<best.c-1e-9)best={c,g}}}
    else{let sd=7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
      for(let t=0;t<14;t++){const z=dr.map(()=>[]);ps.map((_,i)=>i).sort(()=>rnd()-.5).forEach(i=>{const f=z.map((x,c)=>c).filter(c=>z[c].length<cap[c]);z[f[rnd()*f.length|0]].push(i)});
        const nz=a=>a.sort((x,y)=>x-y);z.forEach(nz);let cur=total(z),go=true;
        while(go){go=false;for(let a=0;a<k&&!go;a++)for(let b=0;b<k&&!go;b++)if(a!=b)for(const i of z[a]){const base=cost(a,z[a]).c+cost(b,z[b]).c,A=z[a].filter(x=>x!=i);
          if(z[b].length<cap[b]){const B=nz([...z[b],i]);if(cost(a,A).c+cost(b,B).c<base-1e-6){z[a]=A;z[b]=B;go=true;break}}
          for(const j of z[b]){const A2=nz([...A,j]),B2=nz([...z[b].filter(x=>x!=j),i]);if(cost(a,A2).c+cost(b,B2).c<base-1e-6){z[a]=A2;z[b]=B2;go=true;break}}if(go)break}
          if(go)cur=total(z)}
        if(cur<best.c-1e-9)best={c:cur,g:z.map(x=>[...x])}}}
    best.r=best.g.map((s,c)=>cost(c,s).r);
  }
  const rest=E=>E>120?20:0;
  const cars=best.g.map((s,c)=>{const r=best.r[c],h=H[c];if(!r||(!s.length&&o.mode!='one'))return{d:dr[c],stops:[],ride:h.e+rest(h.e),extra:0};
    const ra=rest(r.b<0?E[r.a]:E[r.b]),pick=i=>r.b<0||pen(P[i][r.a])+r.ga<=pen(P[i][r.b])+r.gb;
    const mk=(m,g,f)=>({m,name:C[m],go:g+ra,who:s.filter(f).map(i=>({p:ps[i],t:P[i][m]})).sort((x,y)=>x.t-y.t)});
    let st=[mk(r.a,r.ga,pick)];if(r.b>=0)st.push(mk(r.b,r.gb,i=>!pick(i)));
    const alt=r.b<0&&o.mode!='one'?R[c].filter(q=>q.b<0&&q.a!=r.a).map(q=>({n:C[q.a],c:q.car*w+s.reduce((z,i)=>z+pen(P[i][q.a])+q.ga,0),x:Math.max(...s.map(i=>P[i][q.a]))})).sort((a,b)=>a.c-b.c).slice(0,3):[];
    return{d:dr[c],stops:st,home:h.d[r.a]*K,ride:r.car+ra,extra:Math.max(0,r.car-h.e),alt}});
  let sum=0,max=0;cars.forEach(c=>{sum+=c.ride;c.stops.forEach(s=>s.who.forEach(q=>{sum+=q.t+s.go;max=Math.max(max,q.t)}))});
  return{cars,sum,max,avg:sum/mem.length};
}
