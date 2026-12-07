const { chromium } = require('/home/claude/thumb/node_modules/playwright-core');
const fs=require('fs'); const nm='file:///home/claude/thumb/node_modules';
const O=JSON.parse(fs.readFileSync('off.json'));
const head=`<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${nm}/pretendard/dist/web/static/pretendard.css">
<style>*{margin:0;padding:0;box-sizing:border-box}body{width:1080px;height:1920px;overflow:hidden;font-family:Pretendard;background:#000;position:relative}
.bgb{position:absolute;inset:-60px;width:1200px;height:2040px;object-fit:cover;filter:blur(40px) brightness(.45)}
.bg{position:absolute;left:0;top:243px;width:1080px;height:1434px;object-fit:cover;-webkit-mask-image:linear-gradient(#0000,#000 8%,#000 92%,#0000)}
.w{position:absolute;left:0;top:285px;width:1080px;height:1350px}
.tg{position:absolute;left:0;right:0;top:243px;height:340px;background:linear-gradient(#000b,#0000)}
.bgr{position:absolute;left:0;right:0;bottom:0;height:1000px;background:linear-gradient(#0000,#000a 30%,#000e 55%,#000 100%)}
.t{position:absolute;left:0;right:0;top:${O.t}px;text-align:center;font-weight:800;font-size:66px;line-height:1;letter-spacing:-1.5px;color:#fff;white-space:nowrap}
.s{position:absolute;left:0;right:0;top:${O.s}px;text-align:center;font-weight:700;font-size:29px;line-height:1;letter-spacing:8px;color:#cfcfcf}
o{color:#FF5A2B}
.bub{position:absolute;top:300px;background:#fff;color:#111;font-weight:800;font-size:44px;line-height:1.3;text-align:center;padding:26px 30px;border-radius:28px;min-height:162px;display:flex;align-items:center;justify-content:center}
.bub i{position:absolute;bottom:-17px;width:0;height:0;border-left:11px solid transparent;border-right:11px solid transparent;border-top:18px solid #fff}
.l1{position:absolute;left:0;right:0;top:${O.l1}px;text-align:center;font-weight:800;font-size:143px;line-height:1;letter-spacing:0;color:#fff;white-space:nowrap}
.l2w{position:absolute;left:0;right:0;top:1027px;text-align:center}
.l2{display:inline-flex;align-items:center;height:168px;background:#FF5A2B;color:#0b0b0b;font-weight:800;font-size:143px;letter-spacing:0;line-height:1;padding:0 26px ${O.bp}px;white-space:nowrap}
.wm{position:absolute;left:0;right:0;top:${O.wm}px;text-align:center;font-weight:800;font-size:30px;line-height:1;letter-spacing:16px;color:#fff;padding-left:16px}
.cr{position:absolute;right:24px;top:${O.cr}px;font-size:18px;line-height:1;color:#c8c8c8;font-weight:600}
</style>`;
const S=JSON.parse(fs.readFileSync('items.json'));
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--allow-file-access-from-files']});
for(const x of S){const g=await b.newPage({viewport:{width:1080,height:1920}});
const html=head+`<body><img class="bgb" src="${x.img}"><img class="bg" src="${x.img}" style="object-position:${x.pos||'50% 50%'}"><div class="tg"></div><div class="bgr"></div><div class="w">
<div class="t">${x.t}</div><div class="s">${x.s}</div>
<div class="bub" style="${x.bx}">${x.b}<i style="${x.tail}"></i></div>
<div class="l1">${x.l1}</div><div class="l2w"><span class="l2">${x.l2}</span></div>
<div class="wm">갓나온</div><div class="cr">${x.cr}</div></div></body>`;
fs.writeFileSync('t.html',html);await g.goto('file://'+process.cwd()+'/t.html');await g.evaluate(()=>document.fonts.ready);await g.waitForTimeout(300);await g.screenshot({path:x.o.replace('.jpg','_yt.jpg'),type:'jpeg',quality:93});await g.close();}
await b.close();})();
