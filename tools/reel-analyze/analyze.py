import subprocess,json,sys,re,os
from faster_whisper import WhisperModel
m=WhisperModel("small",device="cpu",compute_type="int8")
def run(c): return subprocess.run(c,shell=True,capture_output=True,text=True)
out={}
for f in sys.argv[1:]:
    n=os.path.splitext(f)[0]
    p=json.loads(run(f'ffprobe -v error -show_entries format=duration:stream=codec_type,width,height,r_frame_rate -of json {f}').stdout)
    dur=float(p['format']['duration']); v=[s for s in p['streams'] if s['codec_type']=='video'][0]
    sc=run(f'ffmpeg -hide_banner -i {f} -vf "select=\'gt(scene,0.25)\',showinfo" -an -f null - 2>&1').stderr if False else run(f'ffmpeg -hide_banner -i {f} -vf "select=\'gt(scene,0.25)\',showinfo" -an -f null -').stderr
    cuts=[round(float(x),2) for x in re.findall(r'pts_time:([\d.]+)',sc)]
    fz=run(f'ffmpeg -hide_banner -i {f} -vf freezedetect=n=0.003:d=0.7 -an -f null -').stderr
    freezes=re.findall(r'freeze_duration: ([\d.]+)',fz)
    vol=run(f'ffmpeg -hide_banner -i {f} -af loudnorm=print_format=json -vn -f null -').stderr
    lufs=re.search(r'"input_i"\s*:\s*"([-\d.]+)"',vol)
    import soundfile as sf
    au,sr=sf.read(n+".wav",dtype="float32")
    segs,_=m.transcribe(au,language="ko",vad_filter=True)
    segs=[(round(s.start,1),round(s.end,1),s.text.strip()) for s in segs]
    chars=sum(len(t.replace(' ','')) for _,_,t in segs); speech=sum(e-s for s,e,_ in segs)
    out[n]=dict(dur=round(dur,1),size=f"{v['width']}x{v['height']}",cuts=len(cuts),avg_shot=round(dur/(len(cuts)+1),2),cuts_first3=[c for c in cuts if c<=3],cuts_first10=len([c for c in cuts if c<=10]),first_voice=segs[0][0] if segs else None,voice_ratio=round(speech/dur,2),chars_per_s=round(chars/max(speech,1),1),freeze_s=round(sum(map(float,freezes)),1),lufs=lufs.group(1) if lufs else None,first3=' / '.join(t for s,e,t in segs if s<6)[:160],last=segs[-1][2][:80] if segs else '',n_sent=len(segs))
    ts=[0.3,1,2,3,5]+[round(dur*k/8,1) for k in range(1,8)]
    for i,t in enumerate(ts): run(f'ffmpeg -y -hide_banner -loglevel error -ss {t} -i {f} -frames:v 1 -vf scale=270:-1 {n}_{i:02d}.jpg')
    run(f'ffmpeg -y -hide_banner -loglevel error -pattern_type glob -i "{n}_*.jpg" -vf tile=6x2 {n}_sheet.jpg'); 
    for i in range(len(ts)): os.remove(f'{n}_{i:02d}.jpg')
json.dump(out,open('an.json','w'),ensure_ascii=False,indent=1); print(json.dumps(out,ensure_ascii=False))
