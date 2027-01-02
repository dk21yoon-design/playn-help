import sys,json
from playwright.sync_api import sync_playwright as P
q=sys.argv[1]; ts=[float(x) for x in sys.argv[2].split(',')]
with P() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); g=b.new_page(viewport={"width":1080,"height":1920}); g.on("pageerror",lambda e:print("ERR",e)); g.on("console",lambda m:print("C",m.text) if m.type=='error' else None)
    g.goto(f"http://localhost:8097/{q}.html?e={q}"); g.wait_for_function("window.READY",timeout=90000)
    import time,subprocess
    for i,t in enumerate(ts): a=time.time(); g.evaluate(f"seek({t})"); g.screenshot(path=f"/tmp/r/pv_{i:02d}.jpg",type="jpeg",quality=88)
    print('장당',round(time.time()-a,2)); n=len(ts)
    subprocess.run(f"montage {' '.join(f'/tmp/r/pv_{i:02d}.jpg' for i in range(n))} -tile 6x -geometry 330x+4+4 /tmp/r/pv_{q}.jpg",shell=True)
