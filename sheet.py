import os, sys, glob, subprocess, json
from PIL import Image, ImageDraw
ep = sys.argv[1]; out = sys.argv[2]; os.makedirs(out, exist_ok=True)
FF = sys.argv[3]  # ffmpeg dir
src = os.path.join(ep, 'src')
def grid(paths, labels, cols, cw, name):
    ims = [Image.open(p).convert('RGB') for p in paths]
    ch = cw
    rows = (len(ims)+cols-1)//cols
    G = Image.new('RGB', (cols*cw, rows*ch), (30,30,30)); d = ImageDraw.Draw(G)
    for i,(im,l) in enumerate(zip(ims,labels)):
        im.thumbnail((cw,ch)); x=(i%cols)*cw; y=(i//cols)*ch
        G.paste(im,(x+(cw-im.width)//2,y+(ch-im.height)//2)); d.rectangle([x,y,x+90,y+22],fill=(0,0,0)); d.text((x+3,y+4),l,fill=(255,255,0))
    G.save(os.path.join(out,name), quality=80)
info = {}
for k in ['p1_neewer','p2_lymax','p3_yeelight','p4_mijia']:
    ps = sorted(glob.glob(os.path.join(src,k+'_i*.jpg')))
    info[k] = {os.path.basename(p): Image.open(p).size for p in ps}
    grid(ps, [os.path.basename(p)[-7:-4] for p in ps], 4, 300, k+'_imgs.jpg')
    v = os.path.join(src,k+'_v.mp4')
    pr = json.loads(subprocess.run([os.path.join(FF,'ffprobe'),'-v','error','-show_entries','format=duration:stream=width,height,r_frame_rate','-of','json',v],capture_output=True,text=True).stdout)
    info[k+'_v'] = pr
    dur = float(pr['format']['duration']); fd = os.path.join(out,'tmp_'+k); os.makedirs(fd,exist_ok=True)
    step = max(1.0, dur/24)
    subprocess.run([os.path.join(FF,'ffmpeg'),'-v','error','-y','-i',v,'-vf',f'fps=1/{step},scale=300:-1','-q:v','4',os.path.join(fd,'f%03d.jpg')])
    fs = sorted(glob.glob(os.path.join(fd,'f*.jpg')))
    grid(fs, [f'{i*step:.1f}s' for i in range(len(fs))], 6, 300, k+'_vid.jpg')
    for f in fs: os.remove(f)
    os.rmdir(fd)
json.dump(info, open(os.path.join(out,'info.json'),'w'), indent=1)
print('ok')
