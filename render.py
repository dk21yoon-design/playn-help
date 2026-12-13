# LOADOUT ep653 모니터 라이트바 렌더러 (PD 풀스크린 카드형)
# 사용: python render.py <ep폴더> <폰트폴더> <음악mp3> <작업폴더> <출력mp4>
import sys, os, json, re, subprocess, wave, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

EP, FONTS, MUSIC, WK, OUT = sys.argv[1:6]
SRC = os.path.join(EP, 'src')
os.makedirs(WK, exist_ok=True)
W, H, FPS = 1080, 1920, 30
GREEN = (57, 255, 20)
TEMPO = 1.08
GAP = 0.14
HOLD = 1.15
FADE = 0.45

def F(w, s):
    return ImageFont.truetype(os.path.join(FONTS, f'Pretendard-{w}.ttf'), s)

def run(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)

# ---------- 1. 목소리 ----------
def read_wav(p):
    with wave.open(p) as w:
        n = w.getnframes(); sr = w.getframerate(); ch = w.getnchannels()
        a = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
        if ch > 1: a = a.reshape(-1, ch).mean(1)
    return a, sr

voices = []
for i in range(10):
    o = os.path.join(WK, f'v{i:02d}.wav')
    run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(EP, 'voice', f'm{i:02d}.wav'),
         '-af', f'atempo={TEMPO},aresample=48000', '-ac', '1', o])
    a, sr = read_wav(o)
    voices.append(a)

# 마지막 줄: '고르실래요?' 뒤 첫 쉼에서 자름
def cut_tail(a, sr=48000):
    win = int(0.02 * sr)
    e = np.sqrt(np.convolve(a ** 2, np.ones(win) / win, mode='same'))
    thr = 10 ** (-38 / 20)
    quiet = e < thr
    i = int(0.9 * sr)
    best = None
    while i < len(a):
        if quiet[i]:
            j = i
            while j < len(a) and quiet[j]: j += 1
            if (j - i) / sr >= 0.16:
                best = i; break
            i = j
        i += 1
    if best is None: return a
    end = best + int(0.10 * sr)
    b = a[:end].copy()
    f = int(0.04 * sr); b[-f:] *= np.linspace(1, 0, f)
    return b
voices[9] = cut_tail(voices[9])
durs = [len(a) / 48000 for a in voices]

starts = []
t = 0.10
for i, d in enumerate(durs):
    starts.append(t); t += d + GAP
ends = [s + d for s, d in zip(starts, durs)]
TOTAL = ends[-1] + HOLD
NF = int(round(TOTAL * FPS))
TOTAL = NF / FPS
print('durs', [round(d, 2) for d in durs], 'total', round(TOTAL, 2))

# 줄 구간(다음 줄 시작까지)
seg_end = starts[1:] + [TOTAL]

# ---------- 2. 자막·장면 데이터 ----------
# 자막: (화면 문구, 말 길이용 문구). [..]는 초록 강조
SUB = [
 [('모니터 라이트바', None), ('[7만 원] 안 넘는 알리 제품만', '칠만 원 안 넘는 알리 제품만'), ('[4개] 골랐어요', '네 개 골랐어요')],
 [('고르는 법은 [세 가지]예요', None), ('빛이 비스듬히 나가는 [비대칭] 구조여야', None), ('화면에 반사가 안 생기고요', None),
  ('[리모컨]이 있으면', None), ('앉은 채로 밝기를 바꿀 수 있어요', None), ('게임용이면 [뒷조명] 되는 모델이', None), ('분위기가 달라요', None)],
 [('첫 번째, [니워 L10]', '첫 번째, 니워 엘텐'), ('[1만 9천 원대]고', '만 구천 원대고'), ('사진 조명 만드는 브랜드 제품이에요', None),
  ('리모컨이랑 터치로', None), ('밝기랑 색온도를 바꾸고', None), ('화상 회의 할 때', None), ('얼굴 조명으로도 써요', None)],
 [('두 번째, [라이맥스 L1]', '두 번째, 라이맥스 엘원'), ('[2만 6천 원대]고', '이만 육천 원대고'), ('알리에서 [1,000개] 넘게 팔렸어요', '알리에서 천 개 넘게 팔렸어요'),
  ('무선 리모컨이 따로 와서', None), ('책상에 두고 밝기를 조절하면 돼요', None)],
 [('세 번째, [이라이트 스크린 바 프로]', None), ('[5만 4천 원대]고', '오만 사천 원대고'), ('뒤쪽에 [RGB] 조명이 있어서', '뒤쪽에 알지비 조명이 있어서'),
  ('벽에 색이 퍼져요', None), ('앞쪽 빛은 [2700~6500K]까지', '앞쪽 빛은 이천칠백에서 육천오백 케이까지'), ('바꿀 수 있어요', None)],
 [('네 번째, [샤오미 미지아 1S]', '네 번째, 샤오미 미지아 원에스'), ('[6만 원대]고', '육만 원대고'), ('연색성이 [Ra95]라', '연색성이 알에이 구십오라'),
  ('색이 자연스럽게 보여요', None), ('비대칭 빛이라 화면 반사도 없고', None), ('무선 리모컨이 같이 와요', None)],
 [('싸게 시작하려면 [니워]', None), ('리모컨 가성비는 [라이맥스]', None), ('게임 분위기는 [이라이트]', None), ('색이 중요하면 [미지아]예요', None)],
 [('가격은 [12월 13일] 기준이고', '가격은 십이월 십삼일 기준이고'), ('옵션이랑 쿠폰에 따라 달라질 수 있어요', None)],
 [('할인하고 있는 알리 링크는', None), ('댓글에 [링크]라고 남기시면', None), ('DM으로 보내 드려요', '디엠으로 보내 드려요')],
 [],
]

def plain(s): return s.replace('[', '').replace(']', '')
def wlen(s): return len(re.sub(r'[\s,.?~]', '', s))

# 자막 시간: 글자 수 비율
subs = []  # (t0,t1,text)
sub_starts = {}  # (line, idx) -> t0
for li, items in enumerate(SUB):
    if not items: continue
    ws = [wlen(sp if sp else plain(d)) for d, sp in items]
    tot = sum(ws); t0 = starts[li]
    for k, ((d, sp), w) in enumerate(zip(items, ws)):
        t1 = t0 + durs[li] * w / tot
        sub_starts[(li, k)] = t0
        subs.append((t0, min(t1 + 0.12, seg_end[li]) if k == len(items) - 1 else t1, d))
        t0 = t1

# 장면: 줄별 (종류, 파일, 시작초 또는 옵션, 비중)
P = {1: 'p1_neewer', 2: 'p2_lymax', 3: 'p3_yeelight', 4: 'p4_mijia'}
SH = [
 [('v', 'p3_yeelight_v.mp4', 9.6, 'hook', 1)],
 [('i', 'p4_mijia_i01.jpg', None, None, 4.3), ('v', 'p2_lymax_v.mp4', 24.1, 'wide', 3.9), ('v', 'p3_yeelight_v.mp4', 16.4, 'wide', 4.4)],
 [('v', 'p1_neewer_v.mp4', 0.0, 'wide', 2.4), ('i', 'p1_neewer_i01.jpg', None, None, 2.4), ('v', 'p1_neewer_v.mp4', 16.4, 'wide', 3.0), ('i', 'p1_neewer_i04.jpg', None, None, 2.6)],
 [('v', 'p2_lymax_v.mp4', 2.7, 'wide', 3.4), ('i', 'p2_lymax_i00.jpg', None, None, 2.2), ('v', 'p2_lymax_v.mp4', 17.2, 'wide', 3.4)],
 [('v', 'p3_yeelight_v.mp4', 0.2, 'wide', 3.6), ('i', 'p3_yeelight_i02.jpg', None, None, 2.6), ('v', 'p3_yeelight_v.mp4', 21.0, 'wide', 4.2)],
 [('i', 'p4_mijia_i13.jpg', None, None, 2.4), ('v', 'p4_mijia_v.mp4', 18.2, 'port', 2.8), ('i', 'p4_mijia_i02.jpg', None, None, 2.3), ('v', 'p4_mijia_v.mp4', 21.1, 'port', 2.6)],
 [('i', 'p1_neewer_i06.jpg', None, None, 1), ('i', 'p2_lymax_i02.jpg', None, None, 1), ('v', 'p3_yeelight_v.mp4', 5.4, 'wide', 1), ('i', 'p4_mijia_i10.jpg', None, None, 1.1)],
 [('v', 'p1_neewer_v.mp4', 21.4, 'wide', 1)],
 [('v', 'p2_lymax_v.mp4', 8.0, 'wide', 1)],
 [('g', None, None, None, 1)],
]
# 6번 줄(요약) 컷은 자막 시작에 맞춤
shots = []  # (t0,t1,spec,line)
for li, lst in enumerate(SH):
    a, b = starts[li] if li else 0.0, seg_end[li]
    if li == 6:
        cuts = [a] + [sub_starts[(6, k)] for k in range(1, 4)] + [b]
        for k, sp in enumerate(lst): shots.append((cuts[k], cuts[k + 1], sp, li))
        continue
    tw = sum(s[4] for s in lst); t0 = a
    for k, sp in enumerate(lst):
        t1 = b if k == len(lst) - 1 else t0 + (b - a) * sp[4] / tw
        shots.append((t0, t1, sp, li)); t0 = t1

# ---------- 3. 겹칠 그림 미리 만들기 ----------
def text_img(segs, font, fill=(255, 255, 255), stroke=7, shadow=True):
    """segs: '[강조]' 문법 문자열"""
    parts = re.split(r'(\[[^\]]*\])', segs)
    parts = [(p[1:-1], GREEN) if p.startswith('[') else (p, fill) for p in parts if p]
    widths = [font.getlength(p) for p, _ in parts]
    tw = int(sum(widths)) + stroke * 2 + 16
    asc, desc = font.getmetrics()
    th = asc + desc + stroke * 2 + 16
    im = Image.new('RGBA', (tw, th), (0, 0, 0, 0))
    if shadow:
        sh = Image.new('RGBA', (tw, th), (0, 0, 0, 0)); d = ImageDraw.Draw(sh); x = stroke + 8
        for (p, c), w in zip(parts, widths):
            d.text((x + 4, stroke + 12), p, font=font, fill=(0, 0, 0, 170), stroke_width=stroke, stroke_fill=(0, 0, 0, 170)); x += w
        im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(6)))
    d = ImageDraw.Draw(im); x = stroke + 8
    for (p, c), w in zip(parts, widths):
        d.text((x, stroke + 8), p, font=font, fill=c, stroke_width=stroke, stroke_fill=(0, 0, 0)); x += w
    return im

def fit_text(s, wt, size, maxw, **kw):
    while True:
        im = text_img(s, F(wt, size), **kw)
        if im.width <= maxw or size < 30: return im
        size -= 3

SUBIMG = {}
for (_, _, s) in subs:
    if s not in SUBIMG: SUBIMG[s] = fit_text(s, 'ExtraBold', 66, 1000)

def rrect(w, h, r, fill, outline=None, ow=0):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=fill, outline=outline, width=ow)
    return im

def chip(tag, txt, h=92):
    ft = F('Black', 40); fx = F('ExtraBold', 42)
    tw = int(ft.getlength(tag)) + 40; xw = int(fx.getlength(txt)) + 44
    im = rrect(tw + xw + 8, h, 22, (12, 18, 34, 235), GREEN, 3)
    tagb = rrect(tw, h - 16, 16, GREEN); ImageDraw.Draw(tagb).text((20, (h - 16) / 2), tag, font=ft, fill=(0, 0, 0), anchor='lm')
    im.alpha_composite(tagb, (8, 8))
    ImageDraw.Draw(im).text((tw + 8 + 22, h / 2), txt, font=fx, fill=(255, 255, 255), anchor='lm')
    return im

PROD = {
 2: (1, 'NEEWER L10', '₩19,203'),
 3: (2, 'LYMAX L1', '₩26,684'),
 4: (3, 'YEELIGHT SCREEN BAR PRO', '₩54,300'),
 5: (4, 'XIAOMI MIJIA 1S', '₩60,129'),
}
def badge(n):
    b = rrect(132, 132, 24, GREEN)
    ImageDraw.Draw(b).text((66, 70), str(n), font=F('Black', 96), fill=(0, 0, 0), anchor='mm')
    return b
HDR = {}
for li, (n, name, price) in PROD.items():
    nm = text_img(name, F('ExtraBold', 46 if len(name) < 18 else 40), stroke=4)
    pr = text_img(price, F('Black', 118), stroke=7)
    lb = text_img('12/13 알리 가격', F('SemiBold', 34), fill=(214, 220, 232), stroke=3, shadow=False)
    HDR[li] = (badge(n), nm, pr, lb)
# 가격 말하는 시점 = 두 번째 자막 시작
price_t = {li: sub_starts[(li, 1)] for li in PROD}

CHIPS = [('비대칭', '화면 반사 없음'), ('리모컨', '앉은 채로 밝기 조절'), ('뒷조명', '게임 분위기')]
CHIP_IMG = [chip(a, b) for a, b in CHIPS]
CHIP_T = [sub_starts[(1, 1)], sub_starts[(1, 3)], sub_starts[(1, 5)]]
TITLE1 = text_img('고르는 법 [3가지]', F('Black', 62), stroke=5)

HOOK1 = text_img('[7만 원] 이하 알리', F('Black', 92), stroke=7)
HOOK2 = text_img('모니터 라이트바 [4종]', F('Black', 92), stroke=7)

SUM = ['싸게 시작', '리모컨 가성비', '게임 분위기', '색이 중요하면']
SUMN = ['니워 L10', '라이맥스 L1', '이라이트 스크린 바 프로', '미지아 1S']
SUM_IMG = [chip(a, b) for a, b in zip(SUM, SUMN)]
DATECHIP = chip('12/13', '알리 가격 기준 · 옵션·쿠폰 따라 달라요')
CTA1 = text_img("댓글에 [‘링크’]", F('Black', 104), stroke=8)
CTA2 = text_img('할인 링크 DM으로 보내 드려요', F('ExtraBold', 52), stroke=5)
MJ_COVER = [chip('리모컨', '무선 리모컨 같이 와요'), chip('Ra95', '비대칭 빛 · 반사 없음')]

# 끝 장면 격자
GRID_SRC = ['p1_neewer_i06.jpg', 'p2_lymax_i00.jpg', 'p3_yeelight_i02.jpg', 'p4_mijia_i05.jpg']
GRID_NM = ['니워 L10', '라이맥스 L1', '이라이트 바 프로', '미지아 1S']
Q1 = text_img('여러분이라면', F('ExtraBold', 60), stroke=5)
Q2 = text_img('[몇 번] 고르실래요?', F('Black', 104), stroke=8)

def cover_img(im, w, h):
    s = max(w / im.width, h / im.height)
    im2 = im.resize((max(w, round(im.width * s)), max(h, round(im.height * s))), Image.LANCZOS)
    x = (im2.width - w) // 2; y = (im2.height - h) // 2
    return im2.crop((x, y, x + w, y + h))

def make_bg(im):
    bg = cover_img(im.convert('RGB'), W // 4, H // 4).filter(ImageFilter.GaussianBlur(10)).resize((W, H), Image.BICUBIC)
    return Image.blend(bg, Image.new('RGB', (W, H), (6, 10, 22)), 0.55)

def round_mask(w, h, r):
    m = Image.new('L', (w, h), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255); return m

GRID_BASE = Image.new('RGB', (W, H), (8, 12, 26))
gd = ImageDraw.Draw(GRID_BASE)
cell = 470; gx = [60, 550]; gy = [560, 1150]
for k, fn in enumerate(GRID_SRC):
    im = Image.open(os.path.join(SRC, fn)).convert('RGB')
    c = cover_img(im, cell, cell)
    x, y = gx[k % 2], gy[k // 2]
    GRID_BASE.paste(c, (x, y), round_mask(cell, cell, 26))
    b = badge(k + 1).resize((96, 96)); GRID_BASE.paste(b, (x + 14, y + 14), b)
    nm = text_img(GRID_NM[k], F('ExtraBold', 40), stroke=4)
    GRID_BASE.paste(nm, (x + cell // 2 - nm.width // 2, y + cell - 4), nm)

# ---------- 4. 장면 프레임 ----------
IMGCACHE = {}
def image_shot(fn):
    if fn not in IMGCACHE:
        im = Image.open(os.path.join(SRC, fn)).convert('RGB')
        r = im.width / im.height
        if r >= 1: cw, ch = 860, round(860 / r)
        else: ch, cw = 880, round(880 * r)
        big = im.resize((round(cw * 1.08), round(ch * 1.08)), Image.LANCZOS)
        IMGCACHE[fn] = (make_bg(im), big, cw, ch)
    return IMGCACHE[fn]

LAY = {'wide': (1080, 608, 0, 640), 'hook': (1080, 760, 0, 600), 'port': (630, 840, 225, 520)}
class VidReader:
    def __init__(self, fn, ss, n, lay):
        pw, ph, px, py = LAY[lay]
        fc = (f'[0:v]fps={FPS},tpad=stop_mode=clone:stop_duration=3,split[a][b];'
              f'[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=8,scale={W}:{H},eq=brightness=-0.22:saturation=1.15[bg];'
              f'[b]scale={pw}:{ph}:force_original_aspect_ratio=increase:flags=lanczos,crop={pw}:{ph}[fg];[bg][fg]overlay={px}:{py}')
        self.p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', str(ss), '-i', os.path.join(SRC, fn), '-filter_complex', fc,
                                   '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.last = None
    def get(self):
        b = self.p.stdout.read(W * H * 3)
        if len(b) == W * H * 3: self.last = Image.frombuffer('RGB', (W, H), b)
        return self.last.copy()
    def close(self):
        self.p.stdout.close(); self.p.wait()

def ease(x): x = max(0.0, min(1.0, x)); return 1 - (1 - x) ** 3

def paste(fr, im, x, y, a=1.0, scale=1.0):
    if a <= 0.01: return
    if scale != 1.0:
        im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.BICUBIC)
        x -= (im.width - im.width / scale) / 2; y -= (im.height - im.height / scale) / 2
    m = im.getchannel('A')
    if a < 0.99: m = m.point(lambda v: int(v * a))
    fr.paste(im, (int(x), int(y)), m)

enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', os.path.join(WK, 'v.mp4')], stdin=subprocess.PIPE)

cur = -1; reader = None
shot_frames = [(round(a * FPS), round(b * FPS)) for a, b, _, _ in shots]
for f in range(NF):
    t = f / FPS
    si = next(k for k, (a, b) in enumerate(shot_frames) if a <= f < b) if f < shot_frames[-1][1] else len(shots) - 1
    t0, t1, sp, li = shots[si]
    if si != cur:
        if reader: reader.close(); reader = None
        cur = si
        if sp[0] == 'v':
            reader = VidReader(sp[1], sp[2], shot_frames[si][1] - shot_frames[si][0] + 2, sp[3])
    lt = (t - t0) / max(0.01, t1 - t0)
    if sp[0] == 'v':
        fr = reader.get()
    elif sp[0] == 'i':
        bg, big, cw, ch = image_shot(sp[1])
        fr = bg.copy()
        z = 1.0 + 0.16 * lt
        cwz, chz = round(cw * z), round(ch * z)
        card = big.resize((cwz, chz), Image.BICUBIC)
        cy = 950 - chz // 2
        dx = round((-1 if si % 2 else 1) * 40 * (lt - 0.5))
        fr.paste(card, (W // 2 - cwz // 2 + dx, cy), round_mask(cwz, chz, 28))
    else:
        z = 1.0 + 0.07 * lt
        g = GRID_BASE.resize((round(W * z), round(H * z)), Image.BICUBIC)
        fr = g.crop(((g.width - W) // 2, (g.height - H) // 2, (g.width - W) // 2 + W, (g.height - H) // 2 + H))

    # 바탕 전체 천천히 밀기 (멈춘 화면 방지)
    if sp[0] in 'vi':
        zf = 1.0 + 0.07 * lt
        gw, gh = round(W * zf), round(H * zf)
        g = fr.resize((gw, gh), Image.BILINEAR)
        ox = (gw - W) // 2 + round((1 if si % 2 else -1) * (gw - W) * 0.3 * (lt - 0.5))
        fr = g.crop((ox, (gh - H) // 2, ox + W, (gh - H) // 2 + H))
    # 겹침
    if li == 0:
        a = ease((t - 0.0) / 0.25)
        paste(fr, HOOK1, W / 2 - HOOK1.width / 2, 250, a, 1 + 0.25 * (1 - a))
        a2 = ease((t - 0.35) / 0.25)
        paste(fr, HOOK2, W / 2 - HOOK2.width / 2, 370, a2, 1 + 0.25 * (1 - a2))
    if li == 1:
        paste(fr, TITLE1, 50, 70, ease((t - starts[1]) / 0.2))
        for k, (ci, ct) in enumerate(zip(CHIP_IMG, CHIP_T)):
            a = ease((t - ct) / 0.22)
            if a > 0: paste(fr, ci, 60 - 60 * (1 - a), 180 + k * 112, a)
    if li in PROD:
        b, nm, pr, lb = HDR[li]
        a = ease((t - starts[li] + 0.05) / 0.2)
        paste(fr, b, 54 - 80 * (1 - a), 140, a)
        paste(fr, nm, 204, 170, a)
        pt = price_t[li]
        if t >= pt:
            k = (t - pt) / 0.2
            sc = 1.0 + 0.4 * (1 - ease(k))
            paste(fr, pr, 1030 - pr.width, 262, min(1, k * 2 + 0.2), sc)
            paste(fr, lb, 1030 - lb.width, 398, min(1, k))
    if li == 5 and sp[0] == 'v':
        ci = MJ_COVER[0] if sp[2] < 20 else MJ_COVER[1]
        paste(fr, ci, W / 2 - ci.width / 2, 520 + 840 * 0.235 - 22)
    if li == 6:
        k = si - [s[3] for s in shots].index(6)
        ci = SUM_IMG[k]; a = ease((t - t0) / 0.18)
        paste(fr, ci, W / 2 - ci.width / 2, 300, a, 1 + 0.15 * (1 - a))
    if li == 7:
        paste(fr, DATECHIP, W / 2 - DATECHIP.width / 2, 400, ease((t - starts[7]) / 0.2))
    if li == 8:
        a = ease((t - sub_starts[(8, 1)]) / 0.22)
        paste(fr, CTA1, W / 2 - CTA1.width / 2, 300, a, 1 + 0.3 * (1 - a))
        a2 = ease((t - sub_starts[(8, 2)]) / 0.22)
        paste(fr, CTA2, W / 2 - CTA2.width / 2, 450, a2)
    if li == 9:
        a = ease((t - starts[9]) / 0.2)
        paste(fr, Q1, W / 2 - Q1.width / 2, 250, a)
        paste(fr, Q2, W / 2 - Q2.width / 2, 340, a, 1 + 0.2 * (1 - a))
    for (s0, s1, s) in subs:
        if s0 <= t < s1:
            im = SUBIMG[s]; a = ease((t - s0) / 0.08)
            paste(fr, im, W / 2 - im.width / 2, 1440 - im.height / 2 + 10 * (1 - a), a)
            break
    # 끝 페이드
    if t > TOTAL - FADE:
        fr = Image.blend(fr, Image.new('RGB', (W, H)), min(1, (t - (TOTAL - FADE)) / FADE))
    enc.stdin.write(fr.tobytes())
if reader: reader.close()
enc.stdin.close(); enc.wait()

# ---------- 5. 소리 ----------
SR = 48000
N = int(TOTAL * SR)
vo = np.zeros(N, np.float32)
for s, a in zip(starts, voices):
    i = int(s * SR); vo[i:i + len(a)] += a[:max(0, N - i)]
sfx = np.zeros(N, np.float32)
rng = np.random.default_rng(7)
def whoosh():
    n = int(0.42 * SR); x = rng.standard_normal(n).astype(np.float32)
    y = np.zeros(n, np.float32); acc = 0.0
    for k in range(n):
        al = 0.02 + 0.25 * math.sin(math.pi * k / n); acc += al * (x[k] - acc); y[k] = acc
    env = np.sin(np.linspace(0, math.pi, n)) ** 2
    return y * env * 0.9
def tick():
    n = int(0.07 * SR); tt = np.arange(n) / SR
    return (np.sin(2 * math.pi * 2300 * tt) * np.exp(-tt / 0.012) * 0.35 + np.sin(2 * math.pi * 1150 * tt) * np.exp(-tt / 0.02) * 0.2).astype(np.float32)
W1 = whoosh(); T1 = tick()
def add(buf, x, t):
    i = int(max(0, t) * SR); buf[i:i + len(x)] += x[:max(0, N - i)]
for li in PROD: add(sfx, W1, starts[li] - 0.18)
for li in (1, 6, 8, 9): add(sfx, W1 * 0.6, starts[li] - 0.18)
for li, pt in price_t.items(): add(sfx, T1, pt)
for ct in CHIP_T: add(sfx, T1 * 0.7, ct)
for k in range(1, 4): add(sfx, W1 * 0.45, sub_starts[(6, k)] - 0.12)

def wwav(p, a):
    a = np.clip(a, -1, 1)
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype(np.int16).tobytes())
wwav(os.path.join(WK, 'vo.wav'), vo); wwav(os.path.join(WK, 'sfx.wav'), sfx)

fc = ('[2:a]aresample=48000,volume=0.20[m];[0:a]asplit=2[v1][v2];'
      '[m][v1]sidechaincompress=threshold=0.025:ratio=6:attack=15:release=350[md];'
      '[v2][md][1:a]amix=inputs=3:duration=first:normalize=0[mix]')
mix = os.path.join(WK, 'mix.wav')
run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(WK, 'vo.wav'), '-i', os.path.join(WK, 'sfx.wav'),
     '-stream_loop', '-1', '-i', MUSIC, '-filter_complex', fc, '-map', '[mix]', '-t', f'{TOTAL:.3f}', '-ac', '2', mix])
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', mix, '-af', 'loudnorm=I=-14:TP=-2.0:LRA=11:print_format=json', '-f', 'null', '-'],
                   capture_output=True, text=True)
js = json.loads(r.stderr[r.stderr.rfind('{'):r.stderr.rfind('}') + 1])
ln = (f"loudnorm=I=-14:TP=-2.0:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}"
      f":measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,afade=t=out:st={TOTAL - FADE:.3f}:d={FADE}")
run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(WK, 'v.mp4'), '-i', mix, '-af', ln, '-ar', '48000',
     '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', OUT])
json.dump({'starts': starts, 'durs': durs, 'total': TOTAL, 'shots': [(a, b, s[0], s[1], s[2], li) for a, b, s, li in shots],
           'price_t': price_t}, open(os.path.join(WK, 'timeline.json'), 'w'), ensure_ascii=False, indent=1)
print('done', OUT)
