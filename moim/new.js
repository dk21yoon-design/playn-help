/* 방 만들기: 첫 화면과 /moim/new/ 가 같이 쓴다 */
(()=>{const $=i=>document.getElementById(i),M=Moim;
const L=M.rooms();if(L.length){$("mine").hidden=false;$("ml").innerHTML=L.map(r=>`<a href="/moim/room/?r=${M.esc(r.code)}" data-track="moim:reopen">${M.esc(r.name)}<span>다음 약속 잡기</span></a>`).join("")}
$("f").onsubmit=async e=>{e.preventDefault();const b=$("mk");b.disabled=true;b.textContent="만드는 중";$("er").textContent="";const n=$("nm").value.trim(),r=await M.post({action:"create",name:n,test:/[?&]test=1/.test(location.search)});if(!r.ok){b.disabled=false;b.textContent="방 만들기";$("er").textContent=r.error;return}M.keep(r.code,n,{owner:r.owner});location.href="/moim/room/?r="+r.code};
})();
