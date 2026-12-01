import json,asyncio
from playwright.async_api import async_playwright
m=json.load(open('blobmap.json')); spec=json.load(open('spec.json'))
FONT=m['4d86b169ebcf6a26ba8d53d3847f774e']
PH={'hongdae':{'day':'a7daa9bc3238b052c8ebebfde9ff0aab','night':'22e97db303918eaa38db85a86fb57801','full':'64a0c05bd690de61fda3ce76cc3dd4eb'},
    'yeonnam':{'day':'7e368db3e25694f1f1897223f6a0a75d','night':'8b515e0ae61a3d3a90b14a3af629745f','full':'de0fb0385cf9324d3fcbdb4ddb8bc289'},
    'yeontral':{'day':'7052b88b41e5feef81e408e5e96092fb','night':'50ed936acc073cfa9625ce0711188659','full':'f5c40f43673906d454f8e19f054eb0da'}}
BN={'hongdae':'홍대루프탑점','yeonnam':'연남루프탑점','yeontral':'연트럴파크점'}
PN={'day':('주간','11:00 ~ 17:30'),'night':('나이트','19:00 ~ 다음 날 09:30'),'full':('통대관 22시간','12:00 ~ 다음 날 10:00')}
def html(x):
    pn,tm=PN[x['pkg']]; D=x['kind']=='D'
    badge=('평일','#3DDC97','#063B26') if D else ('주말·공휴일','#FF2E6E','#FFFFFF')
    price=f"{x['sale']//10000}만원"
    return f"""<html><head><style>@font-face{{font-family:P;src:url(file://{FONT}) format('woff2-variations');font-weight:45 920}}
body{{margin:0;width:1000px;height:1000px;font-family:P;letter-spacing:-0.03em}}</style></head><body>
<div style="position:relative;width:1000px;height:1000px;overflow:hidden;background:#16133F">
<img src="file://{m[PH[x['branch']][x['pkg']]]}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
<div style="position:absolute;left:0;right:0;top:0;height:220px;background:linear-gradient(180deg,rgba(0,0,0,.45),rgba(0,0,0,0))"></div>
<div style="position:absolute;top:44px;left:44px;background:#fff;color:#16133F;font-size:46px;font-weight:800;padding:14px 30px;border-radius:999px">{BN[x['branch']]}</div>
<div style="position:absolute;top:44px;right:44px;background:{badge[1]};color:{badge[2]};font-size:46px;font-weight:900;padding:14px 30px;border-radius:999px">{badge[0]}</div>
<div style="position:absolute;left:0;right:0;bottom:0;background:rgba(22,19,63,.94);padding:40px 48px 44px;display:flex;align-items:flex-end;justify-content:space-between">
<div><div style="color:#fff;font-size:92px;font-weight:900;line-height:1">{pn}</div>
<div style="color:#C9C5EE;font-size:40px;font-weight:600;margin-top:16px">{tm}</div></div>
<div style="color:#FFC94D;font-size:96px;font-weight:900;line-height:1">{price}</div></div>
<div style="position:absolute;left:48px;bottom:226px;background:#FF2E6E;color:#fff;font-size:30px;font-weight:800;padding:8px 18px;border-radius:10px">PC 5대 · 노래방 · 루프탑 바베큐</div>
</div></body></html>"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1000,'height':1000})
        for i,x in enumerate(spec):
            open('thumb/t.html','w').write(html(x)); await pg.goto('file:///home/claude/ss/thumb/t.html'); await pg.wait_for_timeout(400)
            await pg.screenshot(path=f"thumb/{i:02d}_{x['branch']}_{x['pkg']}_{x['kind']}.jpg",type='jpeg',quality=90)
        await b.close()
asyncio.run(main())
