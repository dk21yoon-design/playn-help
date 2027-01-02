import json,subprocess as S,os,shutil
TL=json.load(open('tl_free8.json'));L=TL['lines'];E=TL['end'];k=lambda i,n:L[i]['k'][n];s=[x['s']-.03 for x in L]
A='1496970_0';A1='1496970_1';N='3027820_0';SL='4799050_0';S1='4799050_1';S2='4799050_2';H='1407560_0'
# (시작, 영상, 원본 초)
C=[(0,A,12.3),(1.3,N,21.6),(s[1],S1,39.0),
 (s[2],A,20.3),(8.45,A,22.1),(k(2,'v')-.05,A,9.2),(k(2,'f')-.03,A1,35.2),
 (s[3],H,55.95-1.0),(12.55,H,45.2),(k(3,'b')-.05,H,6.2),(k(3,'d')-.05,H,49.9),
 (s[4],SL,9.95),(18.9,SL,6.4),(k(4,'b')-.05,SL,18.9),(k(4,'d')-.05,S2,54.0),
 (s[5],N,13.3),(24.0,N,47.2),(k(5,'b')-.05,N,49.2),(k(5,'d')-.05,N,55.3),
 (s[6],A,3.0),(28.95,N,5.3),(30.7,N,44.0),(s[7],S1,43.5),(34.05,N,51.2),(k(7,'d')-.03,A,28.0)]
C.sort();F=lambda t:round(t*30);NF=int(E*30);shutil.rmtree('b8',ignore_errors=True);os.makedirs('b8')
for i,(t,f,ss) in enumerate(C):
    a=F(t);b=F(C[i+1][0]) if i+1<len(C) else NF;n=b-a
    if n<=0: print('건너뜀',t);continue
    d=n/30;src=f'/tmp/w/mv/{f}.mp4'
    vf=(f"[0]fps=30,split[x][y];[x]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=34,eq=brightness=-.13:saturation=1.15[bg];"
        f"[y]scale=2700:-2,crop=w='2160/1.0':h=1518:x='(iw-ow)/2+{18 if i%2 else -18}*n/{n}*6':y=0,scale=1080:-2[fg];[bg][fg]overlay=0:460")
    r=S.run(f'ffmpeg -v error -y -ss {ss} -t {d+.2} -i {src} -filter_complex "{vf}" -frames:v {n} -start_number {a} -q:v 2 b8/%05d.jpg',shell=True,capture_output=True,text=True)
    got=len([x for x in os.listdir('b8') if a<=int(x[:5])<b]); print(i,round(t,2),f,ss,n,got,r.stderr[-200:])
json.dump(C,open('cuts8.json','w'))
