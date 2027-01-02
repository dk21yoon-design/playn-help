"""플레이앤 픽 '어디로 놀러 가지?' 숙소 자료 만들기. 저장소 맨 위에서: python3 tools/pickstay/build.py
verified.json(가격까지 확인한 제휴 숙소) + staypick/find/all.json(전국 목록) + 지역 제휴 링크 -> moim/stay/<여행지 번호>.json, jeju.json
verified 항목: a 지역, n 이름, p 가격, g 기준 인원, d 숙박일, c 무료취소 끝나는 날, f 특징, u 링크, i 사진, b 표시, y 종류, k 확인일, s 토요일 가격"""
import json,re
from collections import Counter
A=json.load(open('staypick/find/all.json'));sg,D=A['sg'],A['d'];J=json.load(open('moim/trip.json'));O=J['O'];V=json.load(open('tools/pickstay/verified.json'))
t=open('staypick/find/index.html').read();LNK,_=json.JSONDecoder().raw_decode(t[t.find('LNK=')+4:])
AG=json.load(open('tools/pickstay/agoda.json'))  # 아고다 지역 번호(링크프라이스 agoda 안내의 partnersearch 형식에 쓴다)
def dump(key,S,vs,ak):
    rows=[x for x in D if x[1] in S];m=Counter(x[7] for x in rows if str(x[7]) in LNK and LNK[str(x[7])][0]);L=[k for k,_ in m.most_common()]
    sdo=sg[next(iter(S))][0]
    regs=[[LNK[str(k)][0],LNK[str(k)][1].split(' ',1)[1] if ' ' in LNK[str(k)][1] else LNK[str(k)][1],m[k]] for k in L]
    d=[]
    for x in rows:
        g=sg[x[1]][1];place=' '.join(dict.fromkeys([g] if len(S)>1 else [])) ;dong=x[2] if x[2]!=g else ''
        d.append([x[0],(place+' '+dong).strip() or g,x[3],x[4]|(1024 if x[5]>=4 else 0),x[5] or 0,x[6] or 0,L.index(x[7]) if x[7] in L else 0])
    d.sort(key=lambda r:(-r[4],-r[5],r[0]))
    json.dump({'r':regs,'g':AG.get(ak,0),'c':vs,'d':d},open(f'moim/stay/{key}.json','w'),ensure_ascii=False,separators=(',',':'));return len(d)
used=set();mi={}
for n,d in enumerate(J['D']):
    o=O[d[0]];ct=re.sub('^(강원|경남|경북) ','',o[1])
    if d[3]:S=[i for i,g in enumerate(sg) if g==[o[0],d[3]]]
    else:S=[i for i,g in enumerate(sg) if g[0]==o[0] and g[1].startswith(ct+'시')] or [i for i,g in enumerate(sg) if g[0]==o[0] and g[1] not in('강화군','옹진군')]
    vs=[v for v in V if v['a'].split()[0]==o[0] and (o[0]==ct and '강화' not in v['a'] or ct in v['a'].split()[1:])]
    used|={v['u'] for v in vs};q=dump(n,S,vs,('강원 ' if o[0]=='강원' else '경남 ')+ct if ct=='고성' else ct);mi[n]=[q,len(vs)]
js=[v for v in V if v['a'].startswith('제주')];used|={v['u'] for v in js};mi['jeju']=[dump('jeju',[i for i,g in enumerate(sg) if g[0]=='제주'],js,'제주'),len(js)]
# 가장 싼 1인 가격은 화면에서 계산. 여기에는 곳 수만 둔다
json.dump(mi,open('moim/stay/index.json','w'),separators=(',',':'))
print('여행지',len(J['D']),'목록',sum(v[0] for v in mi.values()),'가격 확인',sum(v[1] for v in mi.values()),'확인 숙소 있는 여행지',sum(1 for v in mi.values() if v[1]),'빠진 링크',[v['n'] for v in V if v['u'] not in used])
# 놀거리: play.json(요금 확인한 곳, s g n k t a b u e x) + playlink.json(여행지별 투어·체험 제휴 링크) -> moim/stay/play.json. 거리는 trip.json의 차 시간
P=json.load(open('tools/pickstay/play.json'));PL=json.load(open('tools/pickstay/playlink.json'));on=[re.sub('^(강원|경남|경북) ','',o[1]) for o in O];near={}
for n,d in enumerate(J['D']):
    near[n]=sorted([[i,J['T'][on.index(p['g'])][n]] for i,p in enumerate(P) if p['g'] in on and J['T'][on.index(p['g'])][n]<=60],key=lambda x:x[1])
near['jeju']=[[i,0] for i,p in enumerate(P) if p['g']=='제주']
nm=[('강원 ' if O[d[0]][0]=='강원' else '경남 ')+'고성' if on[d[0]]=='고성' else on[d[0]] for d in J['D']]
lk={n:PL[x] for n,x in enumerate(nm) if x in PL};lk['jeju']=PL['제주']
json.dump({'p':[[p['n'],p['g'],p['k'],p['t'],p['a'],p['b'],p['u'],p['e'],p['x']] for p in P],'n':near,'l':lk},open('moim/stay/play.json','w'),ensure_ascii=False,separators=(',',':'))
print('놀거리',len(P),'가까운 놀거리 있는 여행지',sum(1 for x in near.values() if x),'링크',len(lk),'지역 못 찾음',[p['n'] for p in P if p['g'] not in on and p['g']!='제주'])
# 여행지 컨셉: 숙소 표시(곳 수 기준)와 놀거리(차 시간 기준, 값은 끝나는 날) -> moim/stay/tag.json
R={k:json.load(open(f'moim/stay/{k}.json'))['d'] for k in range(len(J['D']))}
def by(f,m):return {k:'' for k in R if sum(1 for r in R[k] if f(r))>=m}
def pl(kinds,mm):
    o={}
    for k in R:
        e=[P[i]['b'] or '9999' for i,m in near[k] if m<=mm and P[i]['k'] in kinds]
        if e:o[k]=max(e) if max(e)!='9999' else ''
    return o
tag=[[8,'스키장',pl(['스키장'],40)],[16,'눈썰매·겨울 축제',pl(['눈썰매','겨울 축제'],30)],[32,'워터파크',pl(['워터파크'],30)],[64,'수영장·풀빌라',by(lambda r:r[3]&8,2)],[128,'독채',by(lambda r:r[3]&128,3)],[256,'글램핑',by(lambda r:r[2]==6,3)],[512,'강아지랑',by(lambda r:r[3]&16,1)],[1024,'아이랑',by(lambda r:r[3]&32,2)],[2048,'숲속 휴양림',by(lambda r:r[2]==7,1)],[4096,'게스트하우스',by(lambda r:r[2]==4,5)]]
json.dump(tag,open('moim/stay/tag.json','w'),ensure_ascii=False,separators=(',',':'));print('컨셉',[(t[1],len(t[2])) for t in tag])
