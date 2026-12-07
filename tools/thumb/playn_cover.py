#!/usr/bin/env python3
"""플레이앤 릴스 커버 (LOADOUT 틀 2026-12-05 / "style":"loadout" 로드아웃형 2026-12-07(title·sub·bubble·l1·l2) / "style":"smeller" 스멜러형 2026-12-07: {"hl":"상자 줄","lines":["흰 줄","흰 줄"]})
사용: python3 tools/thumb/playn_cover.py cover.json out.jpg
cover.json 예:
{"appid":2870790,"shot":5,"cx":900,          # Steam 공식 스크린샷 번호(0부터)·가운데 x(1920 기준). 또는 "img": 로컬 경로/URL
 "title":"DUMPSTER ^GANG^",                  # 영문 대문자, ^…^ 부분이 노란색
 "sub":"덤프스터 갱 · 1~4인 협동 · 무료 체험판",
 "bubble":"나만\\n잡혀?!", "bubble_pos":"left:70px;top:620px",
 "l1":"너구리 넷이 털다", "l2":"한 명만 잡혀감"}  # 아래 2줄, 둘째 줄이 노란 상자
규칙: AI 이미지 금지(실제 게임 화면만) · 글자는 y 300~1620(그리드 3:4 안전영역) · l1·l2 각 9자 안팎
"""
import json, sys, os, io, urllib.request, tempfile
from PIL import Image
spec = json.load(open(sys.argv[1])); out = os.path.abspath(sys.argv[2])
here = os.path.dirname(os.path.abspath(__file__)); tmp = tempfile.mkdtemp()
def get(u):
    return Image.open(io.BytesIO(urllib.request.urlopen(u).read()) if u.startswith('http') else u).convert('RGB')
if spec.get('img'): im = get(spec['img'])
else:
    a = str(spec['appid']); d = json.load(urllib.request.urlopen(f'https://store.steampowered.com/api/appdetails?appids={a}&l=korean'))[a]['data']
    im = get(d['screenshots'][spec.get('shot', 0)]['path_full'])
im = im.resize((1920, round(im.height * 1920 / im.width)))
sm = spec.get('style') in ('smeller','loadout')  # 2026-12-07 스멜러형: 9:16 꽉 채움
cx = spec.get('cx', 960); w = round(im.height * (0.5625 if sm else 0.8)); x0 = max(0, min(im.width - w, cx - w // 2))
im.crop((x0, 0, x0 + w, im.height)).save(f'{tmp}/img.jpg', quality=95)
spec['img'] = 'file://' + tmp + '/img.jpg'
import subprocess
js = f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch({{args:['--allow-file-access-from-files']}});const p=await b.newPage({{viewport:{{width:1080,height:1920}}}});
await p.goto('file://{here}/'+({json.dumps({'smeller':'playn_cover_sm.html','loadout':'playn_cover_lo.html'}.get(spec.get('style'),'playn_cover.html'))})+'#'+encodeURIComponent({json.dumps(json.dumps(spec, ensure_ascii=False))}));
await p.waitForSelector('body[data-ok]',{{timeout:20000}});await p.waitForTimeout(400);await p.screenshot({{path:{json.dumps(out)},type:'jpeg',quality:92}});await b.close()}})();"""
open(f'{tmp}/r.js', 'w').write(js); subprocess.run(['node', f'{tmp}/r.js'], check=True)
print(json.dumps({'cover': out}, ensure_ascii=False))
