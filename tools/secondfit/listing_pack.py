import sys, os, json, subprocess
from PIL import Image, ImageDraw, ImageFont
F=[f for f in os.listdir('/home/claude/sf/fonts') if f.lower().endswith(('.ttf','.otf'))]
font=None
for cand in F:
    if 'retendard' in cand and ('Bold' in cand or 'SemiBold' in cand): font='/home/claude/sf/fonts/'+cand
font=font or '/home/claude/sf/fonts/'+F[0]
U='/mnt/user-data/uploads/'; P='/home/claude/sf/prod/세컨핏_디올파우치_'; D='/home/claude/dior/out/'
order=[('01_cover_ai_product',P+'01_공중_플로팅.jpg',True),('02_real_front',U+'55b2c7e8-image.jpg',False),('03_real_back',U+'33067531-image.jpg',False),('04_real_side',U+'5dca81c2-image.jpg',False),('05_real_inside',U+'aa4a5eec-image.jpg',False),('06_ai_wear_front',D+'01_정면_175cm_스트랩수정.jpg',True),('07_ai_wear_side',D+'03_측면.jpg',True),('08_ai_wear_165',D+'04_체형비교_165cm.jpg',True),('09_ai_wear_185',D+'05_체형비교_185cm.jpg',True),('10_ai_detail',P+'04_디테일_매크로.jpg',True)]
S=1200
for name,path,ai in order:
    im=Image.open(path).convert('RGB'); im.thumbnail((S,S))
    bg=Image.new('RGB',(S,S),(244,244,244)); bg.paste(im,((S-im.width)//2,(S-im.height)//2))
    if ai:
        d=ImageDraw.Draw(bg); f=ImageFont.truetype(font,30); t='AI 연출 이미지 · 상태는 실물 사진 기준'
        w=d.textlength(t,font=f); d.rounded_rectangle((24,S-24-54,24+w+36,S-24),8,fill=(34,34,34)); d.text((42,S-24-46),t,font=f,fill=(255,255,255))
    bg.save(name+'.jpg','JPEG',quality=88)
    print(name, os.path.getsize(name+'.jpg')//1024,'KB')
