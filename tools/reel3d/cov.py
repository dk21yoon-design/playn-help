from playwright.sync_api import sync_playwright as P
import subprocess as S
F="@font-face{font-family:P;font-weight:900;src:url(Pretendard-Black.otf)}@font-face{font-family:P;font-weight:800;src:url(Pretendard-ExtraBold.otf)}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;position:relative;overflow:hidden;background:#0b0a26;color:#fff;font-family:P;text-align:center}.x{position:absolute;left:0;right:0;white-space:nowrap}"
JS="document.querySelectorAll('#ui>*').forEach(e=>e.style.display='none')"
with P() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    def bg(q,t,cam,o,js=''):
        g=b.new_page(viewport={"width":1080,"height":1920}); g.goto(f"http://localhost:8097/{q}.html?e={q}"); g.wait_for_function("window.READY",timeout=90000); g.evaluate(f"seek({t})"); g.evaluate(JS)
        if cam: g.evaluate(f"import('./lib.js').then(l=>{{{js};l.look({cam[0]},{cam[1]});l.draw()}})"); g.wait_for_timeout(300)
        g.screenshot(path=o); g.close()
    bg('pc',5.6,([1.3,3.0,12.0],[.85,1.45,.2]),'bg_pc.png'); bg('worth',1.9,([-.9,3.2,11.6],[-.25,1.25,.6]),'bg_worth.png'); bg('excuse',6.4,([-.5,3.2,10.6],[-.15,1.95,.3]),'bg_excuse.png')
    S.run("""ffmpeg -v error -y -ss 9.75 -i /tmp/w/mv/1496970_0.mp4 -frames:v 1 -filter_complex "[0]split[a][b];[a]scale=-2:1920,crop=1080:1920,gblur=sigma=30,eq=brightness=-.12[x];[b]crop=1380:1080:270:0,scale=1080:-2[y];[x][y]overlay=0:470" bg_free8.png""",shell=True)
    def mk(q,o,T,s,say,l1,l2,top,bot,off,fs,sx=92,tail=120):
        h=f"""<meta charset=utf-8><style>{F}.bg{{position:absolute;left:0;top:{off}px;width:1080px;height:1920px;background:url(bg_{q}.png)}}.g1{{position:absolute;left:0;right:0;top:0;height:{top+240}px;background:linear-gradient(#0b0a26 {max(0,off)*100/(top+240)+18}%,#0b0a2600)}}.g2{{position:absolute;left:0;right:0;top:{bot-190}px;bottom:0;background:linear-gradient(#07061a00,#07061a 170px)}}.a{{top:{top}px;font:900 112px P;letter-spacing:-.04em;-webkit-text-stroke:16px #0b0a26;paint-order:stroke fill}}.a b{{color:#FFC93C}}.s{{top:{top+136}px;font:800 46px P;letter-spacing:-.02em;-webkit-text-stroke:12px #0b0a26;paint-order:stroke fill}}.q{{position:absolute;right:{sx}px;top:{top+232}px;background:#fff;color:#14122e;font:900 50px/1.25 P;border-radius:28px;padding:22px 34px;letter-spacing:-.03em}}.q:after{{content:"";position:absolute;left:{tail}px;bottom:-34px;border:18px solid transparent;border-top:36px solid #fff;border-bottom:0}}.l1{{top:{bot}px;font:900 {fs}px P;letter-spacing:-.045em}}.l2{{top:{bot+fs+36}px}}.l2 span{{display:block;margin:0 24px;background:#FFC93C;color:#0d0c20;font:900 {fs}px P;letter-spacing:-.045em;padding:10px 0 20px}}.k{{top:{bot+2*fs+120}px;font:800 30px P;letter-spacing:.32em}}</style><div class=bg></div><div class=g1></div><div class=g2></div><div class='x a'>{T}</div><div class='x s'>{s}</div><div class=q>{say}</div><div class='x l1'>{l1}</div><div class='x l2'><span>{l2}</span></div><div class='x k'>PLAY N</div>"""
        open('c.html','w').write(h); g=b.new_page(viewport={"width":1080,"height":1920}); g.goto("http://localhost:8097/c.html"); g.evaluate("document.fonts.ready"); g.wait_for_timeout(500); g.screenshot(path=o,type="jpeg",quality=93); g.close()
    D=dict(free8=("스팀 <b>게임</b>","여덟이 모이면 할 공짜 게임 4개","쟤 아니야?","친구 8명이 해도","0원인 게임 4개",122),
     pc=("스팀 <b>게임</b>","91개 최소 사양을 다 적어 봤어요","왜 나만<br>안 켜져?","친구들 컴퓨터 넣으면","돌아가는 게임만 남김",108),
     worth=("산 <b>게임</b>","45,000원짜리로 계산해 봤어요","두 시간<br>했는데…","몇 시간 해야","본전일까?",124),
     excuse=("5:5 <b>내전</b>","질 때마다 핑계가 바뀜","마우스가<br>이상해","내전할 때 꼭 있는","핑계 대는 친구",120))
    for q,(T,s,say,l1,l2,fs) in D.items():
        mk(q,f'cover_{q}.jpg',T,s,say,l1,l2,318,1190,40 if q!='free8' else 20,fs,660 if q=='worth' else 92); mk(q,f'cover_yt_{q}.jpg',T,s,say,l1,l2,430,1190,(60 if q=='worth' else 150) if q!='free8' else 90,min(fs,112),660 if q=='worth' else 92)
S.run("montage cover_free8.jpg cover_pc.jpg cover_worth.jpg cover_excuse.jpg cover_yt_free8.jpg cover_yt_pc.jpg cover_yt_worth.jpg cover_yt_excuse.jpg -tile 4x -geometry 450x+6+6 covs.jpg",shell=True)
