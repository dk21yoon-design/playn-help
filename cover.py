import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
FD, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
G = (57, 255, 20)
def F(w, s): return ImageFont.truetype(os.path.join(FD, f'Pretendard-{w}.ttf'), s)
def cover(im, w, h):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = (im.width - w) // 2; y = (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))
def txt(d, xy, s, f, fill=(255, 255, 255), sw=0, anchor='la'):
    d.text(xy, s, font=f, fill=fill, stroke_width=sw, stroke_fill=(0, 0, 0), anchor=anchor)
def shadow_layer(base, draw_fn):
    sh = Image.new('RGBA', base.size, (0, 0, 0, 0)); draw_fn(ImageDraw.Draw(sh), True)
    sh = sh.filter(ImageFilter.GaussianBlur(10)); base.alpha_composite(sh)
    draw_fn(ImageDraw.Draw(base), False)
def grad(w, h, top, a0, a1, horiz=False):
    g = Image.new('L', (w, h), 0); px = g.load()
    for i in range(w if horiz else h):
        t = i / (top - 1) if i < top else 1
        v = int(a0 + (a1 - a0) * min(1, t)) if i < top else a1
        if horiz:
            for y in range(h): px[i, y] = v
        else:
            for x in range(w): px[x, i] = v
    return g

def block(d, x, y, sh, center, W, sz):
    # sz: (en, ko, big)
    en, ko, big = sz
    fe, fk, fb = F('Black', en), F('Bold' if False else 'ExtraBold', ko), F('Black', big)
    col = (0, 0, 0, 255) if sh else None
    a = 'ma' if center else 'la'
    # 영문 줄: MONITOR + LIGHT BAR(초록)
    s1, s2 = 'MONITOR ', 'LIGHT BAR'
    w1 = d.textlength(s1, font=fe); w2 = d.textlength(s2, font=fe)
    x0 = x - (w1 + w2) / 2 if center else x
    d.text((x0, y), s1, font=fe, fill=col or (255, 255, 255))
    d.text((x0 + w1, y), s2, font=fe, fill=col or G + (255,))
    y += en + 16
    d.text((x, y), '알리에서 사는 모니터 조명 비교', font=fk, fill=col or (215, 222, 235), anchor=a)
    y += ko + 30
    d.text((x, y), '7만 원 이하', font=fb, fill=col or (255, 255, 255), anchor=a)
    y += int(big * 1.12)
    s = '라이트바 4종'
    tw = d.textlength(s, font=fb); pad = int(big * 0.16)
    bx = x - tw / 2 - pad if center else x - pad * 0.6
    bh = int(big * 1.18)
    if sh: d.rounded_rectangle((bx, y, bx + tw + pad * 2, y + bh), 18, fill=(0, 0, 0, 255))
    else:
        d.rounded_rectangle((bx, y, bx + tw + pad * 2, y + bh), 18, fill=G + (255,))
        d.text((bx + pad, y + int(big * 0.06)), s, font=fb, fill=(5, 8, 16))

# 인스타 표지 1080x1920
src = Image.open(os.path.join(SRC, 'th916.png')).convert('RGB')
im = cover(src, 1080, 1920).convert('RGBA')
dark = Image.new('RGBA', im.size, (8, 12, 26, 255)); dark.putalpha(grad(1080, 1920, 760, 235, 0))
im.alpha_composite(dark)
shadow_layer(im, lambda d, sh: block(d, 540, 250, sh, True, 1080, (56, 40, 132)))
d = ImageDraw.Draw(im)
d.text((540, 1745), 'LOADOUT', font=F('Black', 34), fill=G + (255,), anchor='ma')
im.convert('RGB').save(os.path.join(OUT, 'cover_ig.jpg'), quality=93)
# 유튜브 1280x720
src = Image.open(os.path.join(SRC, 'th169.png')).convert('RGB')
im = cover(src, 1280, 720).convert('RGBA')
dark = Image.new('RGBA', im.size, (8, 12, 26, 255)); dark.putalpha(grad(1280, 720, 720, 225, 0, horiz=True))
im.alpha_composite(dark)
shadow_layer(im, lambda d, sh: block(d, 70, 120, sh, False, 1280, (46, 32, 112)))
im.convert('RGB').save(os.path.join(OUT, 'thumb_yt.jpg'), quality=93)
print('ok')
