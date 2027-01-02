# playn-help (playn.kr) 작업 기준

모든 AI(Claude·Gemini·Cursor·Codex)가 이 파일 하나를 기준으로 삼는다. 규칙을 바꿀 때는 이 파일만 고친다.
- `CLAUDE.md`: 이 파일을 불러오기만 한다 (Claude Code용)
- `.cursor/rules/playn-project.mdc`: Cursor 전용 안내만 둔다

## 프로젝트
- 플레이앤(Play N) 실내 이스포츠 아레나 & 루프탑 바베큐 공간 웹페이지 고도화 프로젝트
- 사이트 playn.kr · GitHub Pages 정적 배포 · 빌드 도구 없음
- 브랜드 표기는 Play N (N = AND). & 표기 쓰지 않는다
- 관제실은 `hq/index.html` 한 파일(CSS·JS 포함)

## 주요 기능
1. 무지연 대시보드
2. 하단 고정 스마트 견적 바
3. 듀얼 무드 스위처
4. 게이밍 기어 월 투표

## 역할 분담
- Gemini: 전체 UI/UX 기획, 코드 감사(리뷰). 기획안과 감사 의견을 내고 코드를 크게 직접 고치지 않는다
- Claude: 실제 컴포넌트 구현과 디버깅

## 작업 규칙
- 화면을 만들거나 고칠 때: `design-system/playn/MASTER.md`를 먼저 읽고 토큰·대비·체크리스트를 따른다. 세부 UX 규칙은 `tools/uiux-pro-max` 검색 도구(오프라인)로 찾는다.
- Supabase(bjrgtoyjrggxmdexnwib) 표·함수를 새로 만들 때: RLS 켜기, 공개 키(anon·authenticated)에서 security definer 함수 실행 권한 빼기(`revoke execute ... from public, anon, authenticated`), `set search_path = public, pg_temp`, 자주 거르는 열에 인덱스. 바꾼 뒤 advisor(security) 다시 확인.
- 페이지 문구·SEO: 제목 60자 안, 설명 80~150자, h1 하나, 이미지 alt, 예약 CTA는 첫 화면 + 끝. 한국어 문구는 AI 티 제거 규칙(번역투·AI 관용구·연결어미 쉼표 금지).
- 키·토큰은 코드·노트·채팅에 쓰지 않는다. 커밋 후 GitHub Pages 배포는 1~2분.
- 작업이 끝나면 옵시디언 `00_AI공유/HANDOFF.md`에 한 줄 남긴다.
- 일 잘하는 습관(서버 `work_standard` 13번): 만들기 전에 있는 것부터 찾기, 끝 기준 먼저 적기, 저장한 값은 다시 열어 확인, 결과물마다 통과/실패 표, 사장님 교정은 한 줄 규칙으로 남기기. 헷갈리는 ID는 옵시디언 `00_AI공유/플레이앤 ID 사전.md`.

## 일하는 방식 (2026-12-02)
- 시작 전에 옵시디언 `00_AI공유/최근 작업 방식.md` 와 서버 `playand_config.work_standard` 를 읽는다
- 로그인이 필요한 웹 화면은 핸들러스(웨일 "작업용")로 직접 확인한다. 사장님께 묻기 전에 볼 수 있는 것은 먼저 본다
- 서버는 Supabase 연결, PC 파일은 연결 폴더(`Documents\작업`), 노트는 볼트(`Documents\작업실`)
- 릴스·카드뉴스는 `tools/motion-card`, 파일 올리기는 3시간 티켓 + `tools/reelkit/upload.py`
- 핸들러스 브라우저 탭은 작업이 끝나면 내가 연 탭을 닫는다(chrome_close_tabs). 계속 열어 둘 탭: 네이버 예약 관리(partner.booking.naver.com/bizes/…, 자동막음 스크립트), 스페이스클라우드 호스트, 관제실 /hq, Suno 만들기 1개. 사장님이 보던 탭(활성 탭·유튜브 등)과 입력 중인 폼은 닫지 않는다
- 공개 발행·삭제·신청처럼 되돌릴 수 없는 일은 사장님 승인 뒤에 한다
- 발행은 API 먼저(서버 work_standard 16번): 인스타·스레드는 `sns_publish_queue`(함수 sns-publish), 유튜브는 서버·PC 업로드 스크립트. 핸들러스는 API 없는 곳(네이버 클립·블로그, 틱톡, 토큰 없는 계정)만
- 소재·사실 모으기는 파이어크롤 먼저(work_standard 18번): 대본 전에 공식 제품·보도자료 페이지에서 사진·가격·사양을 모으고 숫자는 출처 2곳, 편 폴더에 sources.md. 파이어크롤이 막히면 핸들러스
- 새 페이지·도구·서비스를 만들면 서버 표 `hq_outputs`에 slug로 한 줄 넣는다(관제실 "만든 것 모음"에 바로 뜸). 다음에 할 일이 남으면 `next_step`, 끝나면 null. 새 SNS 채널은 `hq-collect`·`hq-collect-yt`·`hq-posts` 목록, `hq_channel_overview`, `hq/index.html`의 BRANDS·CONN에 함께 넣는다 (2026-12-31)
- 스테이 예약·청소는 `/stay/admin/`(관제실 #stay), 서버 함수 `stay-clean`. 청소 화면·문자에는 사람 이름과 호칭을 쓰지 않는다
- 플레이앤 픽(`/moim/`)을 고쳐서 올리면 `moim/news.json` 맨 위에 한 줄 넣는다(첫 화면과 `/moim/news/`에 바로 뜸). 게시판 요청으로 만든 것은 `k:"want"`와 요청 받은 때 `r`을 적는다. 실제로 올린 시각만 쓴다. 검색용 도구 페이지(`/moim/midway·trip·last·pay·eat/`)는 `pick/index.html`의 `?v=`를 올릴 때 같이 올린다 (2027-01-02)
- 넣으면 답이 나오는 도구(계산기·찾기)는 플레이앤 픽(`moim/`) 안에 만들고 모든 채널의 댓글 DM·첫 댓글·유튜브 설명도 플레이앤 픽으로 안내한다. 맵시 도구는 `moim/style/<이름>/`, 옛 `mapc/`는 넘겨주기만 한다 (사장님 2027-01-02)
