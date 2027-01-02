/* 플레이앤 픽 기록 서버(moim-log) 부르기: 찾아본 이름, 러닝 인증샷. 브라우저 번호는 게시판과 같은 것을 쓴다 */
window.PLog=(()=>{const M=Moim,U=M.API.replace(/moim$/,"moim-log");let d=M.LS("moim_dev");if(!/^[0-9a-f]{64}$/.test(d||"")){d=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,"0")).join("");M.LS("moim_dev",d)}
return b=>fetch(U,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({d,...b})}).then(r=>r.json()).catch(()=>({ok:false,error:"연결이 끊겼어요. 다시 눌러 주세요"}))})();
