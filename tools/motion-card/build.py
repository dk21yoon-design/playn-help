#!/usr/bin/env python3
"""Play N 움직이는 카드뉴스·릴스 빌더 (2026-12-02 승인 스타일: 등불색 판 + 형광펜)
사용: python3 tools/motion-card/build.py specs/calendar12.json <작업폴더> [--voice <mNN.wav 폴더>] [--music <파일>]
결과: <작업폴더>/out/ 에 카드뉴스 장별 mp4, 릴스 mp4. 멈춘 화면(0.5초 이상)이 있으면 실패로 끝난다.
2026-12-06 추가(기본값은 예전과 같음):
  spec "enc": "vbr" → 릴스 최종 영상을 VBR 9.5M(minrate 8.5M)로 인코딩(q_hd 기준, 손으로 하던 재인코딩 흡수). 없으면 예전처럼 CRF 17
  출력 JSON "qa" → 길이·LUFS·TP·video_kbps 자동 측정, "src_share" → 트레일러(key)별 시간 비중, "warn" → 한 원본 40% 초과·kbps 8000 미만·LUFS ±0.5 벗어남
2026-12-13 추가(아침 사다리 주간 빌더 개선, 기본값은 예전과 같은 결과):
  type intro 장면 멈춤 사전 검사 → 렌더 전에 트레일러 원본에서 freezedetect(n=0.003, d=1.0)로 각 장면 구간 [ss, ss+장면 길이]의 멈춤을 찾아
  출력 JSON "pre_freeze" 와 warn 에 적는다(1차 빌드가 끝까지 렌더된 뒤에야 멈춤을 알던 것: R242·R244·R264·R265 재빌드 반복)
  spec "kb_full": true → 게임 화면 천천히 확대(kb)를 5초 고정 대신 장면 길이만큼 늘린다(목소리 때문에 5초 넘는 장면 끝이 멈추는 것 방지)
  spec "auto_ss": true → 멈춤이 걸린 장면의 ss 를 앞뒤 0.5초 단위(최대 ±8초)로 옮겨 멈춤 없고 다른 장면과 안 겹치는 곳으로 자동 이동, "ss_moved" 에 기록"""
import json,os,sys,subprocess,shutil,urllib.request,glob,wave,re
HERE=os.path.dirname(os.path.abspath(__file__))
BUILDER_VERSION='motion-card 20261213'
def run(c,**k): return subprocess.run(c,check=True,**k)
def hl(t,d=None):
    out='';on=False
    for part in t.split('^'):
        out+=(f'<span class="hl"'+(f' style="--d:{d}s"' if d else '')+f'>{part}</span>') if on else part
        on=not on
    return out
def stage(i,n): return f'<div class="stage">STAGE {i:02d}<div>'+''.join('<i class="on"></i>' if k<i else '<i></i>' for k in range(n))+'</div></div>'
def fonts(W):
    if os.path.exists(f'{W}/pv.woff2'): return
    run(['npm','pack','--silent','pretendard','@fontsource/black-han-sans'],cwd=W,stdout=subprocess.DEVNULL)
    for f in glob.glob(f'{W}/*.tgz'): run(['tar','xzf',f,'--one-top-level'],cwd=W)
    def find(pat): return glob.glob(f'{W}/**/{pat}',recursive=True)[0]
    shutil.copy(find('PretendardVariable.woff2'),f'{W}/pv.woff2');shutil.copy(find('black-han-sans-korean-400-normal.woff2'),f'{W}/bhs-k.woff2');shutil.copy(find('black-han-sans-latin-400-normal.woff2'),f'{W}/bhs-l.woff2')
def trailer(W,appid,movie=0):
    f=f'{W}/t{appid}_{movie}.mp4'
    if not os.path.exists(f):
        # 한국 스토어에서 막힌 게임(POE2 = 카카오게임즈 국내 서비스)은 US 스토어에서 트레일러를 받는다 (2026-12-06)
        for cc in ('KR','US'):
            r=json.load(urllib.request.urlopen(urllib.request.Request(f'https://store.steampowered.com/api/appdetails?appids={appid}&l=koreana&cc={cc}',headers={'User-Agent':'Mozilla/5.0'}),timeout=30))[str(appid)]
            if r.get('success'): d=r['data'];break
        run(['ffmpeg','-y','-loglevel','error','-t','150','-i',d['movies'][movie]['hls_h264'],'-map','0:v:0','-vf','scale=-2:720','-c:v','libx264','-crf','20','-preset','veryfast','-an',f])
    return f
def seg(W,name,src,ss,dur,vf,subcrop=False):
    d=f'{W}/{name}';shutil.rmtree(d,ignore_errors=True);os.makedirs(d)
    run(['ffmpeg','-y','-loglevel','error','-ss',str(ss),'-t',str(dur),'-i',src,'-vf','fps=30,'+(f'crop={subcrop},' if isinstance(subcrop,str) else 'crop=iw:ih*0.84:0:0,' if subcrop else '')+vf,'-q:v','3',f'{d}/%04d.jpg'])
V_CAR='scale=960:540:force_original_aspect_ratio=increase,crop=960:540';V_REEL='scale=-2:900,crop=984:900';V_BLEED='scale=-2:1180,crop=1080:1180'
# 사장님 2026-12-18 "게임 화면이 확대돼서 잘 안 보임": 꽉 채우면 가로 51%만 보임 → frame=mid(가로 80%)·fit(전체) 선택
def v_bleed(mode):
    if mode not in ('mid','fit'): return V_BLEED
    fg='scale=1080:-2' if mode=='fit' else 'scale=1350:-2,crop=1080:ih'
    return f'split[a][b];[a]scale=-2:1180,crop=1080:1180,gblur=sigma=30,eq=brightness=-0.12[bg];[b]{fg}[fg];[bg][fg]overlay=0:(H-h)/2'
def page(W,name,body,cls):
    css=open(f'{HERE}/style.css').read()
    open(f'{W}/{name}','w').write(f'<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>{css}</style></head><body class="{cls}">{body}</body></html>')
def render(W,html,out,w,h):
    env=dict(os.environ,NODE_PATH=subprocess.run(['npm','root','-g'],capture_output=True,text=True).stdout.strip())
    shutil.rmtree(f'{W}/{out}',ignore_errors=True);run(['node',f'{HERE}/render.js',html,out,str(w),str(h)],cwd=W,env=env)
def enc(W,frames,out,start=None,n=None,audio=None,vbr=False):
    c=['ffmpeg','-y','-loglevel','error','-framerate','30']+(['-start_number',str(start)] if start is not None else [])+['-i',f'{W}/{frames}/%05d.jpg']
    if audio: c+=['-i',audio]
    if n: c+=['-frames:v',str(n)]
    rc=['-b:v','9.5M','-minrate','8.5M','-maxrate','12M','-bufsize','19M'] if vbr else ['-crf','17']
    c+=['-c:v','libx264','-pix_fmt','yuv420p']+rc+['-movflags','+faststart']+(['-c:a','aac','-b:a','160k','-shortest'] if audio else [])+[out];run(c)
def measure(f):
    """빌드 후 숫자 검사(손으로 하던 ffprobe·loudnorm 측정)."""
    p=json.loads(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_type,bit_rate','-of','json',f],capture_output=True,text=True).stdout or '{}')
    q={'duration_s':round(float(p.get('format',{}).get('duration',0)),2)}
    vb=[s.get('bit_rate') for s in p.get('streams',[]) if s.get('codec_type')=='video']
    q['video_kbps']=int(int(vb[0])/1000) if vb and vb[0] else None
    if any(s.get('codec_type')=='audio' for s in p.get('streams',[])):
        r=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-vn','-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True).stderr
        m=re.search(r'\{[^{}]*"input_i"[^{}]*\}',r)
        if m:
            j=json.loads(m.group(0));q['lufs']=float(j['input_i']);q['tp']=float(j['input_tp'])
    return q
def share(used):
    t={}
    for u in used: t[u['key']]=t.get(u['key'],0)+max(0,u['end']-u['start'])
    s=sum(t.values()) or 1
    return {k:round(v/s,2) for k,v in t.items()}
def freeze(f):
    r=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-vf','freezedetect=n=0.003:d=0.5','-an','-f','null','-'],capture_output=True,text=True).stderr
    return [l.split('freeze_start: ')[1] for l in r.splitlines() if 'freeze_start' in l]
_FZ={}
def src_freezes(src):
    """트레일러 원본의 1초 이상 멈춤 구간 [(시작,끝)]. 화면의 천천히 확대(kb)가 1초 아래 멈춤은 대부분 가려서 d=1.0
    (R265 최종 spec 검증: 0.5초 기준이면 통과한 장면 3곳이 걸려 오탐, 1.0초 기준은 1곳)"""
    if src in _FZ: return _FZ[src]
    r=subprocess.run(['ffmpeg','-hide_banner','-i',src,'-vf','freezedetect=n=0.003:d=1.0','-an','-f','null','-'],capture_output=True,text=True).stderr
    st=[float(x) for x in re.findall(r'freeze_start: ([\d.]+)',r)];en=[float(x) for x in re.findall(r'freeze_end: ([\d.]+)',r)]
    dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',src],capture_output=True,text=True).stdout.strip() or 0)
    _FZ[src]=([(a,(en[i] if i<len(en) else dur)) for i,a in enumerate(st)],dur);return _FZ[src]
def hits(fz,a,b): return [(round(x,2),round(y,2)) for x,y in fz if x<b and y>a]
def precheck(W,spec,D):
    """type intro: 렌더 전 장면별 원본 멈춤 검사. auto_ss 면 ss 를 옮긴다."""
    sc=spec['scenes'];rep=[];moved=[]
    def key(s): return (s.get('appid',spec['appid']),s.get('movie',spec.get('movie',0)))
    for i,s in enumerate(sc):
        src=trailer(W,*key(s));fz,dur=src_freezes(src);h=hits(fz,s['ss'],s['ss']+D[i])
        if not h: continue
        rep.append({'scene':i,'ss':s['ss'],'freeze':h})
        if not spec.get('auto_ss'): continue
        others=[(o['ss'],o['ss']+D[j]) for j,o in enumerate(sc) if j!=i and key(o)==key(s)]
        for k in range(1,17):
            ok=None
            for c in (s['ss']+k*.5,s['ss']-k*.5):
                c=round(c,2)
                if c<0 or c+D[i]>dur-0.2 or hits(fz,c,c+D[i]) or any(c<b and c+D[i]>a for a,b in others): continue
                ok=c;break
            if ok is not None: moved.append({'scene':i,'from':s['ss'],'to':ok});s['ss']=ok;break
    return rep,moved
def wavlen(f):
    w=wave.open(f);return w.getnframes()/w.getframerate()
def voice_durs(vdir,n,gap=.35,tail=.5):
    o=0 if os.path.exists(f'{vdir}/m00.wav') else 1  # PC 생성기는 m00부터 만든다
    fs=[f'{vdir}/m{i+o:02d}.wav' for i in range(n)]
    return fs,[round(wavlen(f)+gap+(tail if i==n-1 else 0),2) for i,f in enumerate(fs)]
def mix(W,fs,durs,music,out):
    """work_standard 1번: 나레이션 70Hz HP·3kHz +3dB·컴프 3:1, loudnorm -14 / 음악은 나레이션 구간 0.12배"""
    total=sum(durs);ins=[];fc=[];t=0
    for i,f in enumerate(fs):
        ins+=['-i',f];fc.append(f'[{i}:a]highpass=f=70,equalizer=f=3000:t=q:w=1:g=3,acompressor=ratio=3,adelay={int((t+.12)*1000)}:all=1[v{i}]');t+=durs[i]
    fc.append(''.join(f'[v{i}]' for i in range(len(fs)))+f'amix=inputs={len(fs)}:normalize=0,apad=whole_dur={total:.2f},loudnorm=I=-14:TP=-2[vo]')
    if music:
        ins+=['-stream_loop','-1','-i',music];m=len(fs)
        fc.append(f'[vo]asplit[vo1][vo2];[{m}:a]atrim=0:{total:.2f},volume=0.5,afade=t=out:st={max(total-3.5,0):.2f}:d=3.5[mu];[mu][vo1]sidechaincompress=threshold=0.02:ratio=12:attack=20:release=250[md];[md][vo2]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5[a]')
    else: fc.append('[vo]anull[a]')
    run(['ffmpeg','-y','-loglevel','error']+ins+['-filter_complex',';'.join(fc),'-map','[a]','-t',str(total),'-ar','44100',out])
def reg_save(rid,rows):
    """쓴 트레일러 구간을 공용 기록(playn_clip_registry)에 남긴다. 키가 없으면 건너뛴다."""
    k=os.environ.get('PLAYN_KEY');t=os.environ.get('PLAYN_TICKET')
    if not rid or not rows or not (k or t): return 'skip'
    if k: req=urllib.request.Request('https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-publish?mode=clips',data=json.dumps({'reel':rid,'rows':rows}).encode(),headers={'x-playand-key':k,'content-type':'application/json'})
    else: req=urllib.request.Request('https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-hq',data=json.dumps({'action':'clips_set','reel':rid,'rows':rows,'ticket':t}).encode(),headers={'content-type':'application/json'})
    return urllib.request.urlopen(req,timeout=30).read().decode()[:80]
def main():
    spec=json.load(open(sys.argv[1]));W=os.path.abspath(sys.argv[2]);os.makedirs(f'{W}/out',exist_ok=True)
    vdir=sys.argv[sys.argv.index('--voice')+1] if '--voice' in sys.argv else None
    music=sys.argv[sys.argv.index('--music')+1] if '--music' in sys.argv else None
    fonts(W);O=f'{W}/out';src=spec.get('source','영상: 공식 Steam 트레일러');bad=[];pre=[];moved=[]
    if spec['type']=='calendar':
        G=spec['games'];n=len(G)+2
        for g in G:
            t=trailer(W,g['appid'],g.get('movie',0));seg(W,'c_'+g['k'],t,g['ss'],6,V_CAR,g.get('subcrop'));seg(W,'r_'+g['k'],t,g.get('ss_reel',g['ss']),9,V_REEL,g.get('subcrop'))
        FT=f'<div class="ft">Play N<small>{src} · {spec["checked"]}</small></div>'
        def fan(pos): return ''.join(f'<div class="vid fan" style="left:{x}px;top:{y}px;--r:{r}deg;animation-delay:{.05+i*.16}s"><img data-seg="c_{g["k"]}"></div>' for i,(g,(x,y,r)) in enumerate(zip(G,pos)))
        def rows(t0): return '<div class="rows">'+''.join(f'<div class="row" style="animation-delay:{t0+i*.22}s,{t0+1.4+i*.7}s"><em>{g["short"]}</em><b>{g["n"]}</b><small>{g["pl"]}</small></div>' for i,g in enumerate(G))+'</div>'
        if spec.get('carousel'):  # 2026-12-03 사장님: 캐러셀+릴스 2개 발행 금지, 기본은 릴스 하나만
          S=[f'<section class="s" data-dur="6">{stage(1,n)}<h1 class="cov">{spec["title"][0]}<br>{hl(spec["title"][1],1.6)}</h1>{fan([(40,450,-6),(590,430,5),(290,610,-2),(70,800,4),(600,810,-5)])}<div class="sub" style="top:1090px">{spec["cover_sub"]}</div>{FT}</section>']
          for i,g in enumerate(G):
              sm=' sm' if len(g['n'])>12 else '';chips=''.join(f'<b class="{"k" if j==0 else ""}" style="animation-delay:{1.0+j*.15}s">{c}</b>' for j,c in enumerate(g['chips']))
              S.append(f'<section class="s" data-dur="6">{stage(i+2,n)}<div class="dt">{g["d"]} <small>{g["w"]}</small></div><h1 class="nm{sm}">{hl("^"+g["n"]+"^",1.3)}</h1><div class="vid main"><img data-seg="c_{g["k"]}"></div><div class="chips">{chips}</div><div class="sub">{g["sub"]}</div><div class="body">{g["body"]}</div>{FT}</section>')
          S.append(f'<section class="s" data-dur="6">{stage(n,n)}<h1 class="cov">{spec["end_title"][0]}<br>{hl(spec["end_title"][1],2.0)}</h1>{rows(.05)}<div class="pills"><b style="animation-delay:2.2s">저장해 두기</b><b style="animation-delay:2.4s">같이 할 친구에게 보내기</b></div>{FT}</section>')
          page(W,'car.html',''.join(S),'car');render(W,'car.html','fcar',1080,1350)
          for i in range(n): enc(W,'fcar',f'{O}/card_{i+1:02d}.mp4',i*180,180)
          enc(W,'fcar',f'{O}/card_preview.mp4');bad+=[('card',x) for x in freeze(f'{O}/card_preview.mp4')]
        fs,D=voice_durs(vdir,n) if vdir else (None,spec.get('durs',[4.4]+[4.8]*len(G)+[3.8]))
        R=[f'<section class="s" data-dur="{D[0]}">{stage(1,n)}<h1 class="cov first">{spec["title"][0]}<br>{hl(spec["reel_title2"],1.2)}</h1>{fan([(60,580,-5),(510,620,4),(100,850,3),(500,920,-4),(280,1130,2)])}<div class="capt" style="top:1472px"><p>{hl(spec["hook_cap"],2.2)}</p></div><div class="ft">Play N</div></section>']
        for i,g in enumerate(G):
            sm=' sm' if len(g['n'])>12 else ''
            R.append(f'<section class="s" data-dur="{D[i+1]}">{stage(i+2,n)}<div class="dt">{g["d"]} <small>{g["w"]}</small></div><h1 class="nm{sm}">{g["n"]}</h1><div class="vid main"><img data-seg="r_{g["k"]}"></div><div class="capt"><p>{hl(g["cap"],g.get("hl_at",1.5))}</p></div><div class="ft">Play N · {src}</div></section>')
        R.append(f'<section class="s" data-dur="{D[-1]}">{stage(n,n)}<h1 class="cov">{spec["end_title"][0]}<br>{spec["end_title"][1].replace("^","")}</h1>{rows(.2)}<div class="capt"><p>{hl(spec["cta_cap"],1.4)}</p></div><div class="ft">Play N</div></section>')
        page(W,'reel.html',''.join(R),'reel');render(W,'reel.html','freel',1080,1920)
    else:
        sc=spec['scenes'];n=len(sc)
        fs,D=voice_durs(vdir,n) if vdir else (None,spec.get('durs',[3.4]*n))
        pre,moved=precheck(W,spec,D)
        for i,s in enumerate(sc): seg(W,f'i_{i}',trailer(W,s.get('appid',spec['appid']),s.get('movie',spec.get('movie',0))),s['ss'],9,v_bleed(s.get('frame',spec.get('frame'))),s.get('subcrop',spec.get('subcrop')))
        N=[]
        for i,s in enumerate(sc):
            ca=' class="sq"' if spec.get('chip_anim')=='squash' else '';chips=''.join(f'<b{ca} style="animation-delay:{.6+j*.18:.2f}s">{c}</b>' for j,c in enumerate(s.get('chips',[])))
            kb=f' style="--kb:{D[i]}s"' if spec.get('kb_full') else ''
            N.append(f'<section class="s" data-dur="{D[i]}"{kb}><div class="bleed"><img data-seg="i_{i}"></div><div class="kick">{spec["kick"]}</div>{stage(i+1,n)}<div class="panel"><h2>{hl(s["a"],.55)}<br>{hl(s["b"],.75)}</h2><div class="chips">{chips}</div><div class="ft">Play N · {src}</div></div></section>')
        page(W,'reel.html',''.join(N),'intro');render(W,'reel.html','freel',1080,1920)
    used=[]
    if spec['type']=='calendar':
        for i,g in enumerate(G):
            used.append({'key':f"steam:{g['appid']}:{g.get('movie',0)}",'name':g['n'],'start':g['ss'],'end':g['ss']+6})
            rs=g.get('ss_reel',g['ss']);used.append({'key':f"steam:{g['appid']}:{g.get('movie',0)}",'name':g['n'],'start':rs,'end':rs+D[i+1]})
    else:
        for i,s_ in enumerate(sc): used.append({'key':f"steam:{s_.get('appid',spec['appid'])}:{s_.get('movie',spec.get('movie',0))}",'name':spec.get('name',str(spec['appid'])),'start':s_['ss'],'end':s_['ss']+D[i]})
    audio=None
    if vdir: audio=f'{W}/mix.wav';mix(W,fs,D,music,audio)
    enc(W,'freel',f'{O}/reel.mp4',audio=audio,vbr=spec.get('enc')=='vbr');bad+=[('reel',x) for x in freeze(f'{O}/reel.mp4')]
    qa=measure(f'{O}/reel.mp4');qa['builder_version']=BUILDER_VERSION
    ss=share(used[1::2] if spec['type']=='calendar' else used)  # calendar는 (카드, 릴스) 쌍이라 릴스 구간만
    warn=[f'한 원본 {int(v*100)}%: {k}' for k,v in ss.items() if v>0.40]
    if qa.get('video_kbps') and qa['video_kbps']<8000: warn.append(f"video_kbps {qa['video_kbps']} < 8000 (spec \"enc\":\"vbr\")")
    if 'lufs' in qa and abs(qa['lufs']+14)>0.5: warn.append(f"LUFS {qa['lufs']} (목표 -14±0.5)")
    left=[p for p in pre if p['scene'] not in {m['scene'] for m in moved}]
    if left: warn.append('원본 멈춤 구간에 걸친 장면: '+', '.join(f"{p['scene']+1}번(ss {p['ss']} · {p['freeze']})" for p in left)+(' → spec "auto_ss": true 로 자동 이동 가능' if not spec.get('auto_ss') else ' → 옮길 자리 없음'))
    # 커버: 첫 장면 2.4초. 프로필 그리드는 3:4라 위아래 240px씩 잘린다 → 핵심 글자는 y 300~1620 안
    run(['ffmpeg','-y','-loglevel','error','-ss','2.4','-i',f'{O}/reel.mp4','-frames:v','1','-q:v','2',f'{O}/cover.jpg'])
    # 2026-12-05 사장님 확정: 커버는 LOADOUT 틀(tools/thumb/playn_cover.py). spec["cover"]가 있으면 그걸로 덮어쓴다
    if spec.get('cover'):
        cj=f'{W}/cover.json';cv=dict(spec['cover']);cv.setdefault('appid',spec.get('appid'))
        json.dump(cv,open(cj,'w'),ensure_ascii=False)
        run(['python3',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','thumb','playn_cover.py'),cj,f'{O}/cover.jpg'])
    reg='skip' if bad else reg_save(spec.get('reel_id'),used)
    print(json.dumps({'out':O,'durs':D,'voice':bool(vdir),'freeze':bad,'clips':reg,'used':used,'qa':qa,'src_share':ss,'warn':warn,'pre_freeze':pre,'ss_moved':moved},ensure_ascii=False))
    if bad: sys.exit(2)
main()
