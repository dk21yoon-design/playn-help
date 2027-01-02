import json,subprocess as S,os,sys,difflib,glob,re
q=sys.argv[1]
def run(c):
    r=S.run(c,shell=True,capture_output=True,text=True); assert r.returncode==0,r.stderr[-800:]; return r.stdout
CF=json.load(open('conf.json'))[q]; src=CF['ep']
N=lambda s:re.sub(r'[^가-힣A-Za-z0-9]','',re.sub('<[^>]+>','',s))
t=.08; L=[]; mixl=[]; os.makedirs(f'vo/{q}',exist_ok=True)
for i,ln in enumerate(CF['lines']):
    d0,n=ln.get('src',[src,i]); d0=glob.glob(f'vo/wx/ep{d0}_*')[0]; f=f'{d0}/m{n:02d}.wav'; o=f'vo/{q}/t{i:02d}.wav'
    w=[x for s in json.load(open(f[:-3]+'json'))['segments'] for x in s['words'] if 'start' in x]
    run(f"ffmpeg -v error -y -i {f} -af 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse' -ar 48000 -ac 1 {o}")
    d=float(run(f'ffprobe -v error -show_entries format=duration -of csv=p=0 {o}'))
    full=float(run(f'ffprobe -v error -show_entries format=duration -of csv=p=0 {f}'))
    sil=run(f"ffmpeg -i {f} -af silencedetect=n=-45dB:d=0.02 -f null - 2>&1 | grep silence_end | head -1"); m=re.search(r'silence_end: ([\d.]+)',sil); lead=float(m.group(1))-.02 if m and float(m.group(1))<1.2 else 0
    # 글자 단위 시각: 받아쓴 글자와 대본 글자를 맞춘다
    say=N(ln['tts']); hx=[];ht=[]
    for x in w:
        c=N(x['word'])
        for k,ch in enumerate(c): hx.append(ch); ht.append(x['start']+(x['end']-x['start'])*k/max(1,len(c))-lead)
    T=[None]*len(say)
    for a,b,n2 in difflib.SequenceMatcher(None,say,''.join(hx),autojunk=False).get_matching_blocks():
        for k in range(n2): T[a+k]=ht[b+k]
    T[0]=T[0] if T[0] is not None else 0; known=[(k,v) for k,v in enumerate(T) if v is not None]+[(len(say),d)]
    for (a,x),(b,y) in zip(known,known[1:]):
        for k in range(a,b): T[k]=x+(y-x)*(k-a)/(b-a)
    for key,v in ln.get('fix',{}).items():
        T[say.index(N(key))]=v-lead
    at=lambda key:max(0,T[say.index(N(key))])
    pos=0; cs=[]
    for c in ln['caps']:
        key,h=(c if isinstance(c,list) else (c,c)); p=say.index(N(key),pos); pos=p; cs.append(dict(s=round(t+max(0,T[p])-.03,3),h=h))
    cs[0]['s']=round(t-.03,3) if i else 0
    gap=ln.get('gap',.16)
    for j,c in enumerate(cs): c['e']=cs[j+1]['s'] if j+1<len(cs) else round(t+d+gap*.85+(.7 if i==len(CF['lines'])-1 else 0),3)
    L.append(dict(s=round(t,3),e=round(t+d,3),c=cs,k={k:round(t+at(v),3) for k,v in ln.get('k',{}).items()})); mixl.append((o,t)); t+=d+gap
END=round(L[-1]['e']+CF.get('tail',1.5),3)
json.dump(dict(lines=L,end=END,key=CF.get('key',''),phone=CF.get('phone',dict(src='ph_pc.png',w=780,h=4062,to=1))),open(f'tl_{q}.json','w'),ensure_ascii=False)
print(q,'길이',END)
for x in L: print(' ',x['s'],x['e'],[(c['s'],c['h']) for c in x['c']],x['k'])
if len(sys.argv)>2:
    inp=' '.join(f'-i {o}' for o,_ in mixl); n=len(mixl); fc=''.join(f'[{i}]adelay={int(a*1000)}:all=1[v{i}];' for i,(_,a) in enumerate(mixl))
    run(f"ffmpeg -v error -y {inp} -filter_complex \"{fc}{''.join(f'[v{i}]' for i in range(n))}amix={n}:normalize=0,apad,atrim=0:{END}[o]\" -map '[o]' -ar 48000 vo/{q}/narr.wav")
    def tone(nm,ex,d,af): run(f"ffmpeg -v error -y -f lavfi -i \"aevalsrc='{ex}':s=48000:d={d}\" -af '{af}' vo/{nm}.wav")
    if not os.path.exists('vo/wh.wav'):
        tone('pop','sin(2*PI*(420+900*t)*t)*exp(-t*26)*0.6',.18,'afade=t=out:st=0.1:d=0.08'); tone('thud','sin(2*PI*(110-120*t)*t)*exp(-t*13)*0.95',.4,'afade=t=out:st=0.3:d=0.1'); tone('ding','(sin(2*PI*1318*t)+0.6*sin(2*PI*1976*t))*exp(-t*7)*0.35',.7,'afade=t=out:st=0.5:d=0.2'); tone('tick','sin(2*PI*1900*t)*exp(-t*90)*0.4',.06,'anull'); tone('coin','(sin(2*PI*988*t)*lt(t,0.07)+sin(2*PI*1319*t)*gte(t,0.07))*exp(-t*8)*0.3',.5,'afade=t=out:st=0.35:d=0.15'); tone('bad','(sin(2*PI*220*t)*lt(t,0.16)+sin(2*PI*165*t)*gte(t,0.16))*exp(-t*3)*0.5',.5,'lowpass=f=1400,afade=t=out:st=0.35:d=0.15')
        run("ffmpeg -v error -y -f lavfi -i anoisesrc=d=0.5:c=pink:a=0.6 -af 'highpass=f=500,lowpass=f=5000,afade=t=in:d=0.25,afade=t=out:st=0.25:d=0.25' -ar 48000 vo/wh.wav")
    sl=[x['s'] for x in L]; ev=lambda e:eval(e,{},{'s':sl,'L':L,'E':END})
    sf=[]
    for nm,tm,v in CF['sfx']:
        for a in (ev(tm) if tm.startswith('[') else [ev(tm)]): sf.append((nm,a,v))
    inp=' '.join(f'-i vo/{n}.wav' for n,_,_ in sf); fc=''.join(f'[{i}]volume={v},adelay={int(max(0,a)*1000)}:all=1[v{i}];' for i,(_,a,v) in enumerate(sf))
    run(f"ffmpeg -v error -y {inp} -filter_complex \"{fc}{''.join(f'[v{i}]' for i in range(len(sf)))}amix={len(sf)}:normalize=0,apad,atrim=0:{END}[o]\" -map '[o]' -ar 48000 vo/{q}/sfx.wav")
    mf,ms=CF['music']
    run(f"ffmpeg -v error -y -ss {ms} -t {END} -i '{mf}' -i vo/{q}/narr.wav -i vo/{q}/sfx.wav -filter_complex \"[0]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-17,volume=0.62,afade=t=in:d=0.15,afade=t=out:st={END-1.4}:d=1.4[m];[1]asplit[n1][n2];[m][n1]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=260[md];[n2]volume=1.7,aformat=channel_layouts=stereo[n];[2]volume=0.55,aformat=channel_layouts=stereo[s];[md][n][s]amix=3:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=8,afade=t=out:st={END-.6}:d=0.6[o]\" -map '[o]' -ar 48000 vo/{q}/mix.wav")
    print(run(f"ffmpeg -i vo/{q}/mix.wav -af ebur128=peak=true -f null - 2>&1 | grep -E 'I:|Peak:' | tail -2"))
