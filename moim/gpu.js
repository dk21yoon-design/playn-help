/* 그래픽카드 목록: /gamepc/ 와 플레이앤 픽 사양 맞추기(moim/pick/playn.js)가 같이 쓴다 (2027-01-02).
   숫자는 성능 칸: 0 내장, 1 GTX 750 Ti, 2 GTX 960, 3 GTX 1650, 4 GTX 1060, 5 RTX 2060, 6 RTX 2070, 7 RTX 4060.
   2026년 6월 톰스하드웨어 1080p 순위로 나눴고 경계에 걸리면 아래 칸에 넣었다. 새 카드가 나오면 여기만 고친다 */
window.GPU=(()=>{
const L=[
["RTX 50",["RTX 5090",7,"RTX 5080",7,"RTX 5070 Ti",7,"RTX 5070",7,"RTX 5060 Ti",7,"RTX 5060",7,"RTX 5050",6]],
["RTX 40",["RTX 4090",7,"RTX 4080 Super",7,"RTX 4080",7,"RTX 4070 Ti Super",7,"RTX 4070 Ti",7,"RTX 4070 Super",7,"RTX 4070",7,"RTX 4060 Ti",7,"RTX 4060",7,"RTX 4050 (노트북)",5]],
["RTX 30",["RTX 3090 Ti",7,"RTX 3090",7,"RTX 3080 Ti",7,"RTX 3080",7,"RTX 3070 Ti",7,"RTX 3070",7,"RTX 3060 Ti",7,"RTX 3060",6,"RTX 3050",4]],
["RTX 20",["RTX 2080 Ti",7,"RTX 2080 Super",7,"RTX 2080",6,"RTX 2070 Super",6,"RTX 2070",6,"RTX 2060 Super",5,"RTX 2060",5,"RTX 2050 (노트북)",3]],
["GTX 16",["GTX 1660 Ti",4,"GTX 1660 Super",4,"GTX 1660",4,"GTX 1650 Super",4,"GTX 1650",3,"GTX 1630",2]],
["GTX 10",["GTX 1080 Ti",6,"GTX 1080",6,"GTX 1070 Ti",5,"GTX 1070",5,"GTX 1060",4,"GTX 1050 Ti",2,"GTX 1050",2,"GT 1030",0]],
["GTX 900, 700",["GTX 980 Ti",5,"GTX 980",4,"GTX 970",4,"GTX 960",2,"GTX 950",1,"GTX 750 Ti",1]],
["라데온 RX 9000",["RX 9070 XT",7,"RX 9070",7,"RX 9070 GRE",7,"RX 9060 XT",7,"RX 9060",7]],
["라데온 RX 7000",["RX 7900 XTX",7,"RX 7900 XT",7,"RX 7900 GRE",7,"RX 7800 XT",7,"RX 7700 XT",7,"RX 7600 XT",7,"RX 7600",7]],
["라데온 RX 6000",["RX 6950 XT",7,"RX 6900 XT",7,"RX 6800 XT",7,"RX 6800",7,"RX 6750 XT",7,"RX 6700 XT",7,"RX 6650 XT",6,"RX 6600 XT",6,"RX 6600",5,"RX 6500 XT",3,"RX 6400",2]],
["라데온 RX 5000, 500, 400",["RX 5700 XT",6,"RX 5700",6,"RX 5600 XT",5,"RX 5500 XT",4,"RX 590",4,"RX 580",4,"RX 570",4,"RX 480",4,"RX 470",4,"RX 560",1,"RX 550",1]],
["인텔 아크",["Arc B580",7,"Arc B570",6,"Arc A770",6,"Arc A750",5,"Arc A580",5,"Arc A380",2]],
["내장 그래픽",["라데온 780M, 890M",1,"인텔 아크 내장",1,"사무용 노트북",0]]];
const T={},OLD=["사무용 노트북","GTX 750 Ti","GTX 960","GTX 1650","GTX 1060","RTX 2060"];
L.forEach(([,c])=>{for(let i=0;i<c.length;i+=2)T[c[i]]=c[i+1]});
const fix=v=>/^사무용/.test(v)?OLD[0]:typeof v==="string"&&v in T?v:OLD[+v]||OLD[4];
return{T,fix,tier:v=>T[fix(v)],SH:["내장 그래픽","GTX 750 Ti","GTX 960","GTX 1650","GTX 1060","RTX 2060","RTX 2070","RTX 4060"],
opts:v=>{v=fix(v);return L.map(([g,c])=>`<optgroup label="${g}">${c.filter((_,i)=>i%2===0).map(n=>`<option${n===v?" selected":""}>${n}</option>`).join("")}</optgroup>`).join("")}}})();
