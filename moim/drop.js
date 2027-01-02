/* 첫 화면: 내리는 만큼 캡슐이 서울 밤하늘에서 친구들 테이블로 떨어진다. 장면 97장을 성기게 먼저 받고 사이를 채운다 */
(()=>{const N=97,sc=document.getElementById("hs"),c=sc.querySelector("canvas"),x=c.getContext("2d"),T=[...sc.querySelectorAll(".tx")].map(e=>[e,...e.dataset.t.split(",").map(Number)]),calm=matchMedia("(prefers-reduced-motion:reduce)").matches||(navigator.connection&&navigator.connection.saveData);if(calm){sc.classList.add("calm");return}
const dir="/moim/img/drop/"+(matchMedia("(max-aspect-ratio:1/1)").matches?"m/":"d/"),I=Array(N);let cur=0,last=-1,W=0,H=0,live=true;const cl=v=>Math.min(1,Math.max(0,v));
/* 휴대폰 주소창이 접힐 때마다 다시 그리면 튀어서, 높이가 많이 달라질 때만 맞춘다 */
const size=()=>{if(innerWidth===W&&Math.abs(innerHeight-H)<130)return;W=innerWidth;H=innerHeight;const d=Math.min(devicePixelRatio||1,2,2560/W);c.width=c.clientWidth*d;c.height=c.clientHeight*d;last=-1};
const near=n=>{for(let k=0;k<N;k++){if(I[n-k])return I[n-k];if(I[n+k])return I[n+k]}},tall=matchMedia("(max-aspect-ratio:1/1)"),put=(im,a)=>{const s=Math.max(c.width/im.width,c.height/im.height)*(tall.matches?1.18:1),w=im.width*s,h=im.height*s;x.globalAlpha=a;x.drawImage(im,(c.width-w)/2,tall.matches?c.height-h:(c.height-h)/2,w,h)};
const draw=f=>{const a=Math.floor(f),A=near(a);if(!A)return;put(A,1);const B=I[a+1];if(I[a]&&B&&f-a>.02)put(B,f-a);x.globalAlpha=1};
const tick=()=>{if(!live)return;const q=cl(-sc.getBoundingClientRect().top/(sc.offsetHeight-innerHeight)/.95);cur+=(q-cur)*.15;if(Math.abs(q-cur)<.0004)cur=q;const f=cur*(N-1);if(Math.abs(f-last)>.01){draw(f);last=f}
for(const[e,a,b,d,g]of T){const o=Math.min(a<0?1:cl((cur-a)/(b-a)),g>1?1:1-cl((cur-d)/(g-d)));e.style.opacity=o;e.style.visibility=o<.02?"hidden":"visible";e.style.transform=`translateY(${a>=0&&cur<b?(1-o)*40:g<=1&&cur>d?(o-1)*40:0}px)`}requestAnimationFrame(tick)};
const load=async n=>{const im=new Image;im.src=dir+String(n+1).padStart(3,"0")+".webp";try{await im.decode();I[n]=im;if(n<2||Math.abs(n-last)<17)last=-1}catch{}};
new IntersectionObserver(e=>{const v=e[0].isIntersecting;if(v&&!live){live=true;tick()}else if(!v)live=false}).observe(sc);
(async()=>{size();addEventListener("resize",size);await load(0);tick();const O=[...new Set([16,8,4,2,1].flatMap(s=>Array.from({length:Math.ceil(N/s)},(_,i)=>i*s)))].slice(1);let k=0;await Promise.all(Array.from({length:6},async()=>{while(k<O.length)await load(O[k++])}))})()})();
