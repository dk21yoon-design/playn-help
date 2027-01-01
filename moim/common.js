/* 플레이앤 픽 공통: 서버 호출, 내 휴대폰에 남기는 방 목록, 복사 */
window.Moim=(()=>{const API="https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/moim";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const post=b=>fetch(API,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({s:LS("moim_ses")||undefined,...b})}).then(r=>r.json()).catch(()=>({ok:false,net:true,error:"연결이 끊겼어요. 다시 눌러 주세요"}));
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||"null");v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
const rooms=()=>LS("moim_rooms")||[],keep=(code,name,x)=>{const o=rooms(),p=o.find(r=>r.code===code)||{};LS("moim_rooms",[{...p,code,name,...x},...o.filter(r=>r.code!==code)].slice(0,12))},drop=code=>LS("moim_rooms",rooms().filter(r=>r.code!==code));
async function copy(t){try{await navigator.clipboard.writeText(t);return true}catch(e){const a=document.createElement("textarea");a.value=t;a.style.position="fixed";a.style.opacity=0;document.body.append(a);a.select();let k=false;try{k=document.execCommand("copy")}catch(_){}a.remove();return k}}
const url=code=>`${location.origin}/moim/room/?r=${code}`;
return{API,esc,post,LS,rooms,keep,drop,copy,url}})();
