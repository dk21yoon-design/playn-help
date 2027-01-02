import {T,TL,L,E,el,pop,lin,io,ou,bk,mix,cl,sc,M,man,rbox,tex,txt,flat,screen,desk,sh,phone,common,finale,at,look,draw} from './lib.js';
const S=L.map(l=>l.s-.05);
const SP=['RTX 4060','GTX 1660','GTX 1050 Ti','내장 그래픽'],CO=[0x5b8cff,0x25c58a,0xf0b53a,0xff6a5a];
const scr=(k,i)=>tex(640,400,(g,w,h)=>{g.fillStyle=k==='x'?'#7d1228':k==='o'?'#0c5c3c':'#201a62';g.fillRect(0,0,w,h);if(k==='s'){txt(g,SP[i],w/2,h/2-20,i===2?92:100,'#fff');txt(g,i===3?'사무용 노트북':'그래픽카드',w/2,h/2+92,46,'#FFB547',800)}
 if(k==='x'){g.strokeStyle='#fff';g.lineWidth=34;g.lineCap='round';g.beginPath();g.moveTo(w/2-62,70);g.lineTo(w/2+62,194);g.moveTo(w/2+62,70);g.lineTo(w/2-62,194);g.stroke();txt(g,'실행할 수 없어요',w/2,310,66)}
 if(k==='o'){g.fillStyle='#fff';g.beginPath();g.moveTo(w/2-58,58);g.lineTo(w/2+86,138);g.lineTo(w/2-58,218);g.fill();txt(g,'실행 중',w/2,310,72)}});
const fr=CO.map((c,i)=>{const g=new T.Group(),m=man(c,[0x2b2233,0x4b2f22,0x1d1d28,0x5a3b28][i]);m.position.set(0,.55,-.62);g.add(m);const lap=i===3,s=screen(lap?1.5:1.75,lap?.94:1.08,scr('s',i),{bare:lap});s.position.set(0,lap?.66:.98,0);s.rotation.x=lap?-.14:0;g.add(s);if(lap){const k=new T.Mesh(rbox(1.62,.95,.07,.06),M(0x9aa0b8));k.rotation.x=-Math.PI/2;k.position.set(0,.06,.5);g.add(k);const kk=new T.Mesh(new T.PlaneGeometry(1.35,.5),M(0x2a2650));kk.rotation.x=-Math.PI/2;kk.position.set(0,.105,.38);g.add(kk)}
 const stand=new T.Mesh(rbox(1.9,1.0,.5,.08),M(0x2f2796));stand.rotation.x=-Math.PI/2;stand.position.set(0,-.27,.1);g.add(stand);sh(g);sc.add(g);g.userData={m,s:s.userData.s,t:{s:s.userData.s.material.map,x:scr('x',i),o:scr('o',i)}};return g});
const set=(i,k)=>{const u=fr[i].userData;u.s.material.map=u.t[k]};
/* 게임 카드 91장 */
const QC=['#d81f58','#0d8a5f','#3f5bd8','#6b35c9','#d68a1c','#1595a3'],QT=QC.map(c=>tex(256,320,(g,w,h)=>{g.fillStyle=c;g.fillRect(0,0,w,h);g.strokeStyle='#ffffff66';g.lineWidth=12;g.strokeRect(16,16,w-32,h-32);txt(g,'?',w/2,h/2+8,190,'#ffffffe0')}));
const geo=rbox(.84,1.05,.09,.06),fg=new T.PlaneGeometry(.76,.97),rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(91);
const ord=[...Array(91).keys()];for(let k=90;k>0;k--){const j=Math.floor(rnd()*(k+1));[ord[k],ord[j]]=[ord[j],ord[k]]}
const rank=[];ord.forEach((c,i)=>rank[c]=i);
const cards=[...Array(91)].map((_,i)=>{const g=new T.Group(),b=new T.Mesh(geo,M(0x151042)),f=new T.Mesh(fg,new T.MeshStandardMaterial({map:QT[Math.floor(rnd()*6)],roughness:.6}));f.position.z=.05;g.add(b,f);sh(g);sc.add(g);return g});
const P0=i=>[((i%7)-3)*1.02,.72+Math.floor(i/7)*.34,-2.2-Math.floor(i/7)*1.08];
const last=ord.slice(0,23),P1={};last.forEach((c,j)=>{const r=Math.floor(j/5),n=r===4?3:5;P1[c]=[((j%5)-(n-1)/2)*1.32,.8+r*.62,-1.4-r*1.25]});
const cards3=last.slice(0,3);
/* 글자 */
const t1=el('t1','친구들 컴퓨터만 넣으면'),t2=el('t2','같이 돌아가는 게임을 찾아준다고?');t2.style.fontSize='64px';
const hB=el('hd','한 명만 <span style="color:#FF6B7D">안 돌아감</span>'),sB=el('sm','다 같이 산 게임인데'),cn=el('cnt'),s2=el('sm','스팀 게임 최소 사양'),s3=el('sm','넷이 같이 되는 게임'),s4=el('sm','+ GTX 1050 Ti 친구'),s5=el('sm','+ 내장 그래픽 노트북'),hC=el('hd','넷 다 <span style="color:#3DDC97">돌아감</span>'),s6=el('sm','그래도 23개');[s2,s3].forEach(e=>e.style.background='#3a2fb4');s6.style.background='#0F7A4F';
const lb=['무료 체험판','공짜','공짜'].map(t=>el('lb',`??? <span style="color:#FFB547">${t}</span>`));lb.forEach(e=>e.style.fontSize='32px');
window.seek=t=>{
 const A=t<S[2],C=t>=S[2]&&t<S[7],F=t>=S[7];
 /* 친구들 */
 fr.forEach((g,i)=>{const u=g.userData,m=u.m;g.visible=!F;m.position.y=.55+Math.abs(Math.sin(t*5+i*1.4))*.1;m.userData.hd.rotation.set(0,Math.sin(t*2+i)*.22,Math.sin(t*3+i*2)*.06);m.userData.mood(1);m.userData.arm.forEach((a,j)=>a.rotation.z=(j?1:-1)*(1.9+Math.sin(t*6+i+j)*.5));
  if(A){const a=.0+i*.13,k=bk(lin(t,a-.25,a+.22));g.scale.setScalar(Math.max(.001,k));g.position.set(i%2?1.28:-1.28,.52+(i<2?1.15:0),i<2?-1.9:1.1);g.rotation.y=(i%2?-.16:.16);
   if(t<S[1])set(i,t<1.55?'s':'o');else{const q=t<S[1]+1.1?'o':(i===3?'x':'o');set(i,q);if(i===3&&q==='x'){m.userData.mood(-1);m.userData.hd.rotation.y=Math.sin(t*16)*.3;m.userData.arm.forEach((a,j)=>a.rotation.z=(j?1:-1)*2.75);g.position.x+=Math.sin(t*42)*.03*(1-lin(t,S[1]+1.1,S[1]+1.7))}}}
  else if(C){set(i,t>=S[6]?'o':'s');const st=[S[3]-.1,S[3]+.05,S[4]+.02,S[5]+.02][i],k=ou(lin(t,st,st+.5));g.visible=t>=st;const n=t<S[4]?2:t<S[5]?3:4,sl=[i<2?(i-.5)*1.75:0,(i-1)*1.55,(i-1.5)*1.1];let x=sl[0];x=mix(x,sl[1],io(lin(t,S[4],S[4]+.45)));x=mix(x,sl[2],io(lin(t,S[5],S[5]+.45)));if(i===2)x=mix(sl[1],sl[2],io(lin(t,S[5],S[5]+.45)));if(i===3)x=sl[2];const sz=mix(mix(.84,.78,lin(t,S[4],S[4]+.4)),.56,lin(t,S[5],S[5]+.4));g.scale.setScalar(sz);g.position.set(x+(1-k)*(i%2?5:-5)*1,.5,2.3);g.rotation.y=0;if(i===3&&t<S[6]){m.userData.mood(-1)}}});
 /* 카드 */
 const n3=S[3]+.25,n4=S[4]+.75,n5=S[5]+.85,mv=io(lin(t,S[6]-.15,S[6]+.55));
 cards.forEach((g,i)=>{g.visible=C;if(!C)return;const rk=rank[i],[x0,y0,z0]=P0(i),d=S[2]+.05+(i/91)*1.25,k=ou(lin(t,d,d+.5));let x=x0,y=y0+(1-k)*7,z=z0+(1-k)*5,rx=-.16+(1-k)*2.2,rz=0,s=Math.min(1,k*2.5);
  const cut=rk>=84?n3:rk>=60?n4:rk>=23?n5:1e9,q=lin(t,cut+(i%13)*.028,cut+(i%13)*.028+.5);if(q>0){y-=q*q*4.5;rx+=q*2.4;rz+=q*((i%2)*2-1)*1.2;s*=1-io(q)}
  const c3=cards3.indexOf(i);if(P1[i]){const p=P1[i],u=io(lin(t,S[6]-.45+(rk%23)*.01,S[6]+.1+(rk%23)*.01));x=mix(x,p[0],u);y=mix(y,p[1],u);z=mix(z,p[2],u);s=mix(s,1.22,u);
   const v=io(lin(t,S[6]+1.15,S[6]+1.75));if(c3>=0){x=mix(x,(c3-1)*1.42,v);y=mix(y,2.5,v);z=mix(z,.9,v);s=mix(s,1.36,v);rx=mix(rx,0,v)}else if(v>0){s*=mix(1,.82,v)}}
  y+=Math.sin(t*3+i)*.035;g.position.set(x,y,z);g.rotation.set(rx,Math.sin(t*1.4+i)*.07,rz);g.scale.setScalar(Math.max(.001,s));if(s<.01)g.visible=false});
 /* 카메라 */
 if(t<S[1]){const q=lin(t,0,S[1]);look([mix(-1.5,1.2,q),5.3-q*.3,13.9-q*.6],[0,2.3,0])}
 else if(A){const q=io(lin(t,S[1]+.75,S[1]+1.55)),z=lin(t,S[1],S[2]);look([mix(mix(1.2,.6,z),1.0,q),mix(5.0,2.6,q),mix(13.3-z*.5,9.3-z*.7,q)],[mix(0,1.05,q),mix(2.3,1.55,q),mix(0,.8,q)])}
 else if(C){const q=lin(t,S[2],S[3]),w=ou(lin(t,S[2],S[2]+1.3)),z=lin(t,S[3],S[6]),v=io(lin(t,S[6]-.2,S[6]+.8));let p=[mix(-2.6,0,w)+Math.sin(z*3)*.5,mix(5.2,7.6,w),mix(9.5,14.6,w)-z*.5],l=[0,2.05,-2.2];p=[mix(p[0],0,v),mix(p[1],4.9,v),mix(p[2],13.6-lin(t,S[6],S[7])*.5,v)];l=[0,mix(l[1],2.0,v),mix(l[2],-.4,v)];look(p,l)}
 else if(t<S[8]){const q=lin(t,S[7],S[8]);look([0,4.6,17.4-q*.7],[0,4.05,0])}
 phone(t,S[7],S[8]);finale(t,S[8]);
 if(t<S[1]){const u=lin(t,S[1]-.14,S[1]),b=1+.03*Math.max(0,1-t/.25);t1.style.opacity=t2.style.opacity=1-u;t1.style.transform=`translate(-50%,0) scale(${b}) rotate(-1.2deg)`;t2.style.transform=`translate(-50%,0) scale(${b})`}else t1.style.opacity=t2.style.opacity=0;
 pop(hB,t,S[1]+1.05,S[2]);pop(sB,t,S[1]+.05,S[2],{y:0});
 const N=t<n3?Math.round(91*lin(t,S[2]+.15,S[2]+1.5)):t<n4?Math.round(mix(91,84,lin(t,n3,n3+.4))):t<n5?Math.round(mix(84,60,ou(lin(t,n4,n4+.6)))):Math.round(mix(60,23,ou(lin(t,n5,n5+.7))));
 const h=N+'<small>개</small>';if(cn.innerHTML!==h)cn.innerHTML=h;pop(cn,t,S[2]+.05,S[6]+1.1,{s:1+.1*Math.max(0,1-Math.abs(t-n5-.7)/.25)});cn.style.color=t>n5+.6&&t<S[6]?'#FF8B98':'#fff';
 pop(s2,t,S[2]+.15,S[3]);pop(s3,t,S[3]+.02,S[4]);pop(s4,t,S[4]+.02,S[5]);pop(s5,t,S[5]+.02,S[6]);pop(s6,t,S[6]+.05,S[6]+1.1);pop(hC,t,S[6]+1.2,S[7]);
 const v=lin(t,S[6]+1.7,S[6]+1.95)*(1-lin(t,S[7]-.12,S[7]));lb.forEach((e,i)=>{if(v<=0){e.style.opacity=0;return}at(e,(i-1)*1.42,1.68,.95,v,.96,46)});
 common(t,7,8);draw()};
window.READY=1;
