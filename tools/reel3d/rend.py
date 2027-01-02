import sys,json
from playwright.sync_api import sync_playwright as P
q,k,n=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); N=int(json.load(open(f'tl_{q}.json'))['end']*30)
import os; os.makedirs(f'f_{q}',exist_ok=True)
with P() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); g=b.new_page(viewport={"width":1080,"height":1920}); g.on("pageerror",lambda e:print("ERR",e))
    g.goto(f"http://localhost:8097/{q}.html?e={q}"); g.wait_for_function("window.READY",timeout=90000)
    for i in range(k,N,n): g.evaluate(f"seek({i/30})"); g.screenshot(path=f"f_{q}/{i:05d}.jpg",type="jpeg",quality=95)
print('ok',N)
