#!/usr/bin/env python3
"""숙소 최저가 모음. 아고다·부킹닷컴 조회 결과(파이어크롤 일괄 작업 json)를 합쳐 moim/stay/price.json을 만든다.
쓰는 법: price.py <내려받은 파일> [저장할 곳]. 순서는 값만 보고 정한다(수수료 안 봄)"""
import json,sys,re,math,collections
B=__file__.rsplit('/',3)[0]
X=json.load(open(B+'/moim/trip.json'));O,D=X['O'],X['D'];AG=json.load(open(B+'/tools/pickstay/agoda.json'))
IX={O[d[0]][1]:k for k,d in enumerate(D)}|{'제주':'jeju'};CT={v:k for k,v in AG.items()}
EN={'Mungyeong':'문경','Boeun':'보은','Muju':'무주','Yangpyeong':'양평','Gapyeong':'가평','Sokcho':'속초','Gyeongju':'경주','Busan':'부산','Gangneung':'강릉','Jeju':'제주','Geoje':'거제','Samcheok':'삼척','Pohang':'포항','Gurye':'구례','Gochang':'고창','Boryeong':'보령','Asan':'아산','Yeongdeok':'영덕','Suncheon':'순천','Yeosu':'여수'}
STOP=set('hotel hotels resort pension guesthouse guest house hostel motel the and by stay spa amp condo residence si gun gangwon do korea branch kr sogco sokcho busan pusan gyeongju gyeongjusi gangneung gapyeong gapyung yangpyeong muju mungyeong boeun pool villa pulbilra pensyeon hotel_ hoteli jeom beach ocean view haeundae seomyeon gwangalli nampo songjeong central terminal branch station bulguksa seorak seolbong'.split())
STOP|={x.lower() for x in EN}|set('jirisan jiri geojedo daecheon onyang yeongildae aewol seogwipo mansion house city park view sky sea jangho gyeongpo gyeongpodae gangmun gangneungyeok dolsan stayhotel songdo jukdo hakdong okpo brown dot avenue h-avenue'.split())
# 직접 확인한 같은 숙소: 마이리얼트립 상품 이름 -> 아고다 번호, 부킹닷컴 주소
SAME={'호텔 골든데이지':(1279943,None),'한화리조트 거제 벨버디어':(6172983,None),'프래밀리 풀빌라 호텔':(None,'peuraemilri-pulbilra-amp'),'쏠비치 삼척':(2156813,None),'영일대 호텔 뷰':(35773820,None),'노블리온호텔':(47675905,'pohang-noblion'),'호텔지리산햇살':(14658777,'jirisanhaessal'),'웰파크 호텔 고창':(None,'welpakeu-gocang'),'호텔 우연플로라':(5182665,'wooyeon-flora'),'호텔 헤이븐':(4950234,'yeosu-haven')}
# 방 종류까지 같은 걸로 확인한 곳만 카드에서 마이리얼트립과 비교한다. 2027-01-02에 쏠비치·영일대 뷰·골든데이지를 보니 싼 값이 다른 방이었다
ROOM=set()
PAIR={a:b for a,b in SAME.values() if a and b}
# 아고다 영어 이름을 한글로 옮긴 표. 아고다가 영문으로만 주기 때문에 소리대로 적었다. 새로 나오면 여기에 더한다
KO=json.load(open(B+'/tools/pickstay/names.json'))
def find(o,key):
    if isinstance(o,dict):
        if key in o:return o
        o=list(o.values())
    if isinstance(o,list):
        for v in o:
            r=find(v,key)
            if r:return r
def tok(s):return {t for t in re.findall(r'[a-z0-9]{2,}',s.lower()) if t not in STOP}
def dist(a,b):return math.hypot((a[0]-b[0])*111000,(a[1]-b[1])*88000)
def same(a,b):
    """같은 숙소로 볼 조건: 150m 안이고, 고유한 이름 낱말이 겹치거나 붙여 쓴 이름이 들어 있음"""
    if a['i'] in PAIR:return PAIR[a['i']]==b['i']
    if b['i'] in PAIR.values() or dist(a['p'],b['p'])>150:return False
    x,y=tok(a['e']),tok(b['e']);f=re.sub('[^a-z0-9]','',a['e'].lower())
    if len(f)>8 and f in b['e'].replace('-',''):return True
    if any(len(t)>3 for t in x&y) or (x and x==y) or (x&y and dist(a['p'],b['p'])<30):return True
    return any(len(t)>4 and t in b['e'].replace('-','') for t in x)
G=collections.defaultdict(dict)
best={}
for J in [json.load(open(f)) for f in sys.argv[1].split(',')]:
    for r in J['rows']+J['ops']:
        a=find(r,'properties');b=None if a else find(r,'dest_type')
        if a and a.get('properties'):
            k=CT[a['city_id']];L=[dict(s='a',i=x['property_id'],n=x['name'],e=x['default_name'] or x['name'],w=round(x['price']['total_inclusive']),p=(x['latitude'],x['longitude']),q=x['review_score'],c=x['review_count'],f=x.get('free_cancellation_until')) for x in a['properties'] if x.get('price') and x['price'].get('total_inclusive') and x['is_available']]
            G[(k,a['check_in'],a['adults'])]['a']=L;best['at']=max(best.get('at',0),a['observed_at_ms'])
        elif b and 'results' in b:
            k=EN[b['query']];assert b['name_match'],b['query']
            L=[dict(s='b',i=x['page_name'],n=x['name'],e=x['page_name'],w=round((x['price_including_excluded_charges'] or x['price'])['amount']),p=(x['latitude'],x['longitude']),q=x['review_score'],c=x['review_count'],f=x['free_cancellation'],u=x.get('recommended_units'),city=x['city']) for x in b['results'] if x.get('price') and not x['is_sold_out'] and not x['is_closed']]
            G[(k,b['checkin'],b['adults'])]['b']=L
if __name__=='__main__':
    out={'at':best['at'],'p':{}}
    for (k,d,n),v in sorted(G.items()):
        o=O[D[IX[k]][0]] if k!='제주' else None;near=lambda x:not o or dist(x['p'],(o[3]/1000,o[2]/1000))<25000
        A,Bk=[x for x in v.get('a',[]) if near(x)],[x for x in v.get('b',[]) if near(x)];ok=lambda x:(x['q'] or 0)>=7 and (x['c'] or 0)>=10 and x['w']>=15000
        M=[];used=set()
        for a in sorted(A,key=lambda x:x['w']):
            m=sorted((x for x in Bk if x['i'] not in used and same(a,x)),key=lambda x:dist(a['p'],x['p']))[:1]
            if m:used.add(m[0]['i']);M.append([a,m[0]])
            else:M.append([a])
        M+=[[x] for x in Bk if x['i'] not in used];M=[sorted(m,key=lambda x:x['w']) for m in M if any(ok(x) for x in m)];M.sort(key=lambda m:m[0]['w'])
        R=[]
        for m in M[:12]:
            ko=next((x['n'] for x in m if re.search('[가-힣]',x['n'])),m[0]['n']);z=max(m,key=lambda x:x['c'] or 0)
            ko=ko if re.search('[가-힣]',ko) else next((KO[str(x['i'])] for x in m if str(x['i']) in KO),ko.strip())
            R.append([ko,[[x['s'],x['i'],x['w']] for x in m],z['q'],z['c']])
        out['p'][f'{IX[k]}|{d}|{n}']=R
        print(f"\n{k} {d} {n}명 아고다 {len(A)} 부킹 {len(Bk)} 겹침 {sum(len(m)>1 for m in M)}")
        for r in R[:6]:print('  ',r[0][:36],r[1],r[2],r[3])
        if '-v' in sys.argv:
            for m in M:
                if len(m)>1:print('   =',[(x['n'],x['w']) for x in m],round(dist(m[0]['p'],m[1]['p'])))
    W={(d,n,x['s'],x['i']):x['w'] for (k,d,n),v in G.items() for L in v.values() for x in L};out['m']={}
    for c in json.load(open(B+'/tools/pickstay/verified.json')):
        t=[[q,i,W[(c['d'],c['g'],q,i)]] for q,i in zip('ab',SAME.get(c['n'],(None,None))) if (c['d'],c['g'],q,i) in W]
        if t and c['n'] in ROOM:out['m'][c['u']]=sorted(t,key=lambda x:x[2])
    o=next((a for a in sys.argv[2:] if a.endswith('.json')),None)
    if o:json.dump(out,open(o,'w'),ensure_ascii=False,separators=(',',':'))
