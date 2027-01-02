/* 도착 인증 카메라. 앨범·캡처를 고르는 칸이 없고 화면 안 카메라로 방금 찍은 것만 올린다.
   Cam.open({place,start,send,toast}) start()→{ts,p,pose,sig} 서버가 정한 포즈, send(base64,토큰)→{ok,error} */
window.Cam=(()=>{const E=Moim.esc;let dg,st=null,face="environment",job=null,tm=0;
const stop=()=>{if(st)st.getTracks().forEach(t=>t.stop());st=null;clearInterval(tm)},kakao=/KAKAOTALK/i.test(navigator.userAgent);
const shell=h=>{if(!dg){dg=document.createElement("dialog");dg.className="cam";document.body.append(dg);dg.addEventListener("close",stop);dg.addEventListener("click",e=>{if(e.target.closest("[data-x]"))dg.close()})}dg.innerHTML=h;if(!dg.open)dg.showModal()};
const say=(t,p,b="")=>{stop();shell(`<div class="cs"><h2>${t}</h2><p>${p}</p>${b}<button type="button" class="cb" data-x>닫기</button></div>`)};
const out=()=>kakao?`<a class="cb y" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}" data-track="cam:external">인터넷 앱으로 열기</a>`:"";
const VOUCH="카메라가 안 되면 먼저 도착한 친구가 대신 확인해 줄 수도 있어요.";
async function stream(){stop();st=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:face},width:{ideal:1280},height:{ideal:960}}});const t=st.getVideoTracks()[0];if(/obs|virtual|manycam|snap camera|droidcam/i.test(t.label)){stop();throw{name:"Virtual"}}return st}
async function open(o){job=o;if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){say("여기서는 카메라가 안 열려요",kakao?"카카오톡 안에서 막힌 거라 인터넷 앱으로 열면 돼요. "+VOUCH:"휴대폰 인터넷 앱으로 열어 주세요. "+VOUCH,out());return}
say("카메라를 여는 중이에요","카메라를 써도 되는지 물어보면 허용을 눌러 주세요.");
try{await stream()}catch(e){const n=e&&e.name;say(n==="Virtual"?"진짜 카메라로 찍어 주세요":n==="NotFoundError"?"카메라가 없어요":"카메라가 안 열려요",(n==="NotAllowedError"?"이 사이트의 카메라 사용을 허용하고 다시 눌러 주세요. ":"휴대폰으로 열면 바로 찍을 수 있어요. ")+VOUCH,out());return}
if(!dg.open){stop();return}live()}
async function live(){const k=await job.start();if(!dg.open){stop();return}if(!k.ok){say("지금은 못 찍어요",E(k.error));return}const t0=performance.now(),now=()=>new Date(k.ts+performance.now()-t0),left=()=>Math.max(0,140-Math.floor((performance.now()-t0)/1000));
shell(`<div class="cv"><video playsinline muted autoplay></video><button type="button" class="cx" data-x aria-label="닫기">×</button><p class="cp1"><b>${E(k.pose)}</b> 포즈로 찍으세요</p><p class="ct" role="timer"></p><div class="cc"><span></span><button type="button" class="cshut" id="csh" aria-label="사진 찍기" data-track="cam:shoot"></button><button type="button" class="cflip" id="cfl" data-track="cam:flip">앞뒤 바꾸기</button></div></div>`);
const v=dg.querySelector("video");v.srcObject=st;v.classList.toggle("mi",face==="user");v.play().catch(()=>{});
clearInterval(tm);tm=setInterval(()=>{const e=dg.querySelector(".ct"),s=left();if(e)e.textContent=s<=30?`${s}초 남았어요`:"";if(!s){clearInterval(tm);if(st)live();else say("시간이 지났어요","방금 찍은 사진만 받아요. 다시 찍어 주세요.",'<button type="button" class="cb y" id="cag">다시 찍기</button>');const a=dg.querySelector("#cag");if(a)a.onclick=()=>open(job)}},500);
dg.querySelector("#cfl").onclick=async()=>{face=face==="user"?"environment":"user";try{await stream()}catch{face=face==="user"?"environment":"user";try{await stream()}catch{say("카메라가 안 열려요",VOUCH);return}}const w=dg.querySelector("video");if(w){w.srcObject=st;w.classList.toggle("mi",face==="user");w.play().catch(()=>{})}};
dg.querySelector("#csh").onclick=()=>{const W=720,H=960,a=v.videoWidth,b=v.videoHeight;if(!a)return;const raw=document.createElement("canvas");raw.width=W;raw.height=H;const z=Math.max(W/a,H/b);raw.getContext("2d").drawImage(v,(W-a*z)/2,(H-b*z)/2,a*z,b*z);const tk=tm;stop();
tm=setInterval(()=>{if(!left()){clearInterval(tm);say("시간이 지났어요","방금 찍은 사진만 받아요. 다시 찍어 주세요.",'<button type="button" class="cb y" id="cag">다시 찍기</button>');dg.querySelector("#cag").onclick=()=>open(job)}},500);
shell(`<div class="cv"><div class="pv1"></div><p class="er1" role="alert"></p><div class="c2"><button type="button" class="cb" id="cre" data-track="cam:retake">다시 찍기</button><button type="button" class="cb y" id="cup" data-track="cam:upload">도착 인증하기</button></div></div>`);raw.setAttribute("role","img");raw.setAttribute("aria-label","방금 찍은 사진");dg.querySelector(".pv1").append(raw);
dg.querySelector("#cre").onclick=()=>open(job);
dg.querySelector("#cup").onclick=async e=>{const u=e.currentTarget;u.disabled=true;u.textContent="올리는 중이에요";const c=document.createElement("canvas");c.width=W;c.height=H;const g=c.getContext("2d");g.drawImage(raw,0,0);
/* 사진 아래에 시각과 장소를 찍는다 */
const T=now().toLocaleTimeString("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",hour12:false});g.fillStyle="#FFD84D";g.fillRect(0,H-132,W,132);g.fillStyle="#3B0A0A";g.textBaseline="middle";g.font='400 76px "Jua",sans-serif';g.fillText(T,30,H-64);const q=g.measureText(T).width;g.font='700 30px Pretendard,sans-serif';g.fillText(`${job.place} 도착`.slice(0,22),54+q,H-86);g.font='600 25px Pretendard,sans-serif';g.fillStyle="#6B4A40";g.fillText(`${job.who} · ${k.pose}`,54+q,H-44);
let d="";for(const Q of[.78,.65,.5]){d=c.toDataURL("image/jpeg",Q);if(d.length<380000)break}const r=await job.send(d.split(",")[1],k);if(!r.ok){u.disabled=false;u.textContent="도착 인증하기";dg.querySelector(".er1").textContent=r.error;return}
clearInterval(tm);const fl=new File([await(await fetch(d)).blob()],"arrive.jpg",{type:"image/jpeg"}),can=navigator.canShare&&navigator.canShare({files:[fl]});
say(E(r.title),E(r.text),can?'<button type="button" class="cb y" id="csd" data-track="cam:share">사진 단톡방에 보내기</button>':"");dg.querySelector(".cs").prepend(c);c.setAttribute("role","img");c.setAttribute("aria-label","도착 인증 사진");const s=dg.querySelector("#csd");if(s)s.onclick=()=>navigator.share({files:[fl],text:r.text}).catch(()=>{})}}}
return{open}})();
