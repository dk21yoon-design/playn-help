import * as T from 'three';
export {T};
export const W=1080,H=1920,Q=new URLSearchParams(location.search).get('e');
export const TL=await (await fetch(`tl_${Q}.json`)).json(),L=TL.lines,E=TL.end;
export const ui=document.getElementById('ui'),el=(c,h)=>{const e=document.createElement('div');e.className=c;e.innerHTML=h||'';ui.append(e);return e};
export const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lin=(t,a,b)=>cl((t-a)/(b-a)),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,ou=x=>1-Math.pow(1-x,3),bk=x=>{const c=1.70158;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)},mix=(a,b,k)=>a+(b-a)*k;
export const pop=(e,t,a,b,o={})=>{const i=lin(t,a,a+.26),u=lin(t,b-.14,b);e.style.opacity=t<a||t>=b?0:Math.min(1,i*3)*(1-u);const s=mix(.6,1,bk(i))*(o.s||1)*mix(1,.94,u);e.style.transform=`translate(-50%,${(1-ou(i))*30+(o.y||0)}px) scale(${s}) rotate(${o.r||0}deg)`};
export const r=new T.WebGLRenderer({canvas:document.getElementById('c'),antialias:true,preserveDrawingBuffer:true});r.setSize(W,H,false);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.2;
export const sc=new T.Scene();
{const k=document.createElement('canvas');k.width=8;k.height=512;const g=k.getContext('2d'),q=g.createLinearGradient(0,0,0,512);q.addColorStop(0,'#17133f');q.addColorStop(.28,'#2a2078');q.addColorStop(.5,'#3d2c9c');q.addColorStop(1,'#1b1654');g.fillStyle=q;g.fillRect(0,0,8,512);const x=new T.CanvasTexture(k);x.colorSpace=T.SRGBColorSpace;sc.background=x}
sc.fog=new T.Fog(0x37299a,26,70);
export const cam=new T.PerspectiveCamera(34,W/H,.1,200);
sc.add(new T.HemisphereLight(0xd6d4ff,0x2a2360,1.5));const sun=new T.DirectionalLight(0xffe2b8,2.8);sun.position.set(6,14,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-13,right:13,top:15,bottom:-13,far:50});sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=6;sc.add(sun);const rim=new T.DirectionalLight(0xff5a9a,1.3);rim.position.set(-8,5,-8);sc.add(rim);
export const M=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.5,metalness:.05,...o});
const fl=new T.Mesh(new T.PlaneGeometry(300,300),M(0x33289a,{roughness:.9}));fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;sc.add(fl);
const grid=new T.GridHelper(120,60,0x5b50c4,0x463ba8);grid.position.y=.005;grid.material.transparent=true;grid.material.opacity=.35;sc.add(grid);
export const sh=g=>{g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});return g};
export function rbox(w,h,d,R=.08,seg=3){const s=new T.Shape(),x=-w/2,y=-h/2;s.moveTo(x+R,y);s.lineTo(x+w-R,y);s.quadraticCurveTo(x+w,y,x+w,y+R);s.lineTo(x+w,y+h-R);s.quadraticCurveTo(x+w,y+h,x+w-R,y+h);s.lineTo(x+R,y+h);s.quadraticCurveTo(x,y+h,x,y+h-R);s.lineTo(x,y+R);s.quadraticCurveTo(x,y,x+R,y);const b=Math.min(.03,d/4),g=new T.ExtrudeGeometry(s,{depth:d-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:seg});g.translate(0,0,-d/2+b);return g}
/* 사람: 헤드셋 쓴 우리 캐릭터. 팔은 따로 움직인다 */
export function man(c,hair=0x2b2233){const m=new T.Group(),B=M(c);const b=new T.Mesh(new T.CapsuleGeometry(.3,.42,8,22),B);b.position.y=.52;m.add(b);const hd=new T.Group();hd.position.y=1.24;m.add(hd);
 const f=new T.Mesh(new T.SphereGeometry(.4,36,26),M(0xffd9b8,{roughness:.7}));hd.add(f);const hr=new T.Mesh(new T.SphereGeometry(.43,36,18,0,Math.PI*2,0,Math.PI*.46),M(hair,{roughness:.8}));hr.position.y=.03;hr.rotation.x=-.3;hd.add(hr);
 const hs=new T.Mesh(new T.TorusGeometry(.46,.055,12,30,Math.PI),M(0xff2e6e));hd.add(hs);const ey=[];for(const s of[-1,1]){const e=new T.Mesh(new T.CylinderGeometry(.16,.16,.13,22),M(0xff2e6e));e.rotation.z=Math.PI/2;e.position.set(s*.45,0,0);hd.add(e);const y=new T.Mesh(new T.SphereGeometry(.05,12,10),M(0x1a1626,{roughness:.2}));y.position.set(s*.15,-.01,.37);hd.add(y);ey.push(y)}
 const mo=new T.Mesh(new T.TorusGeometry(.085,.022,8,16,Math.PI),M(0x8a3b3b));mo.position.set(0,-.13,.365);mo.rotation.z=Math.PI;hd.add(mo);
 const br=[];for(const s of[-1,1]){const q=new T.Mesh(new T.BoxGeometry(.13,.03,.03),M(hair));q.position.set(s*.15,.12,.385);hd.add(q);br.push(q)}
 const arm=[];for(const s of[-1,1]){const a=new T.Group();a.position.set(s*.33,.8,0);const q=new T.Mesh(new T.CapsuleGeometry(.1,.34,6,14),B);q.position.y=-.24;a.add(q);const h=new T.Mesh(new T.SphereGeometry(.115,14,12),M(0xffd9b8,{roughness:.7}));h.position.y=-.5;a.add(h);a.rotation.z=s*.35;m.add(a);arm.push(a)}
 sh(m);m.userData={B,hd,ey,mo,br,arm,mood:k=>{/* 1 웃음 -1 찡그림 */mo.rotation.z=k>=0?Math.PI:0;mo.position.y=k>=0?-.13:-.19;br[0].rotation.z=k>=0?.1:-.45;br[1].rotation.z=k>=0?-.1:.45}};m.userData.mood(1);return m}
export function tex(w,h,f){const k=document.createElement('canvas');k.width=w;k.height=h;f(k.getContext('2d'),w,h);const x=new T.CanvasTexture(k);x.colorSpace=T.SRGBColorSpace;x.anisotropy=8;return x}
export const txt=(g,s,x,y,z,c='#fff',w=900)=>{g.font=`${w} ${z}px P`;g.fillStyle=c;g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y)};
export const flat=(t,w,h)=>new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,toneMapped:false,transparent:true}));
/* 모니터·노트북·책상·의자 */
export function screen(w,h,t,o={}){const g=new T.Group(),b=new T.Mesh(rbox(w+.12,h+.12,.1,.05),M(0x14122e));g.add(b);const s=flat(t,w,h);s.position.z=.056;g.add(s);if(!o.bare){const n=new T.Mesh(new T.CylinderGeometry(.05,.05,.4,12),M(0x2a2650));n.position.y=-h/2-.2;g.add(n);const p=new T.Mesh(new T.CylinderGeometry(.34,.38,.05,24),M(0x2a2650));p.position.y=-h/2-.42;g.add(p)}sh(g);s.castShadow=false;g.userData.s=s;return g}
export function desk(w=2.4,d=1.1,y=.78,c=0x8a5a3c){const g=new T.Group(),t=new T.Mesh(rbox(w,d,.1,.06),M(c,{roughness:.6}));t.rotation.x=-Math.PI/2;t.position.y=y;g.add(t);for(const a of[-1,1])for(const b of[-1,1]){const l=new T.Mesh(new T.CylinderGeometry(.045,.045,y,10),M(0x2a2650));l.position.set(a*(w/2-.15),y/2,b*(d/2-.15));g.add(l)}return sh(g)}
/* 폰 */
export const ph=new T.Group();sc.add(ph);ph.visible=false;const pt=await new T.TextureLoader().loadAsync(TL.phone.src);pt.colorSpace=T.SRGBColorSpace;pt.anisotropy=8;const bz=new T.Mesh(rbox(3.36,6.76,.26,.34,8),M(0x0b0a18,{roughness:.3,metalness:.4}));bz.castShadow=true;const sr=new T.Mesh(new T.PlaneGeometry(3.04,6.36),new T.MeshBasicMaterial({map:pt,toneMapped:false}));sr.position.z=.135;ph.add(bz,sr);
export function phone(t,a,b){const i=ou(lin(t,a,a+.5)),q=lin(t,a,b);ph.visible=t>=a&&t<b+.05;ph.position.set(0,mix(1.2,5.0,i)+Math.sin(t*2)*.05,0);ph.rotation.set(-.05,mix(-.75,.2,ou(lin(t,a,a+.9)))-q*.36,mix(.12,-.03,i));const v=6.36/3.04*TL.phone.w/TL.phone.h;pt.repeat.set(1,v);pt.offset.set(0,cl((1-v)*(1-io(lin(t,a+.5,a+3.4))*(TL.phone.to||1)),0,1))}
/* 공통 글자 */
el('mk','PLAY N');const cap=el('cap'),end=el('end','<div class="n">PLAY N</div><div class="g">게임파티룸</div><div class="k"><span>감사합니다</span></div>'),fd=el('fade');
const conf=[...Array(70)].map((_,i)=>{const d=document.createElement('i'),z=8+(i*7%15);d.style.cssText=`position:absolute;width:${z}px;height:${z*1.5}px;border-radius:3px;background:${['#FFB547','#FF2E6E','#3DDC97','#6b8cff','#a070ff'][i%5]}`;end.append(d);return d});
const bub=el('bub',TL.key),fol=el('fol','@playn_no.1 팔로우');
export function common(t,cta,fin){let cur=null;for(const l of L)for(const c of l.c)if(t>=c.s&&t<c.e)cur=c;if(cur){if(cap.dataset.h!==cur.h){cap.innerHTML=cur.h;cap.dataset.h=cur.h}cap.style.opacity=1;cap.style.transform=`translate(-50%,0) scale(${mix(.82,1,bk(lin(t,cur.s,cur.s+.14)))})`}else cap.style.opacity=0;
 const w=L[cta];pop(bub,t,w.k.key,L[fin].s-.08,{r:Math.sin(t*3)*1.6});const q=w.k.ok;pop(fol,t,w.s+.1,L[fin].s-.08,{s:1+.12*Math.max(0,1-Math.abs(t-q-.15)/.25)});const h=t<q?'@playn_no.1 팔로우':'팔로우 완료 ✓ 바로 DM으로';if(fol.textContent!==h)fol.textContent=h;fol.style.background=t<q?'#E0185E':'#0F7A4F';
 const s7=L[fin].s-.06,ek=lin(t,s7,s7+.3);end.style.opacity=ek;if(ek>0){const z=t-s7;end.children[0].style.transform=`scale(${mix(.7,1,bk(lin(z,.05,.5)))+z*.012})`;end.children[1].style.cssText=`opacity:${lin(z,.35,.6)};transform:translateY(${(1-ou(lin(z,.35,.7)))*40}px) scale(${1+z*.008})`;const th=L[fin].k.thx-s7;end.children[2].style.cssText=`opacity:${lin(z,th,th+.15)};transform:scale(${bk(lin(z,th,th+.35))+z*.006}) rotate(${Math.sin(z*3)*1.2}deg)`;conf.forEach((d,i)=>{const y=(z*(150+(i*37)%170)+(i*211)%2100)%2100-90;d.style.left=((i*173)%1060+Math.sin(z*1.6+i)*30)+'px';d.style.top=y+'px';d.style.transform=`rotate(${z*120+i*40}deg) scaleY(${Math.cos(z*4+i)})`;d.style.opacity=.85})}
 fd.style.opacity=lin(t,E-.55,E-.05)}
/* 마지막 무대: 캐릭터들이 손 흔들기 */
const crowd=new T.Group();sc.add(crowd);[0x5b8cff,0xff6a5a,0x25c58a,0xf0b53a,0xa070ff,0x39b6c4,0xff7ab0].forEach((c,i)=>{const m=man(c,[0x2b2233,0x4b2f22,0x1d1d28][i%3]);m.position.set((i-3)*1.15,0,Math.abs(i-3)*.25);m.userData.i=i;crowd.add(m)});
export function finale(t,a){crowd.visible=t>=a;if(!crowd.visible)return;crowd.children.forEach((m,i)=>{m.position.y=Math.abs(Math.sin(t*5+i*1.1))*.28;m.userData.arm.forEach((q,j)=>q.rotation.z=(j?1:-1)*(2.3+Math.sin(t*9+i)*.35))});cam.position.set(Math.sin((t-a)*.3)*.6,2.6,13.5-(t-a)*.15);cam.lookAt(0,3.6,0)}
const V=new T.Vector3();export const pj=(x,y,z)=>{V.set(x,y,z).project(cam);return[(V.x+1)*W/2,(1-V.y)*H/2]};
export const at=(e,x,y,z,o=1,s=1,dy=0)=>{const[a,b]=pj(x,y,z);e.style.left=a+'px';e.style.top=(b+dy)+'px';e.style.opacity=o;e.style.transform=`translate(-50%,-100%) scale(${s})`};
export const look=(p,l)=>{cam.position.set(...p);cam.lookAt(...l);cam.updateMatrixWorld();cam.updateProjectionMatrix()};
export async function ready(){await document.fonts.ready;await Promise.all([900,800,700].map(w=>document.fonts.load(w+' 40px P','가')))}
export const draw=()=>r.render(sc,cam);window.DUR=E;
await ready();
