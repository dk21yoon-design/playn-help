/* 역 근처 가게, 출구, 각자 가는 길. 방과 도구가 같이 쓴다. Metro를 먼저 불러온다
   출구·가게 위치: OpenStreetMap 기여자(ODbL) → /moim/near/역번호.json {x:[출구,위도,경도], f:[이름,종류,음식,위도,경도]}
   LIVE: 서울 지하철 실시간 도착, KAKAO: 카카오 가게 검색. 함수 moim-go에 키를 넣은 뒤 true로 바꾼다 */
window.Go=(()=>{const LIVE=false,KAKAO=false,API="https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/moim-go",E=Moim.esc,memo={},done={},lv={};
const call=b=>fetch(API,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(r=>r.json()).catch(()=>({ok:false}));
const m=(a,b,c,d)=>Math.hypot((a-c)*111000,(b-d)*88300),walk=x=>Math.max(1,Math.round(x*1.3/67));
const near=j=>memo[j]||(memo[j]=(async()=>{const d=await fetch(`/moim/near/${j}.json?v=0101f`).then(r=>r.json()).catch(()=>({x:[],f:[]})),s=Metro.S[j];d.src="osm";
if(window.Spot&&!KAKAO){const q=(stage,kinds,n)=>Spot.find({la:s[2],lo:s[1],stage,kinds,n});try{const[f,b,c,v]=await Promise.all([q(0,null,60),q(1,null,24),q(2,[29],16),q(2,[23],16)]),z=(L,k)=>L.map(x=>[x.n,k,x.kn===k?"":x.kn,x.la,x.lo]);d.f=[...z(f,"밥"),...z(b,"술"),...z(v,"노래방"),...z(c,"카페")];d.src="sbiz"}catch(e){}}
if(KAKAO){const[a,b]=await Promise.all(["밥","카페"].map(kind=>call({action:"near",lat:s[2],lon:s[1],kind})));if(a.ok&&a.f.length){d.f=[...a.f,...(b.ok?b.f:[])];d.src="kakao"}}
/* 혼자 먹기 좋은 체인은 뒤로 */
const CH=/맥도날드|McDonald|롯데리아|버거킹|Burger King|KFC|맘스터치|서브웨이|Subway|노브랜드|쉐이크쉑|Shake Shack|파파이스|Popeyes|이삭|토스트|본죽|김밥|한솥|봉구스|편의점|도시락|고시|구내식당/i;if(d.src!=="kakao")d.f=[...d.f.filter(f=>!CH.test(f[0])),...d.f.filter(f=>CH.test(f[0]))];
d.f.forEach(f=>{const e=exit(d,f[3],f[4]);f.x=e&&e.no;f.w=e?e.w:walk(m(f[3],f[4],s[2],s[1]))});return done[j]=d})());
const exit=(d,la,lo)=>{let b=null;for(const e of d.x){const z=m(e[1],e[2],la,lo);if(!b||z<b.z)b={z,no:e[0]}}return b&&{no:b.no,w:walk(b.z)}};
const KINDS=[["밥","밥집"],["술","술집"],["노래방","노래방"],["카페","카페"]];
/* 못 먹는 것: 이름과 음식 종류로 거른다 */
const AV={"해산물":/해산물|횟집|회집|수산|초밥|스시|조개|장어|낙지|쭈꾸미|주꾸미|새우|게장|대게|참치|연어|생선|아구|해물|오징어|꼼장어/,"날것":/횟집|회집|수산|초밥|스시|육회|참치|연어/,"돼지고기":/돼지|삼겹|족발|보쌈|돈까스|돈카츠|대패|순대|부대|감자탕|갈매기살|한돈/,"소고기":/소고기|한우|육회|스테이크|규카츠|곱창|대창|우육|소갈비|설렁탕|곰탕/,"양고기":/양꼬치|양갈비|양고기|징기스칸/,"매운 것":/마라|떡볶이|닭갈비|부대|짬뽕|불닭|매운/,"곱창":/곱창|대창|막창|양대창/};
const pick=(d,k,no=[])=>d.f.filter(f=>f[1]===k&&!no.some(a=>AV[a]&&AV[a].test(f[0]+" "+f[2])));
const place=(n,j)=>"https://map.naver.com/p/search/"+encodeURIComponent(n+(j>=0?" "+Metro.name(j):""));
const at=f=>f.x?`${f.x}번 출구에서 ${f.w}분`:`역에서 ${f.w}분`;
const src=d=>d.src==="kakao"?"가게는 카카오 자료예요.":d.src==="sbiz"?"가게 자료는 소상공인시장진흥공단 상가정보(2026년 9월)고 출구 위치는 © OpenStreetMap 기여자 자료예요. 문을 닫은 집이 섞여 있을 수 있으니 네이버 지도에서 확인하세요.":"가게랑 출구 위치는 © OpenStreetMap 기여자 자료예요. 문을 닫은 집이 섞여 있을 수 있으니 네이버 지도에서 확인하세요.";
/* ---------- 길 ---------- */
const LN=r=>/^\d$/.test(r)?r+"호선":/^\d급$/.test(r)?r[0]+"호선 급행":/^인천/.test(r)?"인천 "+r[2]+"호선":({"공항철도":1,"GTX-A":1,"에버라인":1})[r]?r:r==="김포골드"?"김포골드라인":r==="의정부"?"의정부경전철":r+"선";
const LC={1:"#0052A4",2:"#009B3E",3:"#EF7C1C",4:"#00A4E3",5:"#8936A0",6:"#A5501F",7:"#747F00",8:"#E6186C",9:"#8A7B3F","경의중앙":"#5FA88B","수인분당":"#E0A134","경춘":"#178C72","공항철도":"#0090D2","신분당":"#D31145","경강":"#0054A6","서해":"#81A914","김포골드":"#A17800","신림":"#6789CA","우이신설":"#B7C452","의정부":"#FDA600","에버라인":"#509F22","인천1":"#7CA8D5","인천2":"#ED8B00","GTX-A":"#9A6292"},lc=r=>LC[r.replace("급","")]||"#6B4A40";
const nm=j=>Metro.name(j);
/* 걷는 길과 기다리는 시간까지 넣어 늦어도 역에 있어야 할 시각. 5분 단위로 앞당긴다 */
const leave=(time,t,w)=>{const[h,n]=time.split(":").map(Number);let v=h*60+n-t-w;v-=((v%5)+5)%5;v=(v+1440)%1440;return`${v<720?"오전":"오후"} ${Math.floor(v/60)%12||12}시${v%60?" "+v%60+"분":""}`};
function steps(i,B,o={}){const r=Metro.route(i,B),out=[];r.legs.forEach((l,n)=>{out.push(`<li style="--c:${lc(l.r)}"><b>${n?`${E(nm(l.st[0]))}에서 ${LN(l.r)===LN(r.legs[n-1].r)?`다른 ${E(LN(l.r))} 열차로`:E(LN(l.r))+(/인$|A$/.test(LN(l.r))?LN(l.r).endsWith("A")?"로":"으로":/도$/.test(LN(l.r))?"로":"으로")} 갈아타기`:`${E(nm(l.st[0]))}에서 ${E(LN(l.r))} 타기`}</b><span>${E(Metro.S[l.st[1]][0])} 방면, ${l.st.length-1}정거장 뒤 ${E(nm(l.st[l.st.length-1]))}</span>${LIVE&&!n?`<button type="button" class="lv" data-go="live" data-st="${E(Metro.S[l.st[0]][0])}" data-ln="${E(l.r.replace("급",""))}" data-nx="${E(Metro.S[l.st[1]][0])}" data-track="moim:live">지금 오는 열차 보기</button><div class="lo" role="status" data-k="${E(Metro.S[l.st[0]][0]+l.r+Metro.S[l.st[1]][0])}">${(z=>z&&Date.now()-z.at<6e4?z.h:"")(lv[Metro.S[l.st[0]][0]+l.r+Metro.S[l.st[1]][0]])}</div>`:""}</li>`)});
out.push(`<li class="e" style="--c:#3B0A0A"><b>${E(nm(B))}${o.exit?` ${E(o.exit)}번 출구로 나오기`:"에서 내리기"}</b>${o.place?`<span>${E(o.place)}까지 걸어서 ${o.w||"몇"}분</span>`:""}</li>`);return`<ol class="wy">${out.join("")}</ol>`}
/* 네이버 지도 앱 길찾기. 앱이 없으면 설치 화면으로, 컴퓨터에서는 카카오맵 웹으로 연다 */
const UA=navigator.userAgent,AND=/Android/i.test(UA),IOS=/iPhone|iPad|iPod/i.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1);
function way(i,B,to){const a=Metro.S[i],z=to&&to.la?{n:to.name,la:to.la,lo:to.lo}:{n:nm(B),la:Metro.S[B][2],lo:Metro.S[B][1]};if(AND||IOS){const q=`route/public?slat=${a[2]}&slng=${a[1]}&sname=${encodeURIComponent(nm(i))}&dlat=${z.la}&dlng=${z.lo}&dname=${encodeURIComponent(z.n)}&appname=playn.kr`;return AND?`intent://${q}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;end`:"nmap://"+q}
const c=s=>encodeURIComponent(s.replace(/,/g," "));return`https://map.kakao.com/link/by/traffic/${c(nm(i))},${a[2]},${a[1]}/${c(z.n)},${z.la},${z.lo}`}
const wayBtn=(i,B,to)=>`<a class="wb" href="${E(way(i,B,to))}"${AND||IOS?"":' target="_blank" rel="noopener"'} data-go="way" data-track="moim:way">${AND||IOS?"네이버 지도로":"카카오맵에서"} 길찾기</a>`;
document.addEventListener("click",async e=>{const b=e.target.closest("[data-go]");if(!b)return;if(b.dataset.go==="way"){if(IOS)setTimeout(()=>{if(!document.hidden)location.href="https://apps.apple.com/kr/app/id311867728"},1800);return}
if(b.dataset.go==="live"){const o=b.nextElementSibling,key=o.dataset.k;b.disabled=true;o.textContent="확인하는 중이에요";const r=await call({action:"arrive",station:b.dataset.st,line:b.dataset.ln,next:b.dataset.nx});b.disabled=false;b.textContent="다시 보기";
const h=r.ok?r.trains.length?r.trains.map(t=>`<p><b>${t.left===null?E(t.msg):t.left<60?"곧 와요":`${Math.floor(t.left/60)}분 뒤`}</b> ${E(t.end)}행${t.ex?" "+E(t.ex):""}${t.last?" 막차":""}</p>`).join(""):"지금 이쪽으로 오는 열차가 안 잡혀요.":r.none?"이 노선은 실시간 정보가 없어요.":"지금은 확인이 안 돼요. 지도 앱에서 봐 주세요.";/* 그사이 화면이 새로 그려져도 남는다 */lv[key]={h,at:Date.now()};document.querySelectorAll(".lo").forEach(x=>{if(x.dataset.k===key)x.innerHTML=h})}});
/* 도구 화면용: 가게 목록과 각자 가는 길 */
const list=(d,j,k,n)=>pick(d,k).slice(0,n).map(f=>`<li><a href="${E(place(f[0],j))}" target="_blank" rel="noopener" data-track="moim:food"><b>${E(f[0])}</b><span>${E([f[2],at(f)].filter(Boolean).join(" · "))}</span></a></li>`).join("");
return{LIVE,list,near,got:j=>done[j],exit,pick,KINDS,place,at,src,steps,wayBtn,leave,walk,AV}})();
