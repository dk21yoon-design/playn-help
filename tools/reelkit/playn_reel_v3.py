#!/usr/bin/env python3
"""PLAY N 릴스 빌더 v3.20261129 (사장님 목소리 나레이션 트랙 narration + 덕킹 / 최종 멈춤 0 검사 freeze_check 자동 / 파국 순간 프리즈 freeze 빌더 흡수 / 자막 팝 caption_pop·핵심 단어 노랑 ^단어^ 빌더 흡수 / 줌 액센트 punch·interrupt 빌더 흡수 / 2026-10-05 레이아웃 정돈: 가독성 판·배지 재디자인·겹침 자동 축소·선수 보이스 장면)
  새 장면 옵션: "mic": true 또는 "mic": "T1 팀 보이스" → 그 장면은 원본 소리(선수 마이크·인게임 보이스)를 살리고 음악을 낮춤. clip.file 필요.
               "caption": "자막" → 영상 아래쪽 노란 자막(보이스 번역·대사용).
              "preview_music": {"url": "<인스타 음악 preview URL>", "start": "auto"} → out_preview.mp4 (사장님 확인용, 실제 인스타 곡). music.start도 "auto"면 드롭 지점 자동 탐색.
  "vs": {"a": "로고A.png", "b": "로고B.png", "an": "HLE", "bn": "BLG", "tag": "MSI 결승 3:2 리매치?"} → 영상 가운데 로고 맞대결 카드.
  "logo": "팀로고.png" → 아래 팀 이름 왼쪽에 로고.
  badge: "4위"·"후보 4"·"1" 처럼 숫자를 넣으면 숫자 크게 + 라벨 작게.
사용법: python3 playn_reel_v3.py spec.json out.mp4
  → out.mp4(음악 있으면 음악 포함, 없으면 무음 트랙) + out_silent.mp4(항상 무음 트랙) + out_cover.jpg

화면(1080x1920): 흐린 배경(같은 영상) + 가운데 1080x720 영상(y 620~1340) + 핑크 라인 #FF2E6E
  상단 y 200~600 : kicker 알약 + 2줄 제목(한 줄 10자 안팎). [무료] → 초록 #2BE07A 박스, {단어} → 핑크 강조
  영상 위       : 순위 배지(좌상), 가운데 큰 문구(center), Steam 한국어 리뷰 카드(좌하), 출처(우하, 작게)
  영상 아래     : 게임명 / 칩(무료·최대 ○인·한국어) / 펀치라인 1줄 / 하단 PLAY N · @playn_no.1 (y 1600 안쪽)
  CTA 장면      : cta=true → 영상 아래에 큰 2줄 문구 + 알약("📌 저장 …")

spec.json 예시
{
 "kicker": "N명이 모이면 · 무료 TOP3",
 "title": ["중간고사 끝나면", "넷이 할 [무료] {게임}"],
 "scenes": [
  {"dur": 1.5, "clip": {"steam_appid": 1172470, "start": 12}, "center": "TOP 3", "sub": "설치 0원, 오늘 밤 바로 가능"},
  {"dur": 3.2, "clip": {"steam_appid": 843380, "trailer": 0, "start": 30, "crop_top": true},
   "badge": "3위", "name": "슈퍼 애니멀 로얄", "chips": ["무료", "최대 4인 스쿼드", "한국어"],
   "line": "귀여운 동물로 하는 {배그} 🐾", "review": "도파민이 터져요", "credit": "영상: Pixile 공식 Steam 트레일러"},
  {"dur": 2.0, "clip": {"file": "local.mp4", "start": 3}, "center": "대망의 {1위}는…?", "sub": "친구랑 하면 {우정 파괴} 확정"},
  {"dur": 2.0, "image": "https://…/cover.jpg", "cta": true, "line": "시험 끝난 친구 {태그}하고\\n오늘 밤 바로 ㄱㄱ 👇", "pill": "📌 저장해두고 시험 끝나면 꺼내보기"}
 ],
 "music": {"url": "<CC 곡 URL 또는 로컬 mp3>", "start": 0}   ← 또는 {"lib": "suno_last_stand"} / {"lib": "auto", "use_for": "롤드컵", "hit_scene": 3} (관제실 음악 보관함, hit_scene/hit_at = 곡 드롭이 터질 장면 번호/초)
}
- clip: steam_appid(+trailer id, 생략 시 첫 트레일러) 또는 file. start=초. crop_top=true 면 원본 위쪽 900/1080만 사용(트레일러에 영문 자막이 박혀 있을 때)
- image: URL·로컬 경로·data URI. 천천히 확대(Ken Burns). 제품 사진은 "fit": "contain"(+ "pad": "white") → 잘림 없이 전체 표시. 실사 사진(공식 제품 이미지·보도사진)만. AI 생성 이미지 금지.
- 자막 노출 시간 기준: 단어당 0.3초 + 0.5초. 마지막 1.5~2초는 CTA.
- 음악: loudnorm I=-14 TP=-1.5, 끝 0.8초 페이드아웃. 인스타 음악(audio_id)을 쓸 땐 out_silent.mp4 를 video_url_silent 로 등록.
- [2026-10-17 줌 액센트] 지금까지 후처리(ffmpeg)로 손으로 넣던 펀치 줌·미니 줌을 빌더가 영상 박스(1080x720) 안에서만 넣는다. 자막·배지·흐린 배경은 그대로.
  장면 "punch": 0.15 또는 [0.15, 2.4] → 장면 시작 기준 그 초에 0.4초 펀치 줌(1.00→1.10, 0.08초 만에 들어가 0.4초 뒤 0.2초 동안 복귀). q_punch
      spec "punch_zoom": 1.10 (세기), "punch_len": 0.4 (길이) 로 조절
  spec "interrupt": true (또는 간격 초, 기본 1.75) → interrupt_min(기본 2.4초) 이상인 CTA 아닌 장면에서 간격마다 0.05 미니 줌(1.00↔1.05 번갈아, 0.15초 전환). q_interrupt2s
      장면 끝 0.5초·펀치 0.6초 안은 건너뜀. 장면 "interrupt": false 로 그 장면만 끔
  둘 다 없으면 이전 버전과 같은 결과. 결과 JSON "zoom" 에 펀치 위치(전체 기준 초)·미니 줌 개수가 나온다 → playn_reel_qa.notes·quality_items 에 그대로
- [2026-10-24 자막 팝·핵심 단어] 지금까지 빌더 사본을 손으로 고쳐 넣던 두 가지를 빌더 옵션으로 흡수.
  spec "caption_pop": true → 장면이 시작될 때 아래 자막(line·sub·narr·caption)이 0.15초 동안 크기 0.85→1.0 + 투명→불투명으로 툭 튀어나옴. q_caption_pop
      세부: {"targets": ["line","sub","narr","caption","react"], "len": 0.15, "from": 0.85}  (react = 위쪽 밈 자막도 같이)
      장면 "caption_pop": false 로 그 장면만 끔. 결과 JSON "caption_pop" 에 적용 장면 수. 옵션이 없으면 이전 버전과 같은 결과
  자막 어디서든 ^단어^ → 노랑 #FFE45C 강조 (q_kwcolor: 한 줄에 노랑 1단어). ^ 를 안 쓰면 이전과 같음
  버그 수정: PLAYN_TICKET 만 있을 때 클립 기록 조회에서 _hq NameError → _hq 정의를 위로 올림
- [2026-11-07 프리즈] 지금까지 빌더 사본을 고쳐(tpad) 넣던 파국 순간 정지(q_freeze)를 빌더 옵션으로 흡수.
  장면 "freeze": 1.2 → 장면 시작 기준 1.2초 프레임에서 0.35초 정지 후 이어서 재생 (clip 장면만, mic 장면 제외)
  장면 "freeze": {"at": 1.2, "len": 0.35, "text": "^펑^ 끝났다", "punch": true, "flash": true}
      len   : 정지 길이 0.1~1.0초 (기본 0.35). 장면 길이(dur)는 그대로 → 원본은 dur-len초만 씀(음악·자막 타이밍 안 바뀜)
      text  : 정지 동안 영상 박스 가운데 큰 자막 한 줄(react 스타일 외곽선, ^단어^ 노랑·{단어} 핑크)
      punch : true 면 정지 시작에 펀치 줌(장면 "punch"에 at 추가, q_punch 같이 기록)
      flash : true 면 정지 첫 2프레임 흰 섬광(영상 박스 안만)
  조건: at ≥ 0.1, at+len ≤ dur-0.3. 어기면 빌드 중단. 한 편에 1곳 권장(2곳 이상이면 경고만).
  옵션이 없으면 이전 버전과 같은 결과. 결과 JSON "freeze": [{"scene", "at_s"(전체 기준 초), "len"}] → qa quality_items 에 q_freeze
- [2026-11-22 멈춤 0 검사] 빌드 마지막에 최종 mp4를 ffmpeg freezedetect(scale=480, n=0.003, d=0.5)로 자동 검사(work_standard freeze0).
  영상은 그대로, 결과 JSON "freeze_check": {"count", "starts", "durations"} + "video_kbps"(최종 비트레이트). count>0 이면 경고 출력 → 그 구간 재빌드.
  spec "freeze_check": false → 검사 끔 / "freeze_strict": true → 멈춤 1건 이상이면 JSON 출력 뒤 종료 코드 3(자동 파이프라인 중단용)
- [2026-11-29 나레이션 트랙 narration] 사장님 목소리(VoiceStudio voice/mNN.wav) 줄들을 지정 시각에 얹고 음악·원음을 자동으로 낮춘다(work_standard §1 믹스 기준).
  "narration": [{"file": "<로컬 경로 또는 URL>", "at": 0.3}, {"file": "m02.wav", "at": 9.45}, ...]
     또는 {"lines": [...], "duck": 0.12, "pad": 0.25, "ramp": 0.1, "gain": 1.0}
  줄마다: 70Hz HP · 3kHz +3dB · 컴프 3:1 · loudnorm I=-14 TP=-2 → at초에 배치(at+길이가 영상 끝 0.2초를 넘으면 빌드 중단).
  덕킹: 나레이션 앞뒤 pad초(기본 0.25)까지 음악과 mic 원음을 duck배(기본 0.12 = -18dB)로, ramp초(기본 0.1) 램프. 기존 mic 덕킹과 곱해진다.
  나레이션이 있으면 무음 버전(_silent)·음악 버전 모두 나레이션을 포함하고 고정 게인+리미터(피크 -1.5dB)로 최종 -14 LUFS(±0.3)를 맞춘다(loudnorm 다이내믹 모드는 덕킹을 얕게 만들어 안 씀).
  첫 3초 보이스 훅 확인: 첫 줄 at가 3초를 넘으면 경고. 결과 JSON "narration": {"lines": [{"at","dur"}], "duck", "pad", "lufs"} → qa quality_items 에 my_voice
  옵션이 없으면 이전 버전과 같은 결과.
"""
BUILDER_VERSION = 'v3.20261129'
import sys, json, re, os, html as H, subprocess, asyncio, urllib.request, shutil, base64

FPS = 30
specf, out = sys.argv[1], sys.argv[2]
spec = json.load(open(specf, encoding='utf-8'))
# ---- 채널별 버전 (2026-10-09): python3 playn_reel_v3.py spec.json R46_yt.mp4 --variant=yt
# spec["variants"]["yt"|"fb"|"th"] = {"title": [...], "kicker": "...", "music": {...}, "cover_scene": n,
#   "scenes": {"5": {"line": "..."}, "6": {새 장면}}, "drop_scenes": [3]}  → 같은 원본·같은 길이 틀에서 채널별 CTA·문구·음악만 바꿈
VARIANT = next((a.split('=', 1)[1] for a in sys.argv[3:] if a.startswith('--variant=')), None)
if VARIANT:
    _v = (spec.get('variants') or {}).get(VARIANT)
    if _v is None: raise SystemExit(f'spec에 variants.{VARIANT} 가 없어요')
    # order: 장면 구성 자체를 바꿈 (숫자=기본 장면 번호, dict=새 장면) — 유튜브 롱버전 등
    if _v.get('order'):
        _base = spec['scenes']
        spec['scenes'] = [dict(_base[x]) if isinstance(x, int) else x for x in _v['order']]
    for _k, _val in _v.items():
        if _k == 'order': continue
        if _k == 'scenes':
            for _i, _o in sorted(_val.items(), key=lambda x: int(x[0])):
                _i = int(_i)
                if _i >= len(spec['scenes']): spec['scenes'].append(_o)
                else: spec['scenes'][_i] = {**spec['scenes'][_i], **_o}
        elif _k == 'drop_scenes':
            spec['scenes'] = [sc for i, sc in enumerate(spec['scenes']) if i not in set(_val)]
        else:
            spec[_k] = _val
    if 'preview_music' not in _v: spec.pop('preview_music', None)  # 인스타 음악 미리보기는 인스타 버전에만
# pace: CTA 빼고 장면마다 초 더하기(페북 +0.5 천천히, 음수면 빠르게)
if spec.get('pace'):
    for _sc in spec['scenes']:
        if not _sc.get('cta') and not _sc.get('fixed'): _sc['dur'] = round(max(1.2, float(_sc.get('dur', 3.0)) + float(spec['pace'])), 2)
ASPECT = spec.get('aspect', '9:16')   # '3:4' = 1080x1440 (스레드 피드에서 크게 보임)
base = os.path.splitext(out)[0]
W = os.path.abspath(os.path.dirname(out) or '.') + '/_v3work'
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
UA = {'User-Agent': 'Mozilla/5.0', 'Cookie': 'birthtime=0; wants_mature_content=1'}


def run(cmd):
    subprocess.run(cmd, check=True)


def fetch(url, dst):
    if url.startswith('data:'):
        open(dst, 'wb').write(base64.b64decode(url.split(',', 1)[1]))
    elif re.match(r'https?://', url):
        open(dst, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
    else:
        shutil.copy(url, dst)
    return dst


def steam_hls(appid, tid=None):
    h = H.unescape(urllib.request.urlopen(urllib.request.Request(f'https://store.steampowered.com/app/{appid}/?l=koreana', headers=UA), timeout=40).read().decode('utf-8', 'ignore')).replace('\\/', '/')
    us = list(dict.fromkeys(re.findall(r'https://video[^"\s]+?hls_264_master\.m3u8[^"\s,]*', h)))
    if tid:
        us = [u for u in us if f'/{tid}/' in u] or us
    if not us:
        raise SystemExit(f'no trailer for {appid}')
    return us[0]


_trailers = {}


def source_audio(c):
    # audio_file: 같은 타임라인의 다른 오디오(예: demucs로 원본 BGM을 뺀 보이스 트랙). 시작 초는 clip.start 그대로
    if c.get('audio_file'):
        return c['audio_file']
    if c.get('file'):
        return c['file']
    raise SystemExit('mic 장면은 clip.file(원본 소리가 있는 파일)만 지원')


def source(c):
    if c.get('file'):
        return c['file']
    k = (c['steam_appid'], c.get('trailer'))
    if k not in _trailers:
        dst = f'{W}/t{len(_trailers)}.mp4'
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', steam_hls(*k), '-an', '-c', 'copy', dst])
        _trailers[k] = dst
    return _trailers[k]


def mark(t):
    t = H.escape(str(t)).replace('\\n', '<br>').replace('\n', '<br>')
    t = re.sub(r'\[(.+?)\]', r'<span class="gb">\1</span>', t)
    t = re.sub(r'\^(.+?)\^', r'<em class="kw">\1</em>', t)  # 2026-10-24 q_kwcolor 핵심 단어 노랑
    return re.sub(r'\{(.+?)\}', r'<em>\1</em>', t)


CSS = '''
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;background:transparent;overflow:hidden;font-family:'Pretendard',sans-serif;color:#fff;-webkit-font-smoothing:antialiased;word-break:keep-all}
.num{font-family:'Chakra Petch','Pretendard',sans-serif}
em{font-style:normal;color:#FF3D7F}
em.kw{color:#FFE45C}
.sh{text-shadow:0 3px 14px rgba(0,0,0,.75),0 1px 3px rgba(0,0,0,.85)}
/* 가독성용 어두운 그라데이션 판 */
.scrimT{position:absolute;left:0;right:0;top:0;height:640px;background:linear-gradient(180deg,rgba(8,8,14,.92) 0%,rgba(8,8,14,.78) 70%,rgba(8,8,14,0) 100%)}
.scrimB{position:absolute;left:0;right:0;top:1330px;height:590px;background:linear-gradient(180deg,rgba(8,8,14,0) 0%,rgba(8,8,14,.86) 10%,rgba(8,8,14,.94) 100%)}
.top{position:absolute;left:96px;right:96px;top:170px;height:420px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:22px}
.kick{display:inline-flex;align-items:center;gap:10px;font-size:28px;font-weight:700;color:#fff;background:rgba(255,61,127,.16);border:1.5px solid rgba(255,61,127,.7);border-radius:999px;padding:9px 24px;letter-spacing:.5px}
.kick:before{content:"";width:10px;height:10px;border-radius:50%;background:#FF3D7F;box-shadow:0 0 10px #FF3D7F}
.title{font-size:88px;font-weight:900;line-height:1.14;letter-spacing:-2.5px}
.title div{white-space:nowrap}
.gb{display:inline-block;background:#2BE07A;color:#08080E;border-radius:14px;padding:0 16px;margin:0 4px;line-height:1.1;text-shadow:none}
.line{position:absolute;left:0;right:0;height:4px;background:#FF3D7F;box-shadow:0 0 16px rgba(255,61,127,.7)}
/* 순위·후보 배지: 숫자 + 작은 라벨 */
.rank{position:absolute;left:32px;top:652px;display:flex;align-items:baseline;gap:10px;background:rgba(8,8,14,.78);border:1.5px solid rgba(255,255,255,.18);border-left:6px solid #FF3D7F;border-radius:14px;padding:8px 20px 8px 16px;backdrop-filter:blur(6px)}
.rank .n{font-size:54px;font-weight:700;line-height:1;color:#fff}
.rank .l{font-size:26px;font-weight:800;color:#FF8FB4;letter-spacing:1px;line-height:1.1}
.rank.txt .l{font-size:32px;color:#fff}
.rank.big{left:50%;top:1360px;transform:translateX(-50%);border-left:1.5px solid rgba(255,255,255,.18);border-radius:999px;padding:6px 44px;background:#FF3D7F}
.rank.big .n{font-size:150px}
.center{position:absolute;left:70px;right:70px;top:640px;height:680px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:18px}
.center .c{font-size:104px;font-weight:900;letter-spacing:-2.5px;line-height:1.12;padding:10px 34px;border-radius:24px;background:radial-gradient(closest-side,rgba(8,8,14,.6),rgba(8,8,14,0))}
.center .c.num{font-size:136px}
.cap{position:absolute;left:60px;right:60px;top:1190px;display:flex;justify-content:center}
.cap span{font-size:40px;font-weight:800;line-height:1.3;text-align:center;background:rgba(8,8,14,.78);border-radius:12px;padding:8px 20px;color:#FFE45C}
.mic{position:absolute;right:32px;top:652px;font-size:24px;font-weight:800;background:#FF3D7F;border-radius:999px;padding:8px 18px}
.review{position:absolute;left:32px;right:32px;top:1196px;display:flex;justify-content:flex-start}
.review .bx{max-width:760px;background:rgba(8,8,14,.84);border:1.5px solid rgba(255,255,255,.16);border-radius:16px;padding:12px 20px;display:flex;gap:14px;align-items:center}
.review .ic{width:44px;height:44px;border-radius:10px;background:#1B6FD1;display:flex;align-items:center;justify-content:center;font-size:24px;flex:none}
.review .src{font-size:20px;color:#A3A3B2;font-weight:600}
.review .q{font-size:30px;font-weight:800;margin-top:2px;line-height:1.3}
.cred{position:absolute;right:40px;top:1354px;font-size:18px;color:rgba(255,255,255,.55);max-width:700px;text-align:right}
.vs{position:absolute;left:0;right:0;top:700px;height:560px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:radial-gradient(ellipse at center,rgba(8,8,14,.82) 0%,rgba(8,8,14,.55) 55%,rgba(8,8,14,0) 80%)}
.vrow{display:flex;align-items:center;gap:34px}
.vt{display:flex;flex-direction:column;align-items:center;gap:12px}
.vl{width:250px;height:250px;border-radius:28px;background:#F4F4F7;border:3px solid rgba(255,255,255,.9);display:flex;align-items:center;justify-content:center;box-shadow:0 10px 40px rgba(0,0,0,.5)}
.vl img{max-width:200px;max-height:190px;object-fit:contain}
.vn{font-size:40px;font-weight:900;color:#fff;letter-spacing:1px}
.vx{font-size:76px;font-weight:700;color:#FF3D7F;text-shadow:0 0 30px rgba(255,61,127,.6)}
.vtag{font-size:36px;font-weight:800;background:#FFE14D;color:#111;border-radius:14px;padding:8px 22px}
.nlogo{height:58px;max-width:150px;object-fit:contain;vertical-align:middle;margin-right:16px;margin-top:-8px;background:#F4F4F7;border-radius:12px;padding:6px 10px}
.bug{position:absolute;left:40px;top:1352px;font-size:20px;font-weight:700;color:rgba(255,255,255,.8);letter-spacing:2px}
.bug b{color:#FF3D7F}
.low{position:absolute;left:96px;right:96px;top:1404px;height:226px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;text-align:center;gap:14px;overflow:hidden}
.name{font-size:60px;font-weight:900;letter-spacing:-1.5px;line-height:1.12}
.chips{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.chip{font-size:27px;font-weight:700;padding:6px 16px;border-radius:10px;background:rgba(255,255,255,.1);border:1.5px solid rgba(255,255,255,.25);line-height:1.25}
.chip.g{background:#2BE07A;color:#08080E;border-color:#2BE07A}
.say{font-size:44px;font-weight:800;line-height:1.28;letter-spacing:-1px}
.sub{font-size:46px;font-weight:800;line-height:1.3;letter-spacing:-1px}
.cta{font-size:58px;font-weight:900;line-height:1.26;letter-spacing:-1.5px}
.pill{display:inline-block;font-size:28px;font-weight:800;background:#3DF2FF;color:#08080E;border-radius:999px;padding:9px 26px}
.ai{position:absolute;right:28px;top:652px;font-size:20px;color:rgba(255,255,255,.7)}
.react{position:absolute;left:60px;right:60px;top:668px;display:flex;justify-content:center;text-align:center}
.react span{font-size:84px;font-weight:900;letter-spacing:-2px;line-height:1.1;color:#fff;-webkit-text-stroke:12px #08080E;paint-order:stroke fill;transform:rotate(-3deg);display:inline-block}
.react span em{color:#FFE45C}
.cnt{position:absolute;right:32px;top:652px;display:flex;gap:8px;align-items:center;background:rgba(8,8,14,.78);border:1.5px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 18px}
.cnt .k{font-size:36px;font-weight:700;color:#fff;line-height:1}
.cnt .d{width:14px;height:14px;border-radius:50%;background:rgba(255,255,255,.3)}
.cnt .d.on{background:#3DF2FF;box-shadow:0 0 10px #3DF2FF}
.stroke .say,.stroke .sub,.stroke .name,.stroke .cta,.stroke .center .c,.stroke .title{-webkit-text-stroke:9px #08080E;paint-order:stroke fill}
.stroke .gb,.react .gb{-webkit-text-stroke:0}
.pp{scale:var(--ps,1);opacity:var(--pa,1);transform-origin:50% 50%}
body.popbase .pp{visibility:hidden}
body.poponly *{visibility:hidden}
body.poponly .pp,body.poponly .pp *{visibility:visible}
'''

KIDS_CSS = '''
html,body{font-family:'Jua','Pretendard',sans-serif;color:#4A3426}
.sh{text-shadow:none}
.scrimT,.scrimB,.line{display:none}
.kframe{position:absolute;left:44px;right:44px;top:648px;height:664px;border-radius:56px;box-shadow:0 0 0 1600px #FFF4E6;border:8px solid #fff;outline:6px dashed #FFC7D6;outline-offset:10px}
.deco{position:absolute;font-size:64px;line-height:1}
.dot{position:absolute;border-radius:50%}
.kick{color:#fff;background:#FF8FAB;border:none;font-weight:400;font-size:32px;padding:10px 28px}
.kick:before{background:#FFE066;box-shadow:none}
.title{font-weight:400;font-size:96px;letter-spacing:-1px;color:#4A3426}
.gb{background:#FFE066;color:#4A3426;border-radius:22px}
em{color:#FF6B8B}
.rank{background:#7ED3C3;border:none;border-radius:999px;left:72px;top:610px;padding:8px 26px;box-shadow:0 6px 0 #5BB5A4}
.rank .n{color:#fff;font-weight:400;font-size:76px}
.rank .l,.rank.txt .l{color:#fff;font-weight:400;font-size:44px}
.center .c{font-weight:400;color:#fff;background:rgba(255,143,171,.88);border-radius:40px;padding:14px 40px;font-size:92px;box-shadow:0 8px 0 #E8708F}
.cred{color:#B39A88;top:1330px;right:60px}
.bug{color:#FF8FAB;top:1330px;left:60px;letter-spacing:1px}
.bug b{color:#7ED3C3}
.low{top:1392px}
.name{font-weight:400;font-size:64px;color:#4A3426}
.chip{background:#fff;border:3px solid #FFD3DD;color:#4A3426;border-radius:999px;font-weight:400;font-size:30px}
.chip.g{background:#7ED3C3;border-color:#7ED3C3;color:#fff}
.say,.sub{font-weight:400;font-size:48px;color:#6B5444}
.cta{font-weight:400;color:#4A3426}
.pill{background:#FFE066;color:#4A3426;font-weight:400}
'''
HEAD = ('<!doctype html><html><head><meta charset="utf-8">'
        '<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">'
        '<link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&display=swap" rel="stylesheet">'
        f'<style>{CSS}</style></head><body>')


def img_uri(path):
    if not path: return ''
    if path.startswith('data:'): return path
    ext = 'png' if path.lower().endswith('.png') else 'jpeg'
    loc = path if not re.match(r'https?://', path) else fetch(path, f'{W}/logo_{abs(hash(path)) % 10**8}')
    return f'data:image/{ext};base64,' + base64.b64encode(open(loc, 'rb').read()).decode()

# ---- 자막 팝 (2026-10-24 v3.20261024): q_caption_pop ----
POP_LOG = {'scenes': 0}


def _pop_cfg(sc):
    cp = spec.get('caption_pop')
    if not cp or sc.get('caption_pop') is False: return None
    cfg = {'targets': ['line', 'sub', 'narr', 'caption'], 'len': 0.15, 'from': 0.85}
    if isinstance(cp, dict): cfg.update(cp)
    keys = [k for k in cfg['targets'] if sc.get(k) and not (k in ('line', 'sub') and sc.get('cta'))]
    return {**cfg, 'keys': keys} if keys else None


def overlay_html(sc, mode=None):
    pc = _pop_cfg(sc) if mode else None
    pk = set(pc['keys']) if pc else set()
    PP = lambda k: ' pp' if k in pk else ''
    kids = spec.get('theme') == 'kids'
    t = spec.get('title', [])
    t = t if isinstance(t, list) else [t]
    head = HEAD.replace('</style>', KIDS_CSS + '</style>').replace('<link href="https://fonts.googleapis.com/css2?family=Chakra', '<link href="https://fonts.googleapis.com/css2?family=Jua&display=swap" rel="stylesheet"><link href="https://fonts.googleapis.com/css2?family=Chakra') if kids else HEAD
    if spec.get('stroke', True):  # 10/9 학습: 외곽선 자막 기본값
        head = head.replace('<body>', '<body class="stroke">')
    if mode:  # popbase = 팝 자막만 숨긴 판, poponly = 팝 자막만
        head = head.replace('<body class="stroke">', f'<body class="stroke {mode}">').replace('<body>', f'<body class="{mode}">')
    h = [head, '<div class="scrimT"></div><div class="scrimB"></div>']
    if kids:
        h.append('<div class="kframe"></div>')
        for x, y, e in [(40, 120, '🎈'), (960, 150, '⭐'), (70, 1820, '🧸'), (950, 1800, '🎂'), (980, 560, '✨'), (30, 560, '🌈')]:
            h.append(f'<div class="deco" style="left:{x}px;top:{y}px">{e}</div>')
        for x, y, r, c in [(200, 60, 18, '#FFC7D6'), (860, 80, 14, '#7ED3C3'), (120, 1700, 16, '#FFE066'), (900, 1690, 20, '#FFC7D6'), (520, 1860, 12, '#7ED3C3')]:
            h.append(f'<div class="dot" style="left:{x}px;top:{y}px;width:{r*2}px;height:{r*2}px;background:{c}"></div>')
    h.append('<div class="top sh">')
    if spec.get('kicker'):
        h.append(f'<div class="kick">{H.escape(spec["kicker"])}</div>')
    h.append('<div class="title" id="ttl">' + ''.join(f'<div>{mark(x)}</div>' for x in t) + '</div></div>')
    h.append('<div class="line" style="top:616px"></div><div class="line" style="top:1340px"></div>')
    if sc.get('badge'):
        b = str(sc['badge']).strip()
        m = re.fullmatch(r'(\D*?)\s*(\d+)\s*(\D*)', b)
        if m:
            pre, suf = m.group(1).strip(), m.group(3).strip()
            h.append(('<div class="rank big">' if re.fullmatch(r'\d', b) else '<div class="rank">') + (f'<span class="l">{H.escape(pre)}</span>' if pre else '') + f'<span class="n num">{m.group(2)}</span>' + (f'<span class="l">{H.escape(suf)}</span>' if suf else '') + '</div>')
        else:
            h.append(f'<div class="rank txt"><span class="l">{H.escape(b)}</span></div>')
    # 진행 카운터 (상위 쇼츠 학습 10/9: 몇 개 남았는지 보여주면 끝까지 봄)
    if spec.get('counter', True) and sc.get('name') and sum(1 for x in spec['scenes'] if x.get('name')) >= 2:
        named = [x for x in spec['scenes'] if x.get('name')]
        k = next((j for j, x in enumerate(named) if x is sc), 0)
        h.append('<div class="cnt"><span class="k num">' + f'{k + 1}/{len(named)}</span>' + ''.join(f'<span class="d{" on" if j <= k else ""}"></span>' for j in range(len(named))) + '</div>')
    # 리액션 자막 (밈형 굵은 외곽선 글자)
    if sc.get('react'):
        h.append(f'<div class="react"><span class="{PP('react').strip()}">{mark(sc["react"])}</span></div>')
    if sc.get('mic'):
        h.append(f'<div class="mic">🎙 {H.escape(sc["mic"] if isinstance(sc["mic"], str) else "실제 팀 보이스")}</div>')
    if sc.get('center'):
        c = sc['center']
        cls = 'c num' if re.fullmatch(r'[A-Za-z0-9 #.-]+', c) else 'c'
        h.append(f'<div class="center sh"><div class="{cls}">{mark(c)}</div></div>')
    if sc.get('vs'):
        v = sc['vs']
        h.append('<div class="vs"><div class="vrow">'
                 f'<div class="vt"><div class="vl"><img src="{img_uri(v.get("a"))}"></div><div class="vn">{H.escape(v.get("an", ""))}</div></div>'
                 '<div class="vx num">VS</div>'
                 f'<div class="vt"><div class="vl"><img src="{img_uri(v.get("b"))}"></div><div class="vn">{H.escape(v.get("bn", ""))}</div></div></div>'
                 + (f'<div class="vtag">{mark(v["tag"])}</div>' if v.get('tag') else '') + '</div>')
    # 서사형(2026-10-15 ggmag 레퍼런스): card=검은 화면 텍스트 카드, narr=흰 내레이션 자막(노란 caption=실제 보이스)
    if sc.get('card'):
        h.append('<div style="position:absolute;left:0;right:0;top:618px;height:720px;background:#05050A;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 90px">'
                 f'<div style="font-size:54px;font-weight:700;line-height:1.5;color:#fff">{mark(sc["card"])}</div></div>')
    if sc.get('narr'):
        h.append(f'<div class="cap"><span class="{PP('narr').strip()}" style="color:#fff">{mark(sc["narr"])}</span></div>')
    if sc.get('caption'):
        h.append(f'<div class="cap"><span class="{PP('caption').strip()}">{mark(sc["caption"])}</span></div>')
    if sc.get('review'):
        src = H.escape(sc.get('review_src', 'Steam 한국어 리뷰 · 추천'))
        h.append(f'<div class="review"><div class="bx"><div class="ic">👍</div><div><div class="src">{src}</div><div class="q">“{H.escape(sc["review"])}”</div></div></div></div>')
    if sc.get('credit'):
        h.append(f'<div class="cred sh">{H.escape(sc["credit"])}</div>')
    h.append(f'<div class="bug sh">{H.escape(spec["bug"])}</div>' if spec.get('bug') else f'<div class="bug num sh">PLAY <b>N</b></div>')
    if sc.get('ai'):
        h.append('<div class="ai sh">이미지: AI 생성</div>')
    h.append('<div class="low sh" id="low">')
    if sc.get('cta'):
        h.append(f'<div class="cta">{mark(sc.get("line", ""))}</div>')
        if sc.get('pill'):
            h.append(f'<div class="pill">{H.escape(sc["pill"])}</div>')
    else:
        if sc.get('name'):
            lg = f'<img class="nlogo" src="{img_uri(sc["logo"])}">' if sc.get('logo') else ''
            h.append(f'<div class="name">{lg}{H.escape(sc["name"])}</div>')
        if sc.get('chips'):
            h.append('<div class="chips">' + ''.join(f'<span class="chip{" g" if re.search("무료|0원|할인|%", x) else ""}">{H.escape(x)}</span>' for x in sc['chips']) + '</div>')
        if sc.get('line'):
            h.append(f'<div class="say{PP('line')}">{mark(sc["line"])}</div>')
        if sc.get('sub'):
            h.append(f'<div class="sub{PP('sub')}">{mark(sc["sub"])}</div>')
        # 고정 모집 바 (spec["bar"]): 영상 아래 빈 공간에 매 장면 같은 문구
        if spec.get('bar') and not (sc.get('name') or sc.get('line') or sc.get('sub') or sc.get('chips')):
            h.append(f'<div style="margin-top:24px;font-size:30px;font-weight:700;letter-spacing:4px;color:#FF6E9A">{H.escape(spec["bar"].get("k", ""))}</div>'
                     f'<div style="font-size:58px;font-weight:900;letter-spacing:-1px;color:#fff">{mark(spec["bar"].get("t", ""))}</div>')
    h.append('</div>')
    # 넘치면 글자 크기 자동 축소 (겹침 방지)
    h.append("""<script>
function fitW(el,max){let f=parseFloat(getComputedStyle(el).fontSize);while(el.scrollWidth>max&&f>40){f-=2;el.style.fontSize=f+'px'}}
const TS=__TS__;if(TS!==1){document.querySelectorAll('.say,.sub,.name,.cta,.chip,.pill,.review .q,.center .c,.react span').forEach(e=>{e.style.fontSize=(parseFloat(getComputedStyle(e).fontSize)*TS)+'px'})}
const T=document.getElementById('ttl');[...T.children].forEach(d=>fitW(d,888));
const L=document.getElementById('low');let k=1;while(L.scrollHeight>L.clientHeight+1&&k>0.6){k-=0.04;[...L.querySelectorAll('.name,.say,.sub,.cta,.chip,.pill')].forEach(e=>{e.style.fontSize=(parseFloat(getComputedStyle(e).fontSize)*0.96)+'px'})}
document.querySelectorAll('.center .c').forEach(c=>fitW(c,940));
</script></body></html>""")
    return ''.join(h).replace('__TS__', str(float(spec.get('text_scale', 1))))


# ---- 프리즈 (2026-11-07 v3.20261107): 파국 순간 정지 q_freeze ----
FREEZE_LOG = []


def _freeze_cfg(sc):
    f = sc.get('freeze')
    if f is None or f is False: return None
    cfg = {'at': None, 'len': 0.35, 'text': '', 'punch': False, 'flash': False}
    if isinstance(f, dict): cfg.update(f)
    else: cfg['at'] = f
    if not sc.get('clip') or sc.get('mic'):
        print('⚠️ freeze 는 clip 장면(mic 아님)에서만 — 이 장면은 건너뜀', file=sys.stderr); return None
    d = float(sc.get('dur', 3.0)); a = float(cfg['at']); ln = float(cfg['len'])
    if not (0.1 <= ln <= 1.0): raise SystemExit(f'❌ freeze.len {ln}: 0.1~1.0초')
    if a < 0.1 or a + ln > d - 0.3 + 1e-6: raise SystemExit(f'❌ freeze.at {a}+len {ln}: 0.1초 이후, 장면 끝 0.3초 전(dur {d})에 끝나야 함')
    cfg['at'], cfg['len'] = a, ln
    return cfg


def freeze_html(text):
    return (HEAD.replace('<body>', '<body class="stroke">') +
            '<div style="position:absolute;left:60px;right:60px;top:860px;height:300px;display:flex;align-items:center;justify-content:center;text-align:center">'
            f'<span id="fz" style="font-size:104px;font-weight:900;letter-spacing:-2.5px;line-height:1.1;color:#fff;-webkit-text-stroke:14px #08080E;paint-order:stroke fill;display:inline-block;white-space:nowrap">{mark(text)}</span></div>'
            "<script>const e=document.getElementById('fz');let f=104;while(e.scrollWidth>940&&f>48){f-=4;e.style.fontSize=f+'px'}</script></body></html>")


async def render_overlays(scenes):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1080, 'height': 1920})
        for i, sc in enumerate(scenes):
            open(f'{W}/o{i}.html', 'w', encoding='utf-8').write(overlay_html(sc))
            await pg.goto('file://' + f'{W}/o{i}.html', wait_until='networkidle')
            await pg.evaluate('document.fonts.ready')
            await pg.wait_for_timeout(150)
            await pg.screenshot(path=f'{W}/o{i}.png', omit_background=True)
            fz = _freeze_cfg(sc)
            if fz and fz.get('text'):
                open(f'{W}/fz{i}.html', 'w', encoding='utf-8').write(freeze_html(fz['text']))
                await pg.goto('file://' + f'{W}/fz{i}.html', wait_until='networkidle')
                await pg.evaluate('document.fonts.ready')
                await pg.wait_for_timeout(150)
                await pg.screenshot(path=f'{W}/fz{i}.png', omit_background=True)
            pc = _pop_cfg(sc)
            if not pc: continue
            # 팝 자막을 뺀 판(o{i}.png 덮어쓰기) + 팝 자막만 n프레임(p{i}_01..n.png, 크기·투명도 애니메이션)
            for mode, f in (('popbase', f'{W}/o{i}.png'), ('poponly', None)):
                open(f'{W}/o{i}_{mode}.html', 'w', encoding='utf-8').write(overlay_html(sc, mode))
                await pg.goto('file://' + f'{W}/o{i}_{mode}.html', wait_until='networkidle')
                await pg.evaluate('document.fonts.ready')
                await pg.wait_for_timeout(150)
                if f:
                    await pg.screenshot(path=f, omit_background=True); continue
                n = max(1, int(float(pc['len']) * FPS + 0.5)); s0 = float(pc['from'])
                for k in range(1, n + 1):
                    x = k / n; s_ = s0 + (1 - s0) * (1 - (1 - x) ** 3)  # ease-out
                    await pg.evaluate(f"document.querySelectorAll('.pp').forEach(e=>{{e.style.setProperty('--ps','{s_:.4f}');e.style.setProperty('--pa','{x:.4f}')}})")
                    await pg.screenshot(path=f'{W}/p{i}_{k:02d}.png', omit_background=True)
            POP_LOG['scenes'] += 1
        await b.close()


# ---- 줌 액센트 (2026-10-17 v3.20261017): 펀치 줌·미니 줌을 영상 박스 안에서만 ----
ZOOM_LOG = {'punch_s': [], 'interrupt_n': 0}


def _punch_list(sc):
    p = sc.get('punch')
    out = [] if p is None or p is False else [float(x) for x in (p if isinstance(p, (list, tuple)) else [p])]
    fz = sc.get('freeze')
    if isinstance(fz, dict) and fz.get('punch') and sc.get('clip') and not sc.get('mic') and fz.get('at') is not None:
        a = float(fz['at'])
        if all(abs(a - x) > 0.05 for x in out): out.append(a)  # 프리즈 시작에 펀치(이미 있으면 그대로)
    return sorted(out)


def zoom_filter(i, sc, d):
    """[fg] 체인 뒤에 붙일 zoompan. 줌이 없으면 '' (이전 결과와 동일)"""
    pz = float(spec.get('punch_zoom', 1.10)) - 1; pl = float(spec.get('punch_len', 0.4))
    terms = []
    t0 = sum(float(x.get('dur', 3.0)) for x in scenes[:i])
    punches = [t for t in _punch_list(sc) if 0 <= t < d - 0.05]
    for t in punches:
        a, b, e = t + 0.08, t + pl, min(t + pl + 0.2, d)
        # 0.08초에 pz까지 올라가고 pl까지 유지, 0.2초 동안 복귀 (선형 → 툭 치는 느낌)
        terms.append(f"if(gte(it,{t:.3f})*lt(it,{a:.3f}),{pz:.4f}*(it-{t:.3f})/0.08,0)")
        terms.append(f"if(gte(it,{a:.3f})*lt(it,{b:.3f}),{pz:.4f},0)")
        if e > b: terms.append(f"if(gte(it,{b:.3f})*lt(it,{e:.3f}),{pz:.4f}*(1-(it-{b:.3f})/{e - b:.3f}),0)")
        ZOOM_LOG['punch_s'].append(round(t0 + t, 2))
    iv = spec.get('interrupt')
    n_int = 0
    if iv and sc.get('interrupt', True) and not sc.get('cta') and d >= float(spec.get('interrupt_min', 2.4)):
        step = 1.75 if iv is True else float(iv)
        t, lvl = step, 0
        while t < d - 0.5:
            if all(abs(t - p) > 0.6 and not (p <= t <= p + pl + 0.2) for p in punches):
                lvl ^= 1; n_int += 1
                # 0.15초에 걸쳐 1.00↔1.05 계단 전환 (같은 장면 안 컷 바뀐 느낌)
                sgn = 1 if lvl else -1
                terms.append(f"if(gte(it,{t:.3f})*lt(it,{t + 0.15:.3f}),{sgn * 0.05:.3f}*(it-{t:.3f})/0.15,if(gte(it,{t + 0.15:.3f}),{sgn * 0.05:.3f},0))")
            t += step
        ZOOM_LOG['interrupt_n'] += n_int
    if not terms: return ''
    z = '1+' + '+'.join(terms)
    # 2배 확대 후 zoompan → 좌표 반올림 떨림 줄임. d=1: 입력 프레임 1장당 1장
    return (f",scale=2160:1440,zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x720:fps={FPS}")


def scene_video(i, sc):
    d = float(sc.get('dur', 3.0))
    outp = f'{W}/s{i}.mp4'
    fg_crop = 'crop=iw:ih*0.8333:0:0,' if (sc.get('clip') or {}).get('crop_top') else ''
    if sc.get('clip'):
        c = sc['clip']
        src = source(c)
        inp = ['-ss', str(c.get('start', 0)), '-t', f'{d + 0.2}', '-i', src]
        fz = _freeze_cfg(sc)
        # 프리즈: at초 프레임을 len초만큼 복제해 끼움(loop) → 뒤는 이어서 재생, 장면 길이 d 유지
        fz_f = f'loop=loop={int(round(fz["len"] * FPS))}:size=1:start={int(round(fz["at"] * FPS))},setpts=N/({FPS}*TB),' if fz else ''
        pre = f'[0:v]fps={FPS},{fg_crop}setpts=PTS-STARTPTS,{fz_f}split[a][b]'
    else:
        img = fetch(sc['image'], f'{W}/img{i}')
        n = int(d * FPS) + 6
        inp = ['-loop', '1', '-t', f'{d + 0.2}', '-i', img]
        if sc.get('fit') == 'contain':
            # 제품 사진: 잘리지 않게 전체를 박스 안에 넣고 남는 곳은 배경색(pad, 기본 흰색)으로
            padc = sc.get('pad', 'white')
            pre = (f'[0:v]scale=2052:1368:force_original_aspect_ratio=decrease,pad=2160:1440:(ow-iw)/2:(oh-ih)/2:color={padc},'
                   f'zoompan=z=\'min(1+0.0006*on,1.08)\':x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':d={n}:s=1080x720:fps={FPS},setsar=1,split[a][b]')
        else:
            pre = (f'[0:v]scale=2160:-2,zoompan=z=\'min(1+0.0009*on,1.25)\':x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':d={n}:s=1080x1350:fps={FPS},'
                   f'setsar=1,split[a][b]')
    fz = _freeze_cfg(sc) if sc.get('clip') else None
    fz_a = round(int(round(fz['at'] * FPS)) / FPS, 4) if fz else 0
    fz_flash = (f",drawbox=x=0:y=0:w=iw:h=ih:color=white@0.55:t=fill:enable='between(t,{fz_a:.4f},{fz_a + 2 / FPS - 0.001:.4f})'" if fz and fz.get('flash') else '')
    fc = (pre + ';'
          '[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:2,eq=brightness=-0.32:saturation=0.8[bg];'
          f'[b]scale=1080:720:force_original_aspect_ratio=increase,crop=1080:720{zoom_filter(i, sc, d)}{fz_flash}[fg];'
          '[bg][fg]overlay=0:620[v];[v][1:v]overlay=0:0,format=yuv420p[o]')
    pin = []
    if os.path.exists(f'{W}/p{i}_01.png'):  # 자막 팝: 장면 시작부터 팝 프레임 → 마지막 프레임 유지
        pin = ['-framerate', str(FPS), '-start_number', '1', '-i', f'{W}/p{i}_%02d.png']
        fc = fc.replace('[v][1:v]overlay=0:0,format=yuv420p[o]',
                        f'[2:v]format=rgba,tpad=stop_mode=clone:stop_duration={d + 1:.2f}[pp];[v][1:v]overlay=0:0[v2];[v2][pp]overlay=0:0:eof_action=repeat,format=yuv420p[o]')
    if fz:
        if os.path.exists(f'{W}/fz{i}.png'):  # 프리즈 동안만 큰 자막
            k = 1 + 1 + (1 if pin else 0)
            pin += ['-i', f'{W}/fz{i}.png']
            assert fc.endswith(',format=yuv420p[o]')
            fc = fc[:-len(',format=yuv420p[o]')] + f"[vz];[vz][{k}:v]overlay=0:0:enable='between(t,{fz_a:.4f},{fz_a + fz['len']:.4f})',format=yuv420p[o]"
        t0 = sum(float(x.get('dur', 3.0)) for x in scenes[:i])
        FREEZE_LOG.append({'scene': i, 'at_s': round(t0 + fz_a, 2), 'len': fz['len']})
    run(['ffmpeg', '-y', '-loglevel', 'error', *inp, '-i', f'{W}/o{i}.png', *pin, '-filter_complex', fc, '-map', '[o]',
         '-t', f'{d}', '-r', str(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-an', outp])
    # 장면 오디오: mic(선수 보이스) 장면은 원본 소리, 나머지는 무음
    ap = f'{W}/a{i}.wav'
    if sc.get('mic') and sc.get('clip'):
        c = sc['clip']
        if spec.get('continuous_audio'):
            # 2026-10-16 연속 오디오(롱테이크형): 장면마다 음량 정규화·페이드를 하지 않아 해설이 끊기지 않게. 앞뒤가 이어진 장면이면 페이드 없음
            def _contig(a, b):
                return a and b and a.get('mic') and b.get('mic') and a.get('clip') and b.get('clip') and a['clip'].get('file') == b['clip'].get('file') and abs(a['clip'].get('start', 0) + a['dur'] - b['clip'].get('start', 0)) < 0.06
            prv = scenes[i - 1] if i > 0 else None; nxt = scenes[i + 1] if i + 1 < len(scenes) else None
            fi = '' if _contig(prv, sc) else 'afade=t=in:d=0.12,'
            fo = '' if _contig(sc, nxt) else f',afade=t=out:st={max(0, d - 0.25):.2f}:d=0.25'
            run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(c.get('start', 0)), '-t', f'{d}', '-i', source_audio(c), '-vn', '-ac', '2', '-ar', '44100',
                 '-af', f'{fi}apad=whole_dur={d}{fo}', '-t', f'{d}', ap])
        else:
            run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(c.get('start', 0)), '-t', f'{d}', '-i', source_audio(c), '-vn', '-ac', '2', '-ar', '44100',
             '-af', f'apad=whole_dur={d},loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.08,afade=t=out:st={max(0, d - 0.15):.2f}:d=0.15', '-t', f'{d}', ap])
    else:
        run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', f'{d}', ap])
    return outp, d


# ---- 클립 신선도 검사 (사장님 지시 2026-10-06: 릴스마다 주제에 맞는 새 클립) ----
# 규칙: ① 이전 릴스와 같은 원본·겹치는 구간 금지 ② 한 원본은 최대 2개 릴스까지
#       ③ 릴스 장면의 60% 이상은 처음 쓰는 원본 ④ 예외는 spec "allow_reuse": [장면번호]
# ⑤ 기록은 서버 공용(playn_clip_registry, playn-publish ?mode=clips) — 모든 시리즈(릴스·키즈·이벤트·e스포츠) 한 곳에서 검사
#    환경변수 PLAYN_KEY(= playand_config.intake_key) 필수. 없으면 빌드 중단(CLIP_CHECK_OFF=1 일 때만 생략)
import hashlib as _hl
# (2026-10-24) _hq 를 클립 기록 조회보다 먼저 정의 — 티켓 경로 NameError 수정
HQ_API = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-hq'
def _hq(body):
    k = os.environ.get('PLAYN_KEY'); t = os.environ.get('PLAYN_TICKET')
    if not k and not t: raise SystemExit('❌ PLAYN_KEY·PLAYN_TICKET 없음: 음악 보관함을 못 읽음')
    auth = {'intake': k} if k else {'ticket': t}
    req = urllib.request.Request(HQ_API, data=json.dumps({**body, **auth}).encode(), headers={'content-type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=30))
CLIPS_API = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-publish?mode=clips'
def _reg_load():
    k = os.environ.get('PLAYN_KEY'); t = os.environ.get('PLAYN_TICKET')
    if not k and t:  # 2026-10-18 예약 작업용 3시간 티켓 (SQL: select hq_issue_ticket('<용도>'))
        return _hq({'action': 'clips_get'})['rows']
    if not k:
        if os.environ.get('CLIP_CHECK_OFF'): return []
        print('❌ PLAYN_KEY·PLAYN_TICKET 없음: 공용 클립 기록을 못 읽어서 중단', file=sys.stderr); sys.exit(3)
    r = urllib.request.urlopen(urllib.request.Request(CLIPS_API, headers={'x-playand-key': k}), timeout=30)
    return json.load(r)['rows']
def _reg_save(rid, rows):
    k = os.environ.get('PLAYN_KEY'); t = os.environ.get('PLAYN_TICKET')
    if not k and t:
        print('클립 기록 저장:', _hq({'action': 'clips_set', 'reel': rid, 'rows': rows})); return
    if not k: return
    req = urllib.request.Request(CLIPS_API, data=json.dumps({'reel': rid, 'rows': rows}).encode(), headers={'x-playand-key': k, 'content-type': 'application/json'})
    print('클립 기록 저장:', urllib.request.urlopen(req, timeout=30).read().decode())
def _reel_id(spec):
    r = spec.get('reel_id') or os.path.splitext(os.path.basename(specf))[0]
    m = re.match(r'^([a-zA-Z]+\d+)', r)
    return (m.group(1) if m else r).upper()
def _clip_key(sc):
    c = sc.get('clip') or {}
    if c.get('file') and os.path.exists(c['file']):
        with open(c['file'], 'rb') as fh: return 'f:' + _hl.md5(fh.read(1 << 20)).hexdigest()[:12], os.path.basename(c['file'])
    if c.get('steam_appid'): return f"steam:{c['steam_appid']}:{c.get('trailer')}", f"steam {c['steam_appid']}"
    if sc.get('image'):
        im = sc['image']
        if os.path.exists(im):
            with open(im, 'rb') as fh: return 'i:' + _hl.md5(fh.read(1 << 20)).hexdigest()[:12], os.path.basename(im)
        return 'u:' + im, im.split('/')[-1]
    return None, None
def clip_check(spec, scenes):
    rid = _reel_id(spec)
    reg = _reg_load()
    others = [r for r in reg if r['reel'] != rid]
    allow = set(spec.get('allow_reuse', []))
    errs, fresh, rows = [], 0, []
    for i, sc in enumerate(scenes):
        k, name = _clip_key(sc)
        if not k: continue
        c = sc.get('clip') or {}
        a = float(c.get('start', 0)); b = a + float(sc.get('dur', 3))
        prev = [r for r in others if r['key'] == k]
        reels = sorted({r['reel'] for r in prev})
        if not prev: fresh += 1
        if i not in allow:
            ov = [r for r in prev if not (b <= r['start'] or a >= r['end'])]
            if ov: errs.append(f"장면 {i} {name} {a:.0f}-{b:.0f}초: {', '.join(sorted({r['reel'] for r in ov}))}에서 이미 쓴 구간")
            elif len(reels) >= 2: errs.append(f"장면 {i} {name}: 이미 {len(reels)}개 릴스({', '.join(reels)})에서 쓴 원본")
        rows.append({'reel': rid, 'key': k, 'name': name, 'start': a, 'end': b})
    n = len(rows)
    if n and fresh / n < 0.6: errs.append(f"새 원본 비율 {fresh}/{n} (60% 미만): 주제에 맞는 새 클립을 더 받아오세요")
    if errs and not os.environ.get('CLIP_CHECK_OFF'):
        print('❌ 클립 재사용 검사 실패\n- ' + '\n- '.join(errs), file=sys.stderr); sys.exit(3)
    return reg, rows, rid
def clip_commit(reg, rows, rid):
    if VARIANT:  # 채널 버전은 기본 버전 기록에 새 구간만 더함
        base = [{'reel': r['reel'], 'key': r['key'], 'name': r.get('name'), 'start': r['start'], 'end': r['end']} for r in reg if r['reel'] == rid]
        have = {(r['key'], r['start'], r['end']) for r in base}
        rows = base + [r for r in rows if (r['key'], r['start'], r['end']) not in have]
    _reg_save(rid, rows)


scenes = spec['scenes']
_reg, _rows, _rid = clip_check(spec, scenes)
asyncio.run(render_overlays(scenes))
parts = [scene_video(i, sc) for i, sc in enumerate(scenes)]
total = sum(d for _, d in parts)
lst = f'{W}/list.txt'
open(lst, 'w').write(''.join(f"file '{p}'\n" for p, _ in parts))
vid = f'{W}/video.mp4'
_vf = ['-vf', f"crop=1080:1440:0:{int(spec.get('crop_y', 170))}"] if ASPECT == '3:4' else []
run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, *_vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), vid])
# 보이스 트랙 (mic 장면만 소리, 나머지 무음)
alst = f'{W}/alist.txt'
open(alst, 'w').write(''.join(f"file '{W}/a{i}.wav'\n" for i in range(len(parts))))
voice = f'{W}/voice.wav'
run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', alst, '-c', 'copy', voice])
if spec.get('continuous_audio'):  # 연속 오디오는 전체를 한 번에 정규화(장면마다 음량이 튀지 않게)
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', voice, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=9', '-ar', '44100', '-ac', '2', voice + '.n.wav']); os.replace(voice + '.n.wav', voice)
has_mic = any(sc.get('mic') for sc in scenes)
# [2026-11-29 나레이션 트랙] work_standard §1: 사장님 목소리 줄을 배치하고 덕킹 구간을 만든다
NARR = spec.get('narration')
NARR_LOG, NARR_IV, narr_wav, NARR_DUCK = None, [], None, None
def _adur(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip()
    return float(r)
if NARR:
    _ncfg = NARR if isinstance(NARR, dict) else {'lines': NARR}
    _lines = _ncfg.get('lines') or []
    _nd = float(_ncfg.get('duck', 0.12)); _np = float(_ncfg.get('pad', 0.25)); _nr = float(_ncfg.get('ramp', 0.1)); _ng = float(_ncfg.get('gain', 1.0))
    _ins, _fc, _logl = [], [], []
    for i, ln in enumerate(_lines):
        src = ln['file']
        if not os.path.exists(src): src = fetch(src, f'{W}/narr_{i}_' + os.path.basename(src.split('?')[0]))
        at = float(ln.get('at', 0))
        nf = f'{W}/narr_{i}.wav'
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', 'aformat=channel_layouts=stereo,aresample=44100,highpass=f=70,equalizer=f=3000:t=o:w=1:g=3,'
             'acompressor=threshold=0.125:ratio=3:attack=5:release=120:makeup=1,loudnorm=I=-14:TP=-2:LRA=7', '-ar', '44100', '-ac', '2', nf])
        d = _adur(nf)
        if at < 0 or at + d > total - 0.2: raise SystemExit(f"❌ 나레이션 {i}번 줄 {at:.2f}+{d:.2f}초가 영상 길이 {total:.2f}초(끝 0.2초 여유)를 넘음: 문장을 줄이거나 at를 당기세요")
        _ins += ['-i', nf]
        ms = int(round(at * 1000))
        _fc.append(f"[{i}:a]adelay={ms}|{ms},volume={_ng:.2f}[n{i}]")
        NARR_IV.append((at, at + d)); _logl.append({'at': round(at, 2), 'dur': round(d, 2)})
    if _logl:
        for a_, b_ in zip(NARR_IV, NARR_IV[1:]):
            if b_[0] < a_[1]: raise SystemExit(f"❌ 나레이션 줄이 겹침: {a_[0]:.2f}~{a_[1]:.2f}초 / {b_[0]:.2f}초 시작")
        if _logl[0]['at'] > 3.0: print(f"⚠️ 첫 나레이션이 {_logl[0]['at']}초: 첫 3초 보이스 훅 기준 밖", file=sys.stderr)
        narr_wav = f'{W}/narration.wav'
        mix = ''.join(f'[n{i}]' for i in range(len(_logl)))
        _fc.append(f"{mix}amix=inputs={len(_logl)}:duration=longest:normalize=0,apad,atrim=0:{total:.3f}[out]")
        run(['ffmpeg', '-y', '-loglevel', 'error', *_ins, '-filter_complex', ';'.join(_fc), '-map', '[out]', '-ar', '44100', '-ac', '2', narr_wav])
        g = [f"clip((t-{a - _np - _nr:.3f})/{_nr},0,1)*clip(({b + _np + _nr:.3f}-t)/{_nr},0,1)" for a, b in NARR_IV]
        e = g[0]
        for x in g[1:]: e = f"max({e},{x})"
        NARR_DUCK = f"volume='1-{1 - _nd:.3f}*({e})':eval=frame"
        NARR_LOG = {'lines': _logl, 'duck': _nd, 'pad': _np}
def _lufs(path):
    p2 = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-map', '0:a', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m_ = re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', p2)
    return float(m_[-1]) if m_ and m_[-1] != '-inf' else None
def _final_norm(path, target=-14.0):
    """나레이션 편: 최종 -14 LUFS·피크 -1.5dBFS. loudnorm 다이내믹 모드는 덕킹 깊이를 줄여서(시험 -18→-12dB) 쓰지 않고
    고정 게인 + 리미터를 최대 3회 반복해 ±0.3 LU 안으로 맞춘다. 영상은 복사"""
    cur = _lufs(path)
    if cur is None or cur < -60:
        print(f'⚠️ {os.path.basename(path)}: 소리가 없어 -14 LUFS 정규화 생략', file=sys.stderr); return None
    gain = 0.0
    for _ in range(3):
        if abs(cur - target) <= 0.3 and gain: break
        gain += target - cur
        tmp = path + '.n.mp4'
        src = path + '.src.mp4'
        if not os.path.exists(src): shutil.copy(path, src)
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-af', f'volume={gain:.2f}dB,alimiter=limit=0.84:attack=2:release=50:level=false', '-ar', '48000',
             '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp])
        os.replace(tmp, path); cur = _lufs(path)
        if cur is None: break
    if os.path.exists(path + '.src.mp4'): os.remove(path + '.src.mp4')
    return round(cur, 1) if cur is not None else None
# 무음(인스타 음악용) 버전: mic 장면 소리만 남김
if narr_wav:  # 나레이션 편: mic 원음은 나레이션 구간에서 덕킹하고 나레이션을 얹는다
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', vid, '-i', voice, '-i', narr_wav, '-filter_complex', f"[1:a]{NARR_DUCK}[vo];[vo][2:a]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]",
         '-map', '0:v', '-map', '[a]', '-t', f'{total}', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', base + '_silent.mp4'])
    NARR_LOG['lufs_silent'] = _final_norm(base + '_silent.mp4')
else:
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', vid, '-i', voice, '-map', '0:v', '-map', '1:a', '-shortest', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', base + '_silent.mp4'])
def auto_start(path, dur):
    """곡에서 dur초 구간 중 첫 2초가 세고 전체 에너지가 높은 시작점(드롭) 찾기"""
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
    hop = 4000  # 0.5초
    n = len(x) // hop
    if n < 4: return 0.0
    r = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-9)
    w = int(dur * 2); best, bs = 0, -1
    for i in range(0, max(1, n - w)):
        head = r[i:i + 4].mean(); body = r[i:i + w].mean()
        jump = head / (r[max(0, i - 4):i].mean() + 1e-6) if i >= 4 else 1.0
        sc = head * 1.2 + body + min(jump, 3) * body * 0.15
        if sc > bs: bs, best = sc, i
    return best * 0.5

def mix_music(mspec, dst):
    mp = fetch(mspec['url'], f'{W}/music_{abs(hash(mspec["url"])) % 10**8}')
    st = mspec.get('start', 'auto')
    if st == 'auto': st = auto_start(mp, total)
    # 2026-10-16 보이스 우선 믹스: mic 장면은 음악을 duck_level(기본 8%)까지 0.3초 램프로 내리고, 보이스는 잡음 컷·압축·증폭
    ivs, t0 = [], 0.0
    for (p_, d_), sc in zip(parts, scenes):
        if sc.get('mic') and not sc.get('music_up'): ivs.append((t0, t0 + d_))  # music_up: 해설 위라도 음악을 올리는 장면(클라이맥스)
        t0 += d_
    dl = float(mspec.get('duck_level', spec.get('duck_level', 0.08))); rp = 0.3
    if ivs:
        g = [f"clip((t-{a - rp:.2f})/{rp},0,1)*clip(({b + rp:.2f}-t)/{rp},0,1)" for a, b in ivs]
        e = g[0]
        for x in g[1:]: e = f"max({e},{x})"
        vol = f"volume='1-{1 - dl:.2f}*({e})':eval=frame,"
    else: vol = ''
    vchain = "highpass=f=90,lowpass=f=9000,acompressor=threshold=0.05:ratio=4:attack=5:release=150:makeup=4,volume=1.5"
    mchain = f"atrim=start={st},asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5:LRA=11,volume={float(mspec.get('gain', spec.get('music_gain', 1.0))):.2f},{vol}{('afade=t=in:d=%.2f,' % float(mspec['fade_in'])) if mspec.get('fade_in') else ''}afade=t=out:st={max(0, total - 0.8):.2f}:d=0.8"
    if narr_wav:  # 나레이션 편: 음악·mic 원음 모두 나레이션 앞뒤 pad초까지 덕킹 → 최종 -14 LUFS
        af = (f"[1:a]{mchain},{NARR_DUCK}[mu];[2:a]{vchain},{NARR_DUCK}[vo];"
              f"[mu][vo][3:a]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.95[a]")
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', vid, '-i', mp, '-i', voice, '-i', narr_wav, '-filter_complex', af, '-map', '0:v', '-map', '[a]',
             '-t', f'{total}', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', dst])
        NARR_LOG['lufs'] = _final_norm(dst)
    else:
        af = f"[1:a]{mchain}[mu];[2:a]{vchain}[vo];[mu][vo]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]"
        run(['ffmpeg', '-y', '-loglevel', 'error', '-i', vid, '-i', mp, '-i', voice, '-filter_complex', af, '-map', '0:v', '-map', '[a]',
             '-t', f'{total}', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', dst])
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', mp, '-af', mchain, '-t', f'{total}', os.path.splitext(dst)[0] + '_music.wav'])  # reel_qa.py 드롭 검사용
    return round(float(st), 1)

# 2026-10-16 릴스 음악 보관함(관제실 hq_music): "music": {"lib": "<slug>"} 또는 {"lib": "auto", "mood": "epic", "use_for": "롤드컵"}
#   auto = 조건에 맞는 곡 중 덜 쓴 곡 → 최근에 안 쓴 곡 순. start 생략 시 곡의 best_start(하이라이트). 캡션 credit은 결과 JSON music_credit.
def resolve_lib(mspec):
    if not mspec or not mspec.get('lib'): return mspec, None
    lib = _hq({'action': 'music_list'}).get('music', [])
    mic_ratio = sum(sc_['dur'] for sc_ in scenes if sc_.get('mic')) / max(1e-6, sum(sc_['dur'] for sc_ in scenes))
    if mspec['lib'] != 'auto':
        pick = next((x for x in lib if x['slug'] == mspec['lib']), None)
        if pick and mic_ratio > 0.5 and pick.get('vocals') and not mspec.get('allow_vocals'):
            raise SystemExit(f"❌ 해설 비중 {mic_ratio:.0%}인데 보컬 곡 {pick['title']}: 보컬 없는 곡을 쓰거나 allow_vocals:true")
    else:
        def ok(x):
            if mspec.get('mood') and mspec['mood'] not in (x.get('mood') or []): return False
            if mspec.get('use_for') and mspec['use_for'] not in (x.get('use_for') or []): return False
            if mspec.get('vocals') is not None and x.get('vocals') is not None and bool(x['vocals']) != bool(mspec['vocals']): return False
            if mspec.get('source') and x.get('source') != mspec['source']: return False
            if mic_ratio > 0.5 and x.get('vocals') and not mspec.get('allow_vocals'): return False  # 해설 위 보컬 곡 금지(말소리 가림)
            if (mspec.get('hit_at') is not None or mspec.get('hit_scene') is not None) and not x.get('drops'): return False
            return True
        cand = [x for x in lib if ok(x)] or lib
        cand.sort(key=lambda x: (_rid not in (x.get('used_in') or []), not x.get('fav'), x.get('source') != 'suno', x.get('uses') or 0, x.get('last_used_at') or ''))
        pick = cand[0] if cand else None
    if not pick: raise SystemExit(f"❌ 음악 보관함에 맞는 곡 없음: {mspec}")
    out = {**{k: v for k, v in mspec.items() if k not in ('lib', 'mood', 'use_for', 'vocals', 'source', 'hit_at', 'hit_scene', 'drop')}, 'url': pick['url']}
    if 'start' not in mspec: out['start'] = pick['best_start'] if pick.get('best_start') is not None else 'auto'
    # 2026-10-16 드롭 맞추기: 곡의 드롭(클라이맥스)이 릴스의 hit_at초(또는 hit_scene번 장면 시작)에 터지게 시작점 계산
    hit = mspec.get('hit_at')
    if hit is None and mspec.get('hit_scene') is not None: hit = sum(d for _, d in parts[:int(mspec['hit_scene'])])
    drops = [float(x) for x in (pick.get('drops') or [])]
    if hit is not None and drops and 'start' not in mspec:
        dur = float(pick.get('duration_s') or 1e9); want = int(mspec.get('drop', 0))
        order = drops[want:] + drops[:want]
        ok_d = [d for d in order if d - hit >= 0 and d - hit + total <= dur - 0.5]
        d = ok_d[0] if ok_d else order[0]
        out['start'] = round(max(0.0, d - float(hit)), 2)
        print(f"드롭 {d}s → 릴스 {float(hit):.1f}s 지점에 맞춤", file=sys.stderr)
    print(f"음악 보관함: {pick['title']} ({pick['slug']}) start={out['start']}", file=sys.stderr)
    return out, pick

res_extra = {}
m = spec.get('music')
m, _mpick = resolve_lib(m)
if _mpick:
    res_extra.update(music_slug=_mpick['slug'], music_title=_mpick['title'], music_credit=_mpick.get('credit'))
if m and m.get('url'):
    res_extra['music_start'] = mix_music(m, out)
else:
    shutil.copy(base + '_silent.mp4', out)
# 사장님 확인용: 실제 인스타 음악(preview URL)을 입힌 버전 → 영상마다 곡이 다르게 들림
pm = spec.get('preview_music')
if pm and pm.get('url'):
    res_extra['preview'] = base + '_preview.mp4'
    res_extra['preview_start'] = mix_music(pm, base + '_preview.mp4')
# 커버: 첫 장면이 아니라 훅이 가장 잘 보이는 장면(cover 지정 or 두 번째 장면)
ci = spec.get('cover_scene', 1 if len(parts) > 1 else 0)
t0 = sum(d for _, d in parts[:ci]) + min(1.0, parts[ci][1] / 2)
run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{t0:.2f}', '-i', out, '-frames:v', '1', '-q:v', '2', base + '_cover.jpg'])
clip_commit(_reg, _rows, _rid)
if _mpick:
    try: _hq({'action': 'music_used', 'slug': _mpick['slug'], 'reel': _rid})
    except Exception as e: print('음악 사용 기록 실패:', e, file=sys.stderr)
if ZOOM_LOG['punch_s'] or ZOOM_LOG['interrupt_n']: res_extra['zoom'] = ZOOM_LOG
if POP_LOG['scenes']: res_extra['caption_pop'] = POP_LOG['scenes']
if FREEZE_LOG:
    res_extra['freeze'] = FREEZE_LOG
    if len(FREEZE_LOG) > 1: print(f'⚠️ 프리즈 {len(FREEZE_LOG)}곳: q_freeze 는 한 편에 1곳 권장', file=sys.stderr)
# [2026-11-22 멈춤 0 검사 freeze0] 최종 mp4에 work_standard 기준 freezedetect(n=0.003, d=0.5)를 자동으로 돌려 결과 JSON에 넣는다.
#   영상은 바꾸지 않는다(검사만). spec "freeze_check": false 로 끔. "freeze_strict": true 면 멈춤이 1건이라도 있을 때 JSON 출력 뒤 종료 코드 3.
#   q_freeze 연출 정지(0.35초)는 d=0.5 아래라 걸리지 않는다. 같이 최종 영상 비트레이트(video_kbps)도 잰다(QA 측정 누락 방지).
def freeze_scan(path, n=0.003, d=0.5):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-vf', f'scale=480:-1,freezedetect=n={n}:d={d}', '-map', '0:v:0', '-f', 'null', '-'], capture_output=True, text=True)
    st = [round(float(x), 2) for x in re.findall(r'freeze_start: ([\d.]+)', p.stderr)]
    du = [round(float(x), 2) for x in re.findall(r'freeze_duration: ([\d.]+)', p.stderr)]
    return {'n': n, 'd': d, 'count': len(st), 'starts': st, 'durations': du}
def video_kbps(path):
    try:
        r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=bit_rate', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip()
        return round(int(r) / 1000) if r.isdigit() else None
    except Exception: return None
_fz_fail = False
if spec.get('freeze_check', True):
    fc = freeze_scan(out)
    res_extra['freeze_check'] = fc
    if fc['count']:
        print(f"⚠️ 멈춤 {fc['count']}건 (freeze_start {fc['starts']}) — work_standard 멈춤 0 기준 미달, 그 구간을 다시 만든다", file=sys.stderr)
        _fz_fail = bool(spec.get('freeze_strict'))
    else: print('멈춤 검사 freeze0: 0건', file=sys.stderr)
_kb = video_kbps(out)
if _kb: res_extra['video_kbps'] = _kb
if NARR_LOG: res_extra['narration'] = NARR_LOG
print(json.dumps({'out': out, 'silent': base + '_silent.mp4', 'cover': base + '_cover.jpg', 'duration': round(total, 2), 'builder': BUILDER_VERSION, **res_extra}, ensure_ascii=False))
if _fz_fail: sys.exit(3)
