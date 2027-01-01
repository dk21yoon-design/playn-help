/* 붙여 넣은 글에서 가구·방 치수를 읽는다. 결과는 전부 cm. 못 읽으면 빈 목록 */
(function(R){const KIND=[["bed",/침대|매트리스|베드/],["tv",/TV|티비|거실장|텔레비전/i],["side",/협탁|사이드\s*테이블|스툴|화분|휴지통/],["desk",/책상|데스크|화장대|콘솔/],["robe",/옷장|장롱|붙박이|드레스룸/],["table",/식탁|테이블|탁자/],["sofa",/소파|쇼파|카우치/],["fridge",/냉장고|세탁기|건조기|스타일러|정수기/],["drawer",/서랍|수납장|찬장|렌지대|거실수납|신발장/],["shelf",/책장|선반|책꽂이|행거|진열장|파티션|랙/],["chair",/의자|체어|리클라이너|안마/],["flat",/러그|카펫|매트$|발매트/]];
const kind=n=>{for(const[k,r]of KIND)if(r.test(n))return k;return"etc"};
const ROOM=/거실|안방|침실|작은\s*방|큰\s*방|방\s*\d|방\s*크기|원룸|주방|서재|드레스룸|공간\s*크기/,AX={폭:"w",너비:"w",넓이:"w",가로:"w",길이:"l",w:"w",l:"l",깊이:"d",d:"d",세로:"v",높이:"h",h:"h"},AXR="폭|너비|넓이|가로|길이|깊이|세로|높이|[WDHL](?![a-z])",SKIP=/포장|박스|상자|배송|상판\s*두께|두께|내경|내부|서랍\s*(내|안)|하중|무게|kg/i;
const num=s=>parseFloat(String(s).replace(/,(?=\d{3})/g,"")),U="(mm|cm|m(?![a-z]))?";
function unit(text){const c=/cm|㎝|센치|센티/i.test(text),m=/mm|㎜|밀리/i.test(text);return m&&!c?.1:c&&!m?1:0}
function parse(text){text=String(text||"").replace(/[㎜]/g,"mm").replace(/[㎝]/g,"cm").replace(/[×✕✖＊*]/g,"x").replace(/[Ｘｘ]/g,"x").replace(/[，]/g,",").replace(/ø|Ø|Φ|지름/g," 지름 ");
const G=unit(text),lines=text.split(/\n|;|•|·(?=\s*\D)/).map(s=>s.trim()).filter(Boolean),items=[],rooms=[];let order=null,title="",any="";const big=(text.match(/\d[\d,]*\.?\d*/g)||[]).map(num).filter(n=>n>=10),mm=!G&&big.filter(n=>n>=600).length>=Math.max(1,big.length*.25);
for(const raw of lines){const fk=KIND.find(([,r])=>r.test(raw));
const conv=(v,u)=>{let n=num(v);u=(u||"").toLowerCase();return Math.round((u==="mm"?n/10:u==="m"?n*100:u==="cm"?n:G===.1?n/10:G===1?(n>=1000?n/10:n):mm?n/10:n<12&&/\./.test(v)?n*100:n)*10)/10};
if(SKIP.test(raw)&&!/전체|제품\s*크기|외경/.test(raw))continue;
/* 머리글: 숫자 없이 폭·깊이·높이 순서만 적힌 줄 */
const heads=[...raw.matchAll(new RegExp(AXR,"gi"))].map(m=>AX[m[0].toLowerCase()]||AX[m[0]]),hasNum=/\d{2}|\d\.\d/.test(raw);
if(!hasNum){const q=heads.filter((a,i)=>heads.indexOf(a)===i);if(q.length>=2){order=q;continue}if(raw.length<40){title=raw.replace(/사이즈|size|info|규격|치수|단위.*$|[()\[\]:]/gi,"").trim()||title;if(fk)any=(raw.match(/[가-힣A-Za-z0-9 ]+/)||[raw])[0].trim()}continue}
let o={},used=[];
/* W2200 / 폭 220cm / 2200(W) / 2200W */
for(const m of raw.matchAll(new RegExp(`(${AXR})\\s*(?:\\([A-Za-z가-힣]+\\))?\\s*[:：=]?\\s*(\\d[\\d,]*\\.?\\d*)\\s*${U}`,"gi"))){const a=AX[m[1].toLowerCase()]||AX[m[1]];if(a&&!(a in o)){o[a]=conv(m[2],m[3]);used.push(m[0])}}
if(Object.keys(o).length<2){const p={},uu=[];for(const m of raw.matchAll(new RegExp(`(\\d[\\d,]*\\.?\\d*)\\s*${U}\\s*\\(?\\s*(${AXR})\\)?`,"gi"))){const a=AX[m[3].toLowerCase()]||AX[m[3]];if(a&&!(a in p)){p[a]=conv(m[1],m[2]);uu.push(m[0])}}if(Object.keys(p).length>=2){o=p;used=uu}}
if(Object.keys(o).length<2){const m=raw.match(new RegExp(`(\\d[\\d,]*\\.?\\d*)\\s*${U}\\s*x\\s*(\\d[\\d,]*\\.?\\d*)\\s*${U}(?:\\s*x\\s*(\\d[\\d,]*\\.?\\d*)\\s*${U})?`,"i"));
if(m){const lu=m[6]||m[4]||m[2],n=[conv(m[1],m[2]||lu),conv(m[3],m[4]||lu)];if(m[5])n.push(conv(m[5],m[6]||lu));const w=heads.filter((a,i)=>heads.indexOf(a)===i),q=w.length>=n.length?w:order&&order.length>=n.length?order:["w","d","h"];o={};n.forEach((v,i)=>o[q[i]]=v);used=[m[0]]}
else if(order){const n=[...raw.matchAll(new RegExp(`(?<![\\d단인구호])(\\d[\\d,]*\\.?\\d*)\\s*${U}(?![단인구도호])`,"gi"))];if(n.length>=order.length){const l=n.slice(-order.length);o={};l.forEach((m,i)=>o[order[i]]=conv(m[1],m[2]));const at=l[0].index;used=[raw.slice(at)]}}}
if(!("w"in o)&&"l"in o){o.w=o.l;delete o.l}const w=o.w,d=o.d??("h"in o||!("l"in o)?o.v:o.v)??o.l;if(!(w>0&&d>0))continue;
let n=raw;used.forEach(s=>n=n.replace(s," "));n=n.replace(/(전체|제품|본품)?\s*(사이즈|size|규격|치수|크기)/gi," ").replace(new RegExp(`\\((${AXR})\\)`,"gi")," ").replace(/\b(mm|cm)\b|[:：\-–|/,()\[\]x~]+/gi," ").replace(/\s+/g," ").trim();
if(ROOM.test(raw)&&!fk||ROOM.test(raw)&&w>=180&&d>=180&&!/침대|소파/.test(raw)){rooms.push({n:(raw.match(ROOM)||["방"])[0].replace(/\s*크기/,"")||"방",w,d,h:0});continue}
if(!n||!KIND.some(([,r])=>r.test(n))){const t=any||title;n=(t&&n&&!t.includes(n)?t+" "+n:n||t)||"가구"}
items.push({n:n.slice(0,16).trim(),w,d,h:o.h||0})}
for(const i of items)if(kind(i.n)==="bed"&&i.w>i.d)[i.w,i.d]=[i.d,i.w];
return{items:items.filter(i=>i.w>=5&&i.d>=5&&i.w<=600&&i.d<=600),rooms:rooms.filter(r=>r.w>=60&&r.d>=60&&r.w<=2000&&r.d<=2000)}}
R.Size={parse,kind}})(typeof window!=="undefined"?window:module.exports);
