import json,asyncio
from playwright.async_api import async_playwright
m=json.load(open('blobmap.json'));FONT=m['4d86b169ebcf6a26ba8d53d3847f774e']
B=[('brand','22e97db303918eaa38db85a86fb57801','홍대·연남 게임파티룸','PC 5대에 노래방<br>루프탑 바베큐까지','지점 3곳 · 평일 주간 10만원부터','#FF2E6E'),
   ('xmas','dac8dfce','연말 모임 예약 받아요','12/24 · 25 · 31<br>날짜 먼저 잡으세요','크리스마스·송년회 날짜는 빨리 차요','#3DDC97')]
def h(w,hh,img,tag,title,sub,acc,mob):
    fs=86 if mob else 92; 
    if not mob: title=title.replace('<br>',' ')
    return f"""<html><head><style>@font-face{{font-family:P;src:url(file://{FONT}) format('woff2-variations');font-weight:45 920}}body{{margin:0;font-family:P;letter-spacing:-0.035em}}</style></head><body>
<div style="position:relative;width:{w}px;height:{hh}px;overflow:hidden;background:#16133F">
<img src="file://{img}" style="position:absolute;{'inset:0;width:100%;height:100%' if mob else 'right:0;top:0;width:60%;height:100%'};object-fit:cover">
<div style="position:absolute;inset:0;background:{'linear-gradient(180deg,rgba(22,19,63,.15) 0%,rgba(22,19,63,.55) 45%,rgba(22,19,63,.97) 100%)' if mob else 'linear-gradient(90deg,#16133F 40%,rgba(22,19,63,.85) 55%,rgba(22,19,63,0) 80%)'}"></div>
<div style="position:absolute;{'left:52px;right:52px;bottom:56px' if mob else 'left:300px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center'}">
<div style="display:inline-block;align-self:flex-start;background:{acc};color:{'#063B26' if acc=='#3DDC97' else '#fff'};font-weight:800;font-size:{34 if mob else 30}px;padding:10px 22px;border-radius:999px;margin-bottom:22px;width:fit-content">{tag}</div>
<div style="color:#fff;font-weight:900;font-size:{fs if mob else 72}px;line-height:1.12">{title}</div>
<div style="color:#FFC94D;font-weight:700;font-size:{38 if mob else 34}px;margin-top:20px">{sub}</div></div></div></body></html>"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for key,ph,tag,title,sub,acc in B:
            img=m.get(ph) or [v for k,v in m.items() if k.startswith(ph[:8])][0]
            for mob,(w,hh) in ((True,(750,600)),(False,(1920,400))):
                pg=await b.new_page(viewport={'width':w,'height':hh});open('thumb/b.html','w').write(h(w,hh,img,tag,title,sub,acc,mob))
                await pg.goto('file:///home/claude/ss/thumb/b.html');await pg.wait_for_timeout(400)
                await pg.screenshot(path=f"banner_{key}_{'m' if mob else 'pc'}.jpg",type='jpeg',quality=88);await pg.close()
        await b.close()
asyncio.run(main())
