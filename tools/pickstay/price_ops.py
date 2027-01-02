#!/usr/bin/env python3
"""매주 일요일 최저가 새로 받기용 조회 목록. 인기 여행지 10곳, 다가오는 토요일 1박 2명, 아고다+부킹닷컴 = 20건(100크레딧)
출력한 ops를 firecrawl_batch_create에 넣고, 결과 json을 price.py로 합친다"""
import json,datetime as D
A=json.load(open(__file__.rsplit('/',1)[0]+'/agoda.json'));A['제주']=16901
C={'제주':'Jeju','부산':'Busan','경주':'Gyeongju','속초':'Sokcho','강릉':'Gangneung','여수':'Yeosu','가평':'Gapyeong','양평':'Yangpyeong','문경':'Mungyeong','무주':'Muju'}
t=(D.datetime.utcnow()+D.timedelta(hours=9)).date();d=t+D.timedelta((5-t.weekday())%7 or 7);e=d+D.timedelta(1);o=[]
for k,n in C.items():
    o.append(dict(op='alexandria',provider='agoda-com',tool='hotels/search',args=dict(city_id=A[k],check_in=str(d),nights=1,adults=2,currency='KRW',page_size=45)))
    o.append(dict(op='alexandria',provider='booking-com',tool='hotels/search',args=dict(query=n,country_code='kr',checkin=str(d),checkout=str(e),adults=2,currency='KRW',lang='ko',rows=50,sort='price',filters='review_score=70')))
print(json.dumps(o,ensure_ascii=False))
