#!/usr/bin/env python3
"""playn.kr 정적 페이지 생성기
- 지점 페이지: /hongdae/ /yeonnam/ /yeontral/  (BRANCHES 데이터)
- 매거진 글 페이지: /m/<id>/  (playn-posts API → 인스타 발행 글)
- sitemap.xml, robots.txt
실행: python3 tools/build.py   (GitHub Actions 에서 6시간마다 자동 실행)
"""
import html, json, os, re, urllib.request
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://playn.kr"
POSTS_API = "https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-posts"
HOST = "010-8339-5818"
E = html.escape

HEAD_COMMON = """<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#16133F">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&display=swap" rel="stylesheet">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin><link rel="stylesheet" href="/assets/pretendard.css">
<link rel="stylesheet" href="/assets/base.css">
<script src="/assets/pv.js" defer></script>"""

TOP = """<header class="top"><div class="wrap"><a class="logo" href="/"><img src="/assets/brand/logo/playn_logo.svg" alt="플레이앤 PlayN" style="height:1.15em;width:auto;display:block"></a>
<nav><a href="/#deals">공실특가</a><a href="/league/">리그</a><a href="/gear/">기어</a><a href="/plan/">파티 플래너</a><a href="/me/">내 N CREW</a><a href="/#crew" class="join">N CREW 가입</a></nav></div></header>"""

FOOT = f"""<footer><div class="wrap"><div class="row"><span>플레이앤 Play N</span><span>문의 <a href="tel:{HOST.replace('-','')}">{HOST}</a></span><span><a href="https://pf.kakao.com/_xoxhsuxj/chat" target="_blank" rel="noopener">카카오톡 채널 문의</a></span><span><a href="https://www.instagram.com/playn_no.1/" target="_blank" rel="noopener">@playn_no.1</a></span></div>
<div class="row" style="margin-top:8px"><a href="/hongdae/">홍대루프탑점</a><a href="/yeonnam/">연남루프탑점</a><a href="/yeontral/">연트럴파크점</a><a href="/privacy/">개인정보처리방침</a><a href="/#magazine">게임 매거진</a><a href="/for/military/">나라사랑 애국자 (군인)</a><a href="/for/worlds/">롤드컵 단체 관람</a><a href="/for/birthday/">생일 파티</a><a href="/for/club/">동아리·회사 내전</a></div><div class="row biz" style="margin-top:10px;font-size:12px;line-height:1.7;color:var(--dim)"><span>상호 플레이앤(PlayN)</span><span>대표 윤도권</span><span>사업자등록번호 231-20-01692 <a href="https://www.ftc.go.kr/bizCommPop.do?wrkr_no=2312001692" target="_blank" rel="noopener">사업자정보 확인</a></span><span>통신판매업신고 2022-서울마포-2992</span><span>주소 서울특별시 마포구 월드컵북로2길 31, 4층 (동교동)</span><span>전화 010-8339-5818</span><span>이메일 dk21yoon@gmail.com</span><span>호스팅 GitHub Pages</span></div></div></footer>"""

SMARTSTORE = {'43667': 'https://smartstore.naver.com/playn_/products/9434661597', '55750': 'https://smartstore.naver.com/playn_/products/9430485644', '72605': 'https://smartstore.naver.com/playn_/products/12071850850'}

# ───────────────────────── 지점 데이터 (스페이스클라우드 공간 소개·시설 안내, 노션 안내문 기준 · 2026-10-03)
BRANCHES = [
  dict(
    slug="hongdae", code="hongdae", name="홍대루프탑점", sc="43667",
    tagline="홍대입구역 1번 출구 가까운 4층 단독 루프탑",
    addr="서울 마포구 동교동 158-19 몽달건물 4층", addr_hint="몽달 출입문 왼쪽 유리문으로 들어와서 4층",
    lat=37.55673863, lng=126.92235563, floor="4층 단독 · 엘리베이터 없음", cap="최대 16명", area="66㎡",
    rating=4.91, reviews_n=172,
    pcs=["게이밍 PC 5대, 전 좌석 더블모니터 (2024년 3월 업그레이드)", "27인치 QHD 165Hz 모니터 · 라이젠 5800X · RTX 3070 · RAM 16GB · SSD 1TB", "전동 모션데스크와 모니터암으로 높이·각도 조절", "KT 1기가 인터넷"],
    gear=[("마우스", "로지텍 G PRO X SUPERLIGHT 무선, G403·G703 무선, 레이저 데스에더 화이트, 바이퍼 미니, 제닉스 GX AIR 무선"),
          ("헤드셋", "레이저 바라쿠다 X, 젠하이저 GSP 670 무선, 하이퍼X 클라우드2 무선, 젠하이저 게임제로, 커세어 무선")],
    play=["PS5 (듀얼센스 2개) · UFC4, FIFA, 폴가이즈, 철권", "닌텐도 스위치 (조이콘 4개) · 마리오파티, 마리오카트, 1-2 Switch, 오버쿡", "75인치 TV · 넷플릭스·유튜브·디즈니+·스포츠 채널", "노래방 마이크 2개 (시간 제한 없음)", "보드게임 15종 이상 · 루미큐브, 아발론, 스플렌더, 클루, 뱅, 할리갈리 등", "루프탑 바베큐·불멍 화로대 (최대 16명)"],
    amen="에어컨 3대 · 온수 · 전자레인지 · 에어프라이어 · 대형 냉장고 · 실내 화장실(비데) · 일회용품·술잔 구비",
    minors="미성년자는 출입할 수 없어요. 부모님과 함께 오는 경우만 가능하고, 부모님이 퇴실할 때 같이 퇴실해요.",
    reviews=[("Sno**", "2026.08", "시설도 깨끗하고 컴퓨터도 웬만한 pc방정도로 좋아서 정말 즐겁게 놀고갑니다!"),
             ("임**", "2026.07", "보드게임 종류가 정말 다양해서 시간 가는 줄 모르고 놀았습니다"),
             ("chays**", "2026.08", "실내에 PC부터 닌텐도, TV, 다양한 보드게임이 갖춰져 있어서 부족함 없이 알차게 놀다 갑니다!")],
  ),
  dict(
    slug="yeonnam", code="yeonnam", name="연남루프탑점", sc="55750",
    tagline="홍대입구역 3번 출구 1분, 3층 단독 루프탑",
    addr="서울 마포구 동교동 147-6 꼬꼬순이건물 3층", addr_hint="꼬꼬순이 2층 계단으로 올라와서 3층",
    lat=37.55890269, lng=126.92607798, floor="3층 단독 · 엘리베이터 없음", cap="최대 16명", area="66㎡",
    rating=4.90, reviews_n=99,
    pcs=["게이밍 PC 5대, 더블모니터 (메인 모니터 선택 가능)", "27인치 QHD 165Hz + 27인치 FHD 240Hz · 라이젠 7500F · RTX 4070 · RAM 32GB · SSD 2TB", "전동 모션데스크", "기업용 1기가 광랜"],
    gear=[("마우스", "레이저 데스에더 V3 프로 (페이커 에디션), 지슈라, 콘퓨어 프로, 오로치 V2, 타이탄 GX AIR 등 전체 무선"),
          ("키보드", "닌자87 PRO 5대 (백축·녹축·황축·적축 등) 전체 무선, 타건 후 골라서 사용"),
          ("헤드셋", "커세어 HS80, 스틸시리즈 아크티스 9, 오디지 펜로즈, 젠하이저 GSP 670, 아수스 ROG 센츄리온")],
    play=["플레이스테이션·닌텐도 (조이스틱 각 4개, 철권 조이스틱 2개)", "대형 빔프로젝터 노래방 · 유튜브·넷플릭스", "노래방 마이크 스피커 2개 (시간 제한 없음)", "보드게임 · 시퀀스, 라스베가스, 클루, 사보타지, 달무티, 스플렌더, 뱅, 젝스님트 등", "루프탑 바베큐·불멍 화로대 (최대 16명)"],
    amen="방마다 냉난방기 · 단독 실내 화장실 · 일회용품 구비",
    minors="미성년자는 출입할 수 없어요. 부모님과 함께 오는 경우만 가능하고, 부모님이 퇴실할 때 같이 퇴실해요.",
    reviews=[("승*", "2026.09", "컴퓨터 사양도 좋고 친구들이랑 추억 쌓기 너무 좋은 곳입니다!!"),
             ("seunghun", "2026.09", "공간이 넓고 좋아요 컴퓨터 서능도 좋고 깔끔해요 밖에 테라스에서 멍 때리기 좋아요"),
             ("짠짜리", "2026.10", "정말 재밌게 잘놀았어요. 서울에서 이렇게 노는것도 재밌네요")],
  ),
  dict(
    slug="yeontral", code="yeontral", name="연트럴파크점", sc="72605",
    tagline="연트럴파크 옆, 5인 최적화 5층 게이밍 룸",
    addr="서울 마포구 연남동 260-28 계림빌딩 5층", addr_hint="1층 유키모찌 연남점, 2층 유언비어가 있는 건물 맨 위층",
    lat=37.56129859, lng=126.92445428, floor="5층 · 엘리베이터 없음", cap="최대 7명 (5명 최적)", area="23㎡",
    rating=4.85, reviews_n=13,
    pcs=["게이밍 PC 5대, 더블모니터", "24인치 FHD 320Hz + 34인치 QHD 165Hz · 라이젠 9600X / i7-13700K · RTX 5070 / 4070 · RAM 32GB · SSD 1TB", "높낮이 조절 테이블 + 180도 눕는 좌식 의자", "기업용 1기가 광랜"],
    gear=[("마우스", "벡시·잠자리·샤크·로지텍·레이저·제닉스 8K 마우스 11종, 유·무선 선택"),
          ("키보드", "8K 지원·래피드 트리거·자석축 키보드 8종, 타건 후 선택"),
          ("헤드셋", "로지텍·젠하이저·레이저 무선 헤드셋 5종")],
    play=["노래방 마이크 스피커 2개", "빔프로젝터 (사용법은 호스트에게 문의)", "루프탑 바베큐 (장작·숯·장갑·집게·불판 무제한, 인당 1만원)"],
    amen="냉난방기·선풍기 · 실내 소변기 + 2층 전용 화장실 · 일회용품·음료 구비",
    minors="미성년자는 부모님 연락처로 동의를 확인한 뒤 이용할 수 있어요. 음주·흡연은 엄격히 금지되고 적발 시 바로 퇴실이에요.",
    reviews=[("soso", "2026.09", "방과 컴터 관리가 잘되있어요, 인터넷도 빨라서 게임을 까는데 지장이 없어서 좋았어요"),
             ("리어맬릭스", "2026.09", "컴퓨터가 성능이 좋고 기본적인 음료나 일회용품 구비가 되어있어서 너무 편하게 이용하고 왔습니다"),
             ("노**", "2026.08", "컴퓨터 사양 좋고 장비도 좋았습니다. 게임 좋아하시는 분들 추천합니다")],
  ),
]
for b in BRANCHES:
    b["sc_url"] = f"https://www.spacecloud.kr/space/{b['sc']}"
    b["ss_url"] = SMARTSTORE[b["sc"]]
    b["map_url"] = f"https://map.naver.com/p/search/{urllib.request.quote('게임파티룸 플레이앤 ' + b['name'].replace('점',''))}"
    b["route_url"] = (f"http://map.naver.com/index.nhn?elng={b['lng']}&elat={b['lat']}&etext="
                      + urllib.request.quote('게임파티룸 플레이앤 ' + b['name']) + "&menu=route&pathType=1")


PACKAGES = [("주간", "11:00 ~ 17:30", "6시간 30분"), ("야간", "19:00 ~ 다음 날 09:30", "14시간 30분"), ("통대관", "12:00 ~ 다음 날 10:00", "22시간")]
RULES = [
    "보증금 20만원은 입실 전에 입금하고 체크인 링크에 이체 캡처를 올리면 입실 비밀번호가 나와요. 퇴실 1~2일 뒤 돌려드려요 (기본 쓰레기봉투 4,000원 차감)",
    "기본 정리(설거지·분리수거·장비 원위치)가 안 돼 있으면 보증금에서 청소비가 차감돼요",
    "실내 흡연·전자담배 금지, 흡연은 루프탑 테라스에서만",
    "CCTV는 화장실 외 전 구역에 있어요. 가리거나 끄면 보증금을 돌려드리지 않아요",
    "장비 파손·분실은 구매가로 청구돼요",
    "반려동물은 함께 올 수 없어요",
    "바베큐 후에는 불씨를 끄고 사진을 보내주세요",
]
REFUND = "이용 8일 전까지 취소하면 100% 환불되고, 7일 전부터는 환불이 어려워요. (스페이스클라우드는 결제 후 2시간 안에 취소하면 100% 환불)"

BR_CSS = """
.pcalc{margin-top:20px;background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:18px}
.pcalc h3{font-size:18px}
.pc-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin-top:12px}
.pc-row label{font-size:13px;font-weight:700;color:var(--mute);display:flex;flex-direction:column;gap:4px}
.pc-row input,.pc-row select{width:100%;min-width:0;font:inherit;font-size:16px;color:var(--ink);background:rgba(255,255,255,.05);border:1px solid var(--line);border-radius:10px;padding:10px}
.pc-row .pc-bbq{flex-direction:row;align-items:center;gap:8px;font-size:15px;color:var(--ink)}
.pc-row .pc-bbq input{width:20px;height:20px}
.pc-out{margin-top:14px;font-size:17px;line-height:1.7}
.pc-out .tier{font-size:12px;font-weight:800;background:rgba(255,181,71,.15);color:var(--lamp);padding:2px 8px;border-radius:6px;margin-right:6px}
.pc-out .per b{color:var(--lamp);font-size:22px}
.pc-out small{color:var(--dim)}

.bh{padding:26px 0 8px}
.bh h1{font-size:clamp(34px,7vw,60px)}
.bh h1 .kw{display:block;font-family:inherit;font-size:clamp(14px,2.2vw,17px);font-weight:800;letter-spacing:0;color:var(--lamp);margin-bottom:6px}
.bh .tag{color:var(--mute);font-size:17px;margin-top:8px}
.facts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.facts span{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:7px 11px;font-size:14px}
.facts .star{color:var(--lamp);font-weight:800}
.shots{display:flex;gap:10px;margin-top:18px;overflow-x:auto;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding-bottom:4px}
.shots::-webkit-scrollbar{display:none}
.shots img{flex:none;height:clamp(180px,46vw,360px);width:auto;border-radius:var(--r-md);border:1px solid var(--line);scroll-snap-align:start;background:var(--panel)}
.gal{position:relative}.gal .nav{position:absolute;top:calc(50% + 7px);transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:rgba(22,19,63,.82);color:#fff;font-size:24px;line-height:1;cursor:pointer;display:grid;place-items:center;z-index:2}.gal .nav:hover{background:var(--lamp);color:#1B1640}.gal .nav:focus-visible{outline:3px solid var(--lamp);outline-offset:2px}.gal .nav[disabled]{opacity:0;pointer-events:none}.gal .prev{left:8px}.gal .next{right:8px}
.gal .cnt{position:absolute;right:10px;bottom:14px;background:rgba(22,19,63,.82);color:#fff;font-size:13px;font-weight:700;padding:4px 10px;border-radius:999px;pointer-events:none}
.shots.drag{cursor:grabbing;scroll-snap-type:none}.shots.drag img{pointer-events:none}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.cta .btn{flex:1 1 180px}
.spec{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}
@media(max-width:720px){.spec{grid-template-columns:1fr}}
.card{background:var(--panel);border-radius:var(--r-md);padding:18px}
.card h3{font-size:18px;margin-bottom:8px}
.card ul{list-style:none}
.card li{padding:7px 0;border-top:1px solid var(--line);font-size:15px}
.card li:first-child{border-top:0}
.card dl{display:grid;grid-template-columns:72px 1fr;gap:8px 12px;font-size:15px}
.card dt{color:var(--lamp);font-weight:700}
.rv{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:18px}
@media(max-width:820px){.rv{grid-template-columns:1fr}}
.rv blockquote{background:var(--deep);border:1px solid var(--line);border-radius:var(--r-md);padding:16px;font-size:15px}
.rv cite{display:block;font-style:normal;color:var(--dim);font-size:13px;margin-top:10px}
.price{width:100%;min-width:560px;border-collapse:collapse;margin-top:16px;font-size:15px;font-variant-numeric:tabular-nums}
.price th,.price td{padding:11px 8px;border-bottom:1px solid var(--line);text-align:right}
.price th:first-child,.price td:first-child{text-align:left}
.price thead th{color:var(--mute);font-weight:600;font-size:13px}
.price td:first-child{font-weight:800}
.note{color:var(--dim);font-size:13.5px;margin-top:8px}
.rules{list-style:none;margin-top:14px}
.rules li{padding:10px 0 10px 26px;border-top:1px solid var(--line);position:relative;font-size:15px}
.rules li::before{content:"";position:absolute;left:4px;top:19px;width:8px;height:8px;border-radius:2px;background:var(--lamp)}
.map{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
"""

def won(n): return f"{n:,}원" if n else "-"

def ld_business(b):
    return {
        "@context": "https://schema.org", "@type": "EntertainmentBusiness",
        "name": f"게임파티룸 플레이앤 {b['name']}", "alternateName": f"Play N {b['name']}",
        "url": f"{SITE}/{b['slug']}/", "telephone": "+82-10-8339-5818",
        "address": {"@type": "PostalAddress", "streetAddress": b["addr"].replace("서울 마포구 ", ""), "addressLocality": "마포구", "addressRegion": "서울", "addressCountry": "KR"},
        "geo": {"@type": "GeoCoordinates", "latitude": b["lat"], "longitude": b["lng"]},
        "openingHours": "Mo-Su 00:00-24:00", "priceRange": "₩100,000~",
        "aggregateRating": {"@type": "AggregateRating", "ratingValue": b["rating"], "reviewCount": b["reviews_n"], "bestRating": 5},
        "sameAs": ["https://www.instagram.com/playn_no.1/", "https://pf.kakao.com/_xoxhsuxj", b["sc_url"], b["ss_url"]], "image": f"{SITE}/assets/og.png",
    }

# 2026-11-26 지점 사진: 스페이스클라우드 지점별 공간 사진을 assets/spots/<지점>/ 에 정리했고, 목록·순서·alt는 manifest.json 한 곳에서 관리한다.
# 지점 사이에 사진을 섞지 않는다. 사진을 바꿀 때는 파일과 manifest.json만 고친다.
def load_photos():
    try:
        with open(os.path.join(ROOT, "assets", "spots", "manifest.json"), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}
PHOTOS = load_photos()

def branch_shots(b):
    ph = PHOTOS.get(b["slug"], [])
    if not ph: return ""
    imgs = ""
    for i, p in enumerate(ph):
        lazy = "" if i == 0 else ' loading="lazy"'
        imgs += f'<img src="/assets/spots/{b["slug"]}/{p["file"]}" alt="{E(p["alt"])}" width="{p["w"]}" height="{p["h"]}"{lazy} decoding="async">'
    name = E(b["name"])
    js = ("<script>(function(){const g=document.currentScript.previousElementSibling,s=g.querySelector('.shots'),im=[...s.children],pv=g.querySelector('.prev'),nx=g.querySelector('.next'),c=g.querySelector('.cnt');"
          "const cur=()=>{let k=0,b=1e9;im.forEach((m,i)=>{const d=Math.abs(m.offsetLeft-s.offsetLeft-s.scrollLeft);if(d<b){b=d;k=i}});return k};"
          "const up=()=>{const k=cur(),end=s.scrollLeft+s.clientWidth>=s.scrollWidth-4;pv.disabled=s.scrollLeft<4;nx.disabled=end;c.textContent=(end?im.length:k+1)+' / '+im.length};"
          "const to=k=>{k=Math.max(0,Math.min(im.length-1,k));s.scrollTo({left:im[k].offsetLeft-s.offsetLeft,behavior:'smooth'})};const go=d=>{const k=Math.max(0,Math.min(im.length-1,cur()+d));s.scrollTo({left:im[k].offsetLeft-s.offsetLeft,behavior:'smooth'})};"
          "pv.onclick=()=>go(-1);nx.onclick=()=>go(1);s.addEventListener('scroll',()=>requestAnimationFrame(up),{passive:true});addEventListener('resize',up);"
          "s.tabIndex=0;s.onkeydown=e=>{if(e.key==='ArrowRight'){e.preventDefault();go(1)}if(e.key==='ArrowLeft'){e.preventDefault();go(-1)}};"
          "let x0=null,l0=0,mv=0,k0=0;s.onpointerdown=e=>{if(e.pointerType!=='mouse')return;x0=e.clientX;l0=s.scrollLeft;mv=0;k0=cur();s.setPointerCapture(e.pointerId)};"
          "s.onpointermove=e=>{if(x0===null)return;mv=e.clientX-x0;if(Math.abs(mv)>4)s.classList.add('drag');s.scrollLeft=l0-mv};"
          "s.onpointerup=s.onpointercancel=()=>{if(x0===null)return;x0=null;s.classList.remove('drag');if(Math.abs(mv)>40)to(k0+(mv<0?1:-1));else if(Math.abs(mv)>4)go(0)};"
          "im.forEach(m=>m.addEventListener('load',up));up()})()</script>")
    return (f'<div class="gal"><div class="shots" role="group" aria-label="{name} 공간 사진">{imgs}</div>'
            f'<button class="nav prev" type="button" aria-label="이전 사진">‹</button><button class="nav next" type="button" aria-label="다음 사진">›</button>'
            f'<span class="cnt" aria-hidden="true">1 / {len(ph)}</span></div>{js}')

SEO_KW = {"hongdae": "홍대 게임파티룸", "yeonnam": "연남동 게임파티룸", "yeontral": "연트럴파크 게임파티룸"}  # 2026-12-05 SEO: 지점마다 다른 검색어
SEO_SUB = {"hongdae": "홍대입구역 루프탑 바베큐", "yeonnam": "홍대입구역 3번 출구 루프탑", "yeontral": "연남동 루프탑 바베큐"}

def branch_page(b, prices):
    kw = SEO_KW.get(b["slug"], "홍대 게임파티룸"); sub = SEO_SUB.get(b["slug"], "루프탑 바베큐")
    p = prices.get(b["name"], {})
    rows = ""
    for key, (nm, tm, du) in zip(["day", "night", "full"], PACKAGES):
        g = p.get(key, {})
        rows += f"<tr><td>{nm}<br><small style='color:var(--dim);font-weight:500;white-space:nowrap'>{tm.replace(' ~ 다음 날 ','~익일 ').replace(' ~ ','~')}</small></td><td>{won(g.get('A'))}</td><td>{won(g.get('B'))}</td><td>{won(g.get('C'))}</td><td>{won(g.get('D'))}</td></tr>"
    gear = "".join(f"<dt>{E(k)}</dt><dd>{E(v)}</dd>" for k, v in b["gear"])
    reviews = "".join(f"<blockquote>“{E(t)}”<cite>{E(n)} · {d} · 스페이스클라우드 후기</cite></blockquote>" for n, d, t in b["reviews"])
    desc = f"게임파티룸 플레이앤 {b['name']} · {b['tagline']}. 게이밍 PC 5대와 프로 무선 기어, 루프탑 바베큐. 평점 {b['rating']:.2f} (후기 {b['reviews_n']}개)."
    return f"""<!doctype html>
<html lang="ko"><head>
{HEAD_COMMON}
<title>{kw} 플레이앤 {b['name']} | {sub}</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{SITE}/{b['slug']}/">
<meta property="og:type" content="website"><meta property="og:url" content="{SITE}/{b['slug']}/">
<meta property="og:title" content="{kw} 플레이앤 {b['name']}"><meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{SITE}/assets/og.png">
<script type="application/ld+json">{json.dumps(ld_business(b), ensure_ascii=False)}</script>
<style>{BR_CSS}</style>
</head><body>
{TOP}
<main class="wrap">
  <div class="crumb"><a href="/">플레이앤</a> / {b['name']}</div>
  <section class="bh">
    <h1 class="disp"><span class="kw">{kw} 플레이앤</span>{b['name']}</h1>
    <p class="tag">{E(b['tagline'])}</p>
    <div class="facts"><span class="star">★ {b['rating']:.2f} · 후기 {b['reviews_n']}개</span><span>{b['cap']}</span><span>{b['floor']}</span><span>{b['area']}</span><span>24시간 운영</span></div>
    {branch_shots(b)}
    <div class="cta">
      <a class="btn pink" href="/me/?b={b['code']}#book">홈페이지로 예약 · N CREW 할인</a>
      <a class="btn lamp" href="{b['ss_url']}" target="_blank" rel="noopener">네이버로 예약</a>
      <a class="btn lamp" href="{b['sc_url']}" target="_blank" rel="noopener">스페이스클라우드로 예약</a>
      <a class="btn ghost" href="/?branch={b['name']}#deals">이번 주 빈자리 특가</a>
      <a class="btn ghost" href="https://pf.kakao.com/_xoxhsuxj/chat" target="_blank" rel="noopener">카톡 문의</a>
      <a class="btn ghost" href="tel:{HOST.replace('-','')}">전화 문의</a>
    </div>
  </section>

  <section class="s"><h2 class="disp">게이밍 장비</h2><p class="sub">프로게이머가 실제로 쓰는 장비를 진열장에서 골라 써볼 수 있어요.</p>
    <div class="spec">
      <div class="card"><h3>PC · 모니터</h3><ul>{''.join(f'<li>{E(x)}</li>' for x in b['pcs'])}</ul></div>
      <div class="card"><h3>기어</h3><dl>{gear}</dl></div>
    </div>
  </section>

  <section class="s"><h2 class="disp">같이 놀 거리</h2>
    <div class="spec"><div class="card"><ul>{''.join(f'<li>{E(x)}</li>' for x in b['play'])}</ul></div>
    <div class="card"><h3>편의 시설</h3><p style="font-size:15px">{E(b['amen'])}</p><p class="note">배달 음식·주류 반입 가능 · 주차는 없어요 (모두의주차장 앱 추천)</p></div></div>
  </section>

  <section class="s"><h2 class="disp">이용 후기</h2><p class="sub">스페이스클라우드 평점 {b['rating']:.2f}, 후기 {b['reviews_n']}개 중 최근 후기예요.</p>
    <div class="rv">{reviews}</div>
    <p class="note"><a href="{b['sc_url']}" target="_blank" rel="noopener">후기 전체 보기</a></p>
  </section>

  <section class="s"><h2 class="disp">요금</h2><p class="sub">패키지 요금이에요. 보증금 20만원은 별도이고 퇴실 후 돌려드려요.</p>
    <div style="overflow-x:auto"><table class="price"><thead><tr><th>패키지</th><th>평일</th><th>금요일·<br>공휴일 전날</th><th>토요일·<br>연휴 중</th><th>일요일·<br>공휴일 당일</th></tr></thead><tbody>{rows}</tbody></table></div>
    <p class="note">표가 잘리면 옆으로 밀어보세요 · 5명까지 기본, 6번째 사람부터 1명당 2만원 · 바베큐 1인 1만원 · N CREW 멤버는 빈 날짜를 특가로 신청할 수 있어요.</p>
    <div class="pcalc"><h3>우리 몇 명이면 1인 얼마?</h3>
      <div class="pc-row"><label>날짜<input type="date" id="pcD"></label><label>패키지<select id="pcK"><option value="night">야간 19:00~익일 09:30</option><option value="day">주간 11:00~17:30</option><option value="full">통대관 12:00~익일 10:00</option></select></label><label>인원<input type="number" id="pcN" min="1" max="{7 if b['slug'] == 'yeontral' else 16}" value="{5 if b['slug'] == 'yeontral' else 6}" inputmode="numeric"></label><label class="pc-bbq"><input type="checkbox" id="pcB"> 바베큐</label></div>
      <div class="pc-out" id="pcO" aria-live="polite">요금을 불러오는 중이에요</div>
      <a class="btn pink" href="/me/?b={b['code']}#book" style="margin-top:12px">이 날짜 홈페이지로 예약 →</a>
    </div>
  </section>
<script>(function(){{const BRN="{b['name']}",$=i=>document.getElementById(i),ymd=d=>d.toISOString().slice(0,10),add=(s,n)=>ymd(new Date(new Date(s+"T00:00:00Z").getTime()+n*864e5));let M=null;
const TN={{A:"평일",B:"금요일·공휴일 전날",C:"토요일·연휴 중",D:"일요일·공휴일 당일"}};
function tier(d){{if((M.force_c||[]).includes(d.slice(5)))return"C";const off=x=>(M.holidays||[]).includes(x)||[0,6].includes(new Date(x+"T00:00:00Z").getUTCDay());const a=off(d),b=off(add(d,1));return!a&&!b?"A":!a&&b?"B":a&&b?"C":"D"}}
function calc(){{if(!M)return;const d=$("pcD").value,k=$("pcK").value,n=Math.max(1,Math.min(BRN==="연트럴파크점"?7:16,+$("pcN").value||1)),o=$("pcO");if(+$("pcN").value>n)$("pcN").value=n;if(!d){{o.textContent="날짜를 골라주세요";return}}
const t=tier(d),base=M.prices?.[BRN]?.[k]?.[t];if(!base){{o.textContent="요금은 010-8339-5818로 문의해 주세요";return}}
const extra=Math.max(0,n-5)*20000,bbq=$("pcB").checked?n*10000:0,tot=base+extra+bbq,per=Math.ceil(tot/n/100)*100;
o.innerHTML=`<span class="tier">${{TN[t]}} 요금</span> 총 <b>${{tot.toLocaleString()}}원</b><br><span class="per">${{n}}명이면 1인 <b>${{per.toLocaleString()}}원</b></span><br><small>기본 ${{base.toLocaleString()}}원${{extra?` + 인원 추가 ${{extra.toLocaleString()}}원`:""}}${{bbq?` + 바베큐 ${{bbq.toLocaleString()}}원`:""}} · 보증금 별도(퇴실 후 환급)</small>`}}
const t0=new Date(Date.now()+9*36e5);$("pcD").value=ymd(t0);$("pcD").min=ymd(t0);["pcD","pcK","pcN","pcB"].forEach(i=>$(i).addEventListener("input",calc));
fetch("{POSTS_API}?meta=1").then(r=>r.json()).then(j=>{{M=j;calc()}}).catch(()=>{{$("pcO").textContent="요금표를 참고해 주세요"}})}})();</script>

  <section class="s"><h2 class="disp">이용 규칙</h2>
    <ul class="rules"><li>{E(b['minors'])}</li>{''.join(f'<li>{E(x)}</li>' for x in RULES)}<li>{E(REFUND)}</li></ul>
    <p class="note">자세한 이용 방법은 예약 후 받는 안내문에 있어요. 궁금한 건 <a href="/help/?b={b['code']}">AI 상담사</a>에게 바로 물어보세요.</p>
  </section>

  <section class="s"><h2 class="disp">오시는 길</h2>
    <p style="margin-top:10px;font-size:17px;font-weight:700">{E(b['addr'])}</p><p class="sub">{E(b['addr_hint'])}</p>
    <div class="map"><a class="btn lamp" href="{b['route_url']}" target="_blank" rel="noopener">네이버 지도 길찾기</a><a class="btn ghost" href="{b['map_url']}" target="_blank" rel="noopener">지도에서 보기</a></div>
  </section>
</main>
{FOOT}
<a class="fab" href="/help/?b={b['code']}"><i></i>AI 상담사</a>
<script src="/assets/events.js" defer></script>
<script src="/assets/tonight.js" defer></script>
</body></html>"""

# ───────────────────────── 매거진 글 페이지
POST_CSS = """
.pv{max-width:640px;margin:0 auto;padding:0 16px}
.pv .ser{color:var(--lamp);font-weight:800;font-size:14px;margin-top:22px}
.pv .hook{color:var(--mute);font-size:16px;margin-top:8px}
.pv h1{font-size:clamp(26px,5.5vw,38px);line-height:1.25;margin-top:6px}
.pv .date{color:var(--dim);font-size:13.5px;margin-top:6px}
.pv .media{margin:20px -16px 0;background:#000}
.pv video{display:block;width:100%;max-height:78vh}
.pv .cards{display:flex;overflow-x:auto;scroll-snap-type:x mandatory}
.pv .cards img{flex:none;width:100%;scroll-snap-align:center;display:block}
.pv .txt{white-space:pre-wrap;font-size:16.5px;line-height:1.8;margin-top:22px}
.pv .tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:16px}
.pv .tags span{font-size:13px;background:var(--panel);color:var(--mute);padding:4px 10px;border-radius:999px}
.pv .acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.more{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}
.more a{text-decoration:none;font-size:14px;font-weight:700}
.more img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:10px;display:block;margin-bottom:6px;background:var(--panel)}
"""

EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿⬀-⯿️‍]+")
def clean_txt(s): return re.sub(r"\s+", " ", EMOJI.sub(" ", s or "")).strip()
def strip_labels(s):
    """2026-12-23 SEO: 제작용 꼬리표를 손님이 보는 제목에서 뺀다. '(게임 이름 DM)' '(투표형 카드뉴스)' '(빌드ID …)', 앞의 'C '·'WM12 '"""
    if "카드뉴스)" in s: s = re.sub(r"^C\s+", "", s)
    s = re.sub(r"^WM\d+\s+", "", s)
    return re.sub(r"\s*\((?:게임 이름 DM|[^()]*카드뉴스|빌드ID[^()]*)\)", "", s).strip()
def seo_title(p, full=False):
    """2026-12-05 SEO: 인스타 캡션(친구 태그·이모지) 대신 시리즈 제목에서 검색용 제목을 만든다. 게임 이름을 앞에, 60자 안."""
    s = strip_labels(clean_txt(re.sub(r"^(\s*\[[^\]]*\]\s*)+", "", p["series"] or ""))) or clean_txt(p["headline"])
    if ", " in s and (p["series"] or "").startswith("[데일리]"):  # 게임 소개 편만 '게임 이름 — 설명' 순서로
        lead, name = s.rsplit(", ", 1)
        if 2 <= len(name) <= 45: s = f"{name} — {lead}"
    return s if full or len(s) <= 46 else s[:45].rstrip(" ,·—(") + "…"
def seo_desc(p):
    t = clean_txt(p["text"])
    return t[:147].rstrip() + ("…" if len(t) > 147 else "")

def post_page(p, cats, related):
    cat = next((c["name"] for c in cats if c["id"] == p["cat"]), "")
    title = seo_title(p)
    hook = clean_txt(p["headline"])
    desc = seo_desc(p)
    if p["video"]:
        media = f'<video src="{E(p["video"])}" poster="{E(p["cover"] or "")}" controls playsinline preload="metadata"></video>'
    else:
        media = '<div class="cards">' + "".join(f'<img src="{E(u)}" alt="{E(seo_title(p, True))} {i+1}번째 카드" loading="{"eager" if i==0 else "lazy"}">' for i, u in enumerate(p["images"])) + "</div>"
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": title[:110], "datePublished": p["date"], "image": [p["cover"]] if p["cover"] else [],
          "author": {"@type": "Organization", "name": "플레이앤 Play N"}, "publisher": {"@type": "Organization", "name": "플레이앤 Play N"}, "mainEntityOfPage": f"{SITE}/m/{p['id']}/"}
    rel = "".join(f'<a href="/m/{r["id"]}/"><img src="{E(r["cover"] or "")}" alt="{E(seo_title(r))} 표지" loading="lazy">{E(seo_title(r)[:40])}</a>' for r in related)
    return f"""<!doctype html>
<html lang="ko"><head>
{HEAD_COMMON}
<title>{E(title)} | 플레이앤 게임 매거진</title>
<meta name="description" content="{E(desc)}">
<link rel="canonical" href="{SITE}/m/{p['id']}/">
<meta property="og:type" content="article"><meta property="og:url" content="{SITE}/m/{p['id']}/">
<meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{E(p['cover'] or SITE + '/assets/og.png')}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<style>{POST_CSS}</style>
</head><body>
{TOP}
<main class="pv">
  <div class="crumb"><a href="/">플레이앤</a> / <a href="/#magazine">게임 매거진</a> / {E(cat)}</div>
  <div class="ser">{E(cat)}</div>
  <h1 class="disp">{E(seo_title(p, True))}</h1>
  {f'<p class="hook">{E(hook)}</p>' if hook and hook != title else ''}
  <div class="date">{p['date'].replace('-', '.')}</div>
  <div class="media">{media}</div>
  <div class="txt">{E(p['text'])}</div>
  <div class="tags">{''.join(f'<span>#{E(t)}</span>' for t in p['tags'])}</div>
  <div class="acts"><a class="btn pink" href="{E(p['insta'] or 'https://www.instagram.com/playn_no.1/')}" target="_blank" rel="noopener">인스타그램에서 보기</a><a class="btn ghost" href="/#magazine">매거진 목록</a></div>
  <section class="s"><h2 class="disp" style="font-size:22px">같은 주제 글</h2><div class="more">{rel}</div></section>
  <section class="s"><h2 class="disp" style="font-size:22px">친구들이랑 직접 해보고 싶다면</h2><p class="sub">게이밍 PC 5대와 프로 기어가 있는 홍대·연남 게임파티룸이에요.</p>
    <div class="acts"><a class="btn lamp" href="/?mood=arena">오늘 밤 1인 요금 보기</a><a class="btn ghost" href="/?mood=arena#deals">이번 주 빈자리 보기</a></div>
    <div class="acts"><a class="btn ghost" href="/hongdae/">홍대 게임파티룸 홍대루프탑점</a><a class="btn ghost" href="/yeonnam/">연남동 게임파티룸 연남루프탑점</a><a class="btn ghost" href="/yeontral/">연트럴파크 게임파티룸</a></div></section>
</main>
{FOOT}
</body></html>"""


# ───────────────────────── 목적별 페이지 (/for/…)
FOR_PAGES = [
  dict(slug="military", title="자랑스러운 국군장병 여러분, 감사합니다", kicker="국군장병 감사 이벤트",
       desc="휴가·외박 나온 장병을 위한 홍대·연남 게임파티룸. 온라인 군인 인증하면 첫 예약 5만원 할인, 조기입실·늦은퇴실 2시간권, 올 때마다 음료 2병.",
       lead="생각보다 많은 장병분들이 휴가 때 플레이앤을 찾아주세요. 고마운 마음을 담아 할인에 2시간을 더 얹었어요. 프로 장비 PC 5대, 루프탑 바베큐, 노래방까지 동기들이랑 한 공간에서.",
       perks=[("1. N CREW 가입 (30초)","playn.kr에서 이름·번호만 남기면 끝이에요."),
              ("2. 사진 한 장으로 온라인 인증","내 N CREW에서 4자리 인증 코드를 받아 종이에 적고, 밀리패스 화면(친구 폰으로 촬영)이나 군 신분증 옆에 두고 함께 찍어 올려주세요. 군번은 가려도 돼요."),
              ("3. 확인되면 배지 + 5만원 할인권 + 2시간권","AI가 바로 확인해요. 확인되면 '나라사랑 애국자' 배지, 첫 예약 5만원 할인권, 국군장병 감사 2시간권이 바로 들어오고, 애매하면 호스트가 하루 안에 확인해요. 사진은 확인 후 자동 삭제."),
              ("조기입실 또는 늦은퇴실 2시간","둘 중 하나를 골라 2시간 더 이용해요. 예약이 잡히면 내 N CREW 쿠폰에서 '예약에 쓰기'를 누르세요. 앞뒤 예약을 바로 확인해서 확정돼요. 앞뒤 예약 때문에 시간을 못 늘리는 날엔 바베큐 무료 패키지로 바꿔드려요."),
              ("조건: 같이 온 인원 모두 N CREW 가입","2시간권은 이용 인원 전원이 N CREW에 가입하면 쓸 수 있어요. 가입한 친구들도 다음부터 홈페이지 예약 할인을 받아요."),
              ("방문마다 음료·물 2병","전역일까지 올 때마다 1.5L 음료와 물 중 2병, 섞어서 골라도 돼요. 네이버·스페이스클라우드 예약이어도 받을 수 있어요.")],
       picks=["5명이면 연트럴파크점(5인 최적), 6명 이상이면 홍대·연남루프탑점", "복귀 전날 밤이면 야간 패키지(19:00~다음 날 09:30) + 늦은퇴실 2시간"],
       note="5만원 할인은 1인 1회 · 할인은 playn.kr 홈페이지 예약에서만, 한 예약에 가장 큰 할인 1개 · 2시간권은 1인 1회, 이용 인원 전원 N CREW 가입 시 사용 · 조기입실·늦은퇴실이 어려우면 바베큐 무료 패키지로 변경 · 인증 정보가 사실과 다르면 할인 금액을 청구하고 혜택이 취소될 수 있어요."),
  dict(slug="worlds", title="롤드컵, 새벽에 혼자 보지 말고", kicker="롤드컵 2026 단체 관람",
       desc="롤드컵 2026 새벽 경기를 친구들과 큰 화면으로. 홍대·연남 게임파티룸 플레이앤 야간 패키지로 저녁엔 내전 한 판, 새벽엔 다 같이 응원하고 아침 9시 30분에 퇴실해요.",
       lead="올해 롤드컵은 미국에서 열려서 한국은 새벽~아침 경기가 많아요. 야간 패키지면 저녁에 들어와서 내전 한 판, 새벽엔 다 같이 응원, 아침에 퇴실.",
       perks=[("큰 화면으로 같이 응원","홍대루프탑점 75인치 TV, 연남루프탑점 대형 빔프로젝터"),
              ("경기 전엔 우리끼리 내전","PC 5대로 5인 내전이나 자유랭크 연승전"),
              ("밤새 먹고 마시기","배달·주류 반입 가능, 루프탑 바베큐 1인 1만원")],
       picks=["주요 일정: 10/16 개막 · 10/24~11/1 스위스 스테이지 · 11/4~7 8강 · 11/8~9 4강 · 11/15 결승 (한국 시간 기준, 대회 공식 일정 확인)", "추천: 야간 패키지 19:00~다음 날 09:30"],
       note="경기 일정은 대회 사정에 따라 바뀔 수 있어요. 자세한 정리는 매거진 '롤드컵 2026 관람 가이드'에 있어요. 리그 오브 레전드와 롤드컵은 Riot Games의 상표이며, 플레이앤은 Riot Games와 관련이 없어요."),
  dict(slug="yearend", title="올해 송년회, 술집 말고 우리끼리", kicker="연말 송년회·망년회", seo="홍대 송년회 장소 · 게임하고 고기 굽는 연말 파티룸 플레이앤",
       desc="홍대 송년회·망년회 장소 찾는다면 플레이앤. 최대 16명 단독 루프탑에서 게임 대회, 노래방, 루프탑 바베큐까지. 배달 음식과 주류도 가져올 수 있어요.",
       lead="술집에서 소리 지르며 대화하는 송년회 대신 우리끼리 한 층을 통째로 써요. 저녁엔 팀 나눠 게임 대회, 이긴 팀은 루프탑에서 쉬고 진 팀은 고기 굽기. 밤새 노래방까지.",
       perks=[("최대 16명 단독 공간","홍대·연남루프탑점은 한 층 전체 + 루프탑을 우리 팀만 써요"),
              ("송년회 게임 대회","PC 5대로 롤·발로란트 팀 대항전, TV·콘솔·보드게임으로 쉬는 팀도 심심하지 않아요"),
              ("먹고 마시기 자유","배달·주류 반입 가능, 일회용품·술잔 구비, 루프탑 바베큐 1인 1만원")],
       picks=["회사·동아리 송년회는 저녁부터 다음 날 아침까지 야간 패키지(19:00~다음 날 09:30)", "하루 종일이면 통대관(12:00~다음 날 10:00)",
              "12/24·25·31과 1/1은 성수기 요금이 적용돼요 · 연말 금·토 밤은 빨리 차요"],
       note="6번째 사람부터 1명당 2만원 · 보증금 별도 · 단체 문의 010-8339-5818 (문자 환영)", cta=("송년회 날짜 잡기", "/book/")),
  dict(slug="birthday", title="생일은 게임하고 고기 굽고 노래까지", kicker="생일·기념일 파티", seo="홍대 생일파티 장소 · 게임하고 고기 굽는 파티룸 플레이앤",
       desc="홍대 생일파티 장소 찾는다면 플레이앤. 게이밍 PC, 노래방, 보드게임, 루프탑 바베큐까지 최대 16명이 단독으로 써요. 배달 음식과 주류도 가져올 수 있어요.",
       lead="파티룸은 많은데 할 게 없어서 금방 지루해지죠. 플레이앤은 PC 게임, 콘솔, 노래방, 보드게임, 루프탑 바베큐를 돌아가며 하다 보면 시간이 모자라요.",
       perks=[("최대 16명","홍대·연남루프탑점 단독층 루프탑"),
              ("할 게 끝이 없는 공간","PC 5대 · PS·스위치 · 노래방(시간 제한 없음) · 보드게임"),
              ("음식은 자유롭게","배달·주류 반입 가능, 일회용품·술잔 구비, 루프탑 바베큐")],
       picks=["하루 종일 놀려면 통대관(12:00~다음 날 10:00)", "6번째 사람부터 1명당 2만원 · 보증금 20만원 별도"],
       note="파티 소품 사용 기준은 예약 후 호스트에게 확인해 주세요."),
  dict(slug="club", title="동아리·과·회사 내전은 여기서", kicker="단체 내전·팀빌딩", seo="홍대 동아리 내전·회사 팀빌딩 장소 · 게임파티룸 플레이앤",
       desc="롤·발로란트 동아리 내전, 과 MT, 회사 팀빌딩까지. 프로 장비 PC 5대와 루프탑이 있는 홍대 게임파티룸 플레이앤. 내전 뒤에는 루프탑 바베큐로 뒤풀이까지 한 번에 해요.",
       lead="5대5 내전은 PC방보다 한 공간에서 하는 게 열 배 재밌어요. 지는 팀이 고기 굽기, 이긴 팀은 루프탑에서 쉬기.",
       perks=[("팀 교대 내전","PC 5대로 한 팀씩 교대 · 나머지는 TV·노래방·보드게임"),
              ("리그 기록까지","5인 자유랭크 연승 기록은 플레이앤 리그 순위에 올라가요"),
              ("뒤풀이까지 한 번에","루프탑 바베큐 · 배달·주류 반입 가능 · 최대 16명")],
       picks=["10명 이상이면 홍대·연남루프탑점", "동아리·학생회 협찬이나 정기 대관은 호스트에게 문의해 주세요"],
       note="단체 예약·정기 이용 문의: 010-8339-5818 (문자 환영)"),
]
FOR_CSS = """
.fh{padding:30px 0 6px}.fh .k{color:var(--lamp);font-weight:800;font-size:14px}
.fh h1{font-size:clamp(34px,7.5vw,62px);margin-top:6px}.fh p{color:var(--mute);font-size:17px;margin-top:12px;max-width:36em}
.pk3{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:18px}
@media(max-width:820px){.pk3{grid-template-columns:1fr}}
.pk3 div{background:var(--panel);border-radius:var(--r-md);padding:18px;border-top:3px solid var(--brand)}
.pk3 b{display:block;font-size:18px}.pk3 span{color:var(--mute);font-size:15px;display:block;margin-top:6px}
.lst{list-style:none;margin-top:14px}.lst li{padding:11px 0 11px 22px;border-top:1px solid var(--line);position:relative}
.lst li::before{content:"";position:absolute;left:2px;top:20px;width:8px;height:8px;border-radius:2px;background:var(--lamp)}
.cta{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}.note{color:var(--dim);font-size:13.5px;margin-top:12px}
"""

def for_page(f):
    perks = "".join(f"<div><b>{E(a)}</b><span>{E(b)}</span></div>" for a, b in f["perks"])
    picks = "".join(f"<li>{E(x)}</li>" for x in f["picks"])
    return f"""<!doctype html>
<html lang="ko"><head>
{HEAD_COMMON}
<title>{E(f.get('seo') or (f['title'] + ' | 플레이앤 ' + f['kicker']))}</title>
<meta name="description" content="{E(f['desc'])}">
<link rel="canonical" href="{SITE}/for/{f['slug']}/">
<meta property="og:title" content="{E(f['title'])}"><meta property="og:description" content="{E(f['desc'])}"><meta property="og:image" content="{SITE}/assets/og.png"><meta property="og:url" content="{SITE}/for/{f['slug']}/">
<script type="application/ld+json">{json.dumps({"@context": "https://schema.org", "@type": "WebPage", "name": f["title"], "description": f["desc"], "url": f"{SITE}/for/{f['slug']}/", "isPartOf": {"@type": "WebSite", "name": "플레이앤 Play N", "url": SITE + "/"}, "about": {"@type": "EntertainmentBusiness", "name": "게임파티룸 플레이앤", "url": SITE + "/"}}, ensure_ascii=False)}</script>
<style>{FOR_CSS}</style>
</head><body>
{TOP}
<main class="wrap">
  <div class="crumb"><a href="/">플레이앤</a> / {E(f['kicker'])}</div>
  <section class="fh"><span class="k">{E(f['kicker'])}</span><h1 class="disp">{E(f['title'])}</h1><p>{E(f['lead'])}</p>
    <div class="cta">{f'<a class="btn pink" href="{f["cta"][1]}">{E(f["cta"][0])}</a>' if f.get("cta") else ""}<a class="btn lamp" href="/#deals">이번 주 빈자리 보기</a><a class="btn ghost" href="/plan/">우리 인원에 맞는 지점 찾기</a></div></section>
  <section class="s"><div class="pk3">{perks}</div></section>
  <section class="s"><h2 class="disp">이렇게 고르세요</h2><ul class="lst">{picks}</ul><p class="note">{E(f['note'])}</p>
    <div class="cta"><a class="btn pink" href="/#crew">N CREW 가입하고 특가 받기</a><a class="btn ghost" href="tel:{HOST.replace('-','')}">전화 문의</a></div></section>
  <section class="s"><h2 class="disp" style="font-size:22px">지점 둘러보기</h2><div class="cta"><a class="btn ghost" href="/hongdae/">홍대루프탑점</a><a class="btn ghost" href="/yeonnam/">연남루프탑점</a><a class="btn ghost" href="/yeontral/">연트럴파크점</a></div></section>
</main>
{FOOT}
<a class="fab" href="/help/"><i></i>AI 상담사</a>
</body></html>"""


# ───────────────────────── 매거진 목록 (/m/)
def mag_index(data):
    cats = data["categories"]; posts = sorted(data["posts"], key=lambda x: (x["date"] or "", x["id"]), reverse=True)
    cname = {c["id"]: c["name"] for c in cats}
    tabs = '<button class="on" data-c="all">전체</button>' + "".join(f'<button data-c="{E(str(c["id"]))}">{E(c["name"])}</button>' for c in cats if any(p["cat"] == c["id"] for p in posts))
    items = "".join(f'<a class="mi" href="/m/{p["id"]}/" data-c="{E(str(p["cat"]))}"><img src="{E(p["cover"] or "/assets/og.png")}" alt="{E(seo_title(p))} 표지" loading="lazy"><span class="mc">{E(cname.get(p["cat"], ""))}</span><b>{E(seo_title(p))}</b><small>{E(p["date"] or "")}</small></a>' for p in posts)
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "플레이앤 게임 매거진", "url": f"{SITE}/m/",
          "hasPart": [{"@type": "Article", "headline": seo_title(p), "url": f"{SITE}/m/{p['id']}/"} for p in posts[:30]]}
    return f"""<!doctype html>
<html lang="ko"><head>
{HEAD_COMMON}
<title>플레이앤 게임 매거진 | 친구랑 할 게임·신작·세일·롤드컵</title>
<meta name="description" content="친구랑 할 협동 게임, 무료·세일 게임, 신작, 롤드컵 소식을 매일 정리해요. 홍대 게임파티룸 플레이앤이 만드는 게임 매거진 ({len(posts)}개 글).">
<link rel="canonical" href="{SITE}/m/">
<meta property="og:type" content="website"><meta property="og:url" content="{SITE}/m/"><meta property="og:title" content="플레이앤 게임 매거진"><meta property="og:image" content="{SITE}/assets/og.png">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
<style>
.mh{{padding:26px 0 8px}}.mh h1{{font-size:clamp(32px,7vw,54px)}}.mh p{{color:var(--mute);margin-top:8px}}
.mt{{display:flex;gap:8px;overflow-x:auto;padding:14px 0;scrollbar-width:none}}.mt button{{flex:none;font:inherit;font-weight:700;font-size:14px;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:8px 14px;cursor:pointer}}.mt button.on{{background:var(--lamp);color:#1B1640;border-color:var(--lamp)}}
.mg{{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;margin-top:8px}}
.mi{{text-decoration:none;color:var(--ink);display:flex;flex-direction:column;gap:6px}}.mi img{{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:14px;background:var(--panel)}}
.mi .mc{{font-size:12px;font-weight:800;color:var(--lamp)}}.mi b{{font-size:15.5px;line-height:1.4}}.mi small{{color:var(--dim);font-size:12.5px}}
@media(max-width:600px){{.mg{{grid-template-columns:1fr 1fr;gap:12px}}.mi b{{font-size:14px}}}}
</style>
</head><body>
{TOP}
<main class="wrap">
  <section class="mh"><h1 class="disp">게임 매거진</h1><p>친구랑 할 게임, 무료·세일, 신작, 롤드컵 소식을 매일 정리해요.</p></section>
  <div class="mt" id="mt">{tabs}</div>
  <div class="mg" id="mg">{items}</div>
</main>
{FOOT}
<script>document.querySelectorAll("#mt button").forEach(b=>b.onclick=()=>{{document.querySelectorAll("#mt button").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll("#mg .mi").forEach(a=>a.hidden=b.dataset.c!=="all"&&a.dataset.c!==b.dataset.c)}})</script>
<a class="fab" href="/help/"><i></i>AI 상담사</a>
</body></html>"""

def main():
    def get(url):
        with urllib.request.urlopen(url, timeout=30) as r: return json.load(r)
    meta = get(POSTS_API + "?meta=1")
    data = get(POSTS_API)
    urls = [(f"{SITE}/", "daily", "1.0")]
    for b in BRANCHES:
        d = os.path.join(ROOT, b["slug"]); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w").write(branch_page(b, meta["prices"]))
        urls.append((f"{SITE}/{b['slug']}/", "weekly", "0.9"))
    urls += [(f"{SITE}/book/", "weekly", "0.9"), (f"{SITE}/gear/", "weekly", "0.8"), (f"{SITE}/plan/", "monthly", "0.8"), (f"{SITE}/league/", "daily", "0.8"),
             (f"{SITE}/reviews/", "daily", "0.8"), (f"{SITE}/worlds/", "monthly", "0.3"), (f"{SITE}/m/", "daily", "0.8")]  # 2026-12-05: /meet/ 는 noindex라 사이트맵에서 뺌, 롤드컵은 대회 끝나 우선순위 낮춤
    for f in FOR_PAGES:
        d = os.path.join(ROOT, "for", f["slug"]); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w").write(for_page(f))
        urls.append((f"{SITE}/for/{f['slug']}/", "monthly", "0.7"))
    mdir = os.path.join(ROOT, "m"); os.makedirs(mdir, exist_ok=True)
    keep = set()
    for p in data["posts"]:
        related = [r for r in data["posts"] if r["cat"] == p["cat"] and r["id"] != p["id"]][:3]
        d = os.path.join(mdir, str(p["id"])); os.makedirs(d, exist_ok=True); keep.add(str(p["id"]))
        open(os.path.join(d, "index.html"), "w").write(post_page(p, data["categories"], related))
        urls.append((f"{SITE}/m/{p['id']}/", "monthly", "0.6"))
    open(os.path.join(mdir, "index.html"), "w").write(mag_index(data))
    for old in os.listdir(mdir):  # 숨김 처리된 글 페이지 정리
        if old not in keep and old.isdigit():
            for f in os.listdir(os.path.join(mdir, old)): os.remove(os.path.join(mdir, old, f))
            os.rmdir(os.path.join(mdir, old))
    today = date.today().isoformat()
    sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(
        f"  <url><loc>{u}</loc><lastmod>{today}</lastmod><changefreq>{c}</changefreq><priority>{pr}</priority></url>\n" for u, c, pr in urls) + "</urlset>\n"
    open(os.path.join(ROOT, "sitemap.xml"), "w").write(sm)
    open(os.path.join(ROOT, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nDisallow: /admin.html\n\nSitemap: {SITE}/sitemap.xml\n")
    print(f"branches {len(BRANCHES)}, posts {len(keep)}, urls {len(urls)}")

if __name__ == "__main__":
    main()
