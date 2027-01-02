/* 플레이앤 픽 공통: 서버 호출, 내 휴대폰에 남기는 방 목록, 복사 */
window.Moim=(()=>{const API="https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/moim";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const post0=b=>fetch(API,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({s:LS("moim_ses")||undefined,...b})}).then(r=>r.json()).catch(()=>({ok:false,net:true,error:"연결이 끊겼어요. 다시 눌러 주세요"}));
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||"null");v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
const rooms=()=>LS("moim_rooms")||[],keep=(code,name,x)=>{const o=rooms(),p=o.find(r=>r.code===code)||{};LS("moim_rooms",[{...p,code,name,...x},...o.filter(r=>r.code!==code)].slice(0,12))},drop=code=>LS("moim_rooms",rooms().filter(r=>r.code!==code));
async function copy(t){const k=await copy0(t);if(k)document.dispatchEvent(new CustomEvent("moim:copied",{detail:String(t)}));return k}
async function copy0(t){try{await navigator.clipboard.writeText(t);return true}catch(e){const a=document.createElement("textarea");a.value=t;a.style.position="fixed";a.style.opacity=0;document.body.append(a);a.select();let k=false;try{k=document.execCommand("copy")}catch(_){}a.remove();return k}}
const url=code=>`${location.origin}/moim/room/?r=${code}`;
/* 20명이 넘는 방은 moim-enter 가 이어서 받는다(60명까지) */
const post=async b=>{const r=await post0(b);if(r.ok||b.action!=="member"||b.id||!/20명까지/.test(r.error||""))return r;const z=await fetch(API.replace(/moim$/,"moim-enter"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({s:LS("moim_ses")||undefined,...b})}).then(x=>x.json()).catch(()=>({ok:false,error:"연결이 끊겼어요. 다시 눌러 주세요"}));if(!z.ok)return z;const g=await post0({code:b.code,action:"get"});return g.ok?{...g,me:z.me}:g};
/* 만날 곳 결과 → 약속 만들기. p: {at 만날 곳, from [출발지], t [분], k where|car|trip} */
const PL="moim_plan",plan=()=>{const p=LS(PL);return p&&Date.now()-p.ts<72e5?p:null},toNew=p=>{LS(PL,{...p,ts:Date.now()});location.href="/moim/new/"},planApi=b=>fetch(API.replace(/moim$/,"moim-plan"),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(r=>r.json()).catch(()=>({ok:false}));
return{plan,toNew,planApi,API,esc,post,LS,rooms,keep,drop,copy,url}})();
