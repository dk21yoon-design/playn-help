# 움직이는 카드뉴스·릴스 빌더 (2026-12-02 사장님 승인 스타일)

등불색 판(#FFB547) + 남색(#16133F) 굵은 테두리 카드 + 흰 형광펜 강조. 제목 Black Han Sans, 본문 Pretendard.
HTML·CSS 애니메이션을 프레임 단위로 찍어 영상으로 만든다. 게임 화면은 공식 Steam 트레일러 실제 영상만 쓴다.

## 실행
```
python3 tools/motion-card/build.py tools/motion-card/specs/calendar12.json /tmp/work            # 화면만
python3 tools/motion-card/build.py <spec> /tmp/work --voice <mNN.wav 폴더> --music <음악 파일>   # 사장님 목소리 + 음악
```
- 결과: `/tmp/work/out/` 에 `card_01.mp4 …`(카드뉴스 장별 6초), `card_preview.mp4`, `reel.mp4`
- 필요한 것: node `playwright`, `/usr/bin/google-chrome`, ffmpeg. 글꼴은 처음 실행할 때 npm에서 받는다
- 0.5초 이상 멈춘 화면이 있으면 종료 코드 2로 끝난다. 그 장면의 `ss`(트레일러 시작 초)를 옮겨 다시 만든다
- 출력 JSON `qa`(길이·LUFS·TP·video_kbps·builder_version)와 `src_share`(트레일러별 시간 비중), `warn`(한 원본 40% 초과·kbps 8000 미만·LUFS ±0.5 이탈)을 그대로 playn_reel_qa에 옮겨 적는다 (2026-12-06)
- 렌더 전 멈춤 사전 검사(type intro, 2026-12-13): 트레일러 원본에서 장면 구간 [ss, ss+장면 길이]에 1초 이상 멈춘 곳이 있으면 출력 JSON `pre_freeze`와 `warn`에 적는다. 렌더를 끝까지 기다리지 않고 ss를 고칠 수 있다
- spec `"auto_ss": true`: 사전 검사에 걸린 장면의 ss를 앞뒤 0.5초씩(최대 ±8초) 옮겨 멈춤 없고 같은 트레일러의 다른 장면과 안 겹치는 곳으로 자동 이동, `ss_moved`에 기록. 고른 순간이 바뀔 수 있으니 1fps 시트로 문구와 장면이 맞는지 본다
- spec `"kb_full": true`: 게임 화면 천천히 확대를 5초 고정 대신 장면 길이만큼(목소리로 5초 넘는 장면 끝이 멈추는 것 방지)
- 테스트(한강 편의점 트레일러, 멈춘 구간 2곳에 장면 배치): 옛 빌더·새 빌더 기본값 모두 멈춤 1건으로 실패(렌더 프레임 435장 중 434장 같음, PSNR 54.9dB) → auto_ss+kb_full 은 멈춤 0건
- spec `"enc": "vbr"`: 릴스 최종 영상을 VBR 9.5M(minrate 8.5M)로 만든다. 기본 CRF 17은 등불 판 화면에서 5Mbps 안팎이라 q_hd(8000 이상)에 못 미친다(R244 테스트 5,013k → vbr 9,839k). 데일리 릴스는 넣는 것을 권장 (2026-12-06)

## spec
- `type: "calendar"`: 한 달 묶음. 카드뉴스(4:5, 장당 6초) + 릴스(9:16)를 같이 만든다. `games[]`에 appid·movie·ss·날짜·칩·한 줄 설명
- `type: "intro"`: 게임 하나 소개 릴스(9:16). 게임 화면이 위 60%를 채우고 아래 판에 두 줄 문구. `scenes[]`에 ss·a·b
- 문구 안의 `^이렇게^` 감싼 부분에 형광펜이 그어진다. 한 장면에 한 군데만
- `subcrop: true`: 트레일러 아래쪽에 자막이 박혀 있을 때 아래 16%를 자른다. 위·아래 모두 박혀 있으면 ffmpeg crop 식 문자열(예: `"iw:ih*0.76:0:ih*0.08"`)을 넣는다. 장면마다 `appid`·`movie`·`subcrop` 을 따로 줄 수 있다(intro)
- `--voice` 를 주면 장면 길이가 `mNN.wav` 길이 + 0.35초로 정해진다(대본 줄 수 = 장면 수)

## 화면 규칙 (레퍼런스 실측에서 온 것)
- 글은 장면이 시작될 때 이미 떠 있다. 움직이는 건 그림과 형광펜뿐이다
- 강조색은 한 가지, 형광펜은 장면당 한 번
- 날짜 배지·STAGE 진행 칸·계정명은 모든 장에서 같은 자리
- 릴스 글자는 y 150~1640 안, 왼쪽 108px 여백
- 커버는 LOADOUT 틀(2026-12-05 사장님 확정): spec에 "cover": {"shot":스팀 스크린샷 번호,"cx":가운데x,"title":"DUMPSTER ^GANG^","sub":"한글 부제","bubble":"말풍선","l1":"아래 첫 줄","l2":"노란 상자 줄"} 를 넣으면 tools/thumb/playn_cover.py 로 cover.jpg를 만든다. 실제 게임 화면만(AI 금지)
- 커버(첫 장면)의 제목·핵심 글자는 y 300~1620 안. 프로필 그리드가 3:4라 위아래 240px씩 잘린다 (2026-12-03 R239 제목 잘림)
- 같은 내용을 카드뉴스와 릴스 2개로 내지 않는다. 기본은 릴스 하나만 발행 (2026-12-03 사장님). 카드뉴스는 spec에 "carousel": true를 넣을 때만 만든다
- 카드뉴스에는 목소리를 넣지 않는다. 목소리는 릴스에만 넣는다

## 재사용 기록
- spec 에 `"reel_id": "R241"` 을 넣고 `PLAYN_KEY`(또는 `PLAYN_TICKET`)를 환경변수로 주면, 멈춤 검사를 통과한 빌드의 트레일러 구간이 공용 기록(playn_clip_registry)에 남는다. key 는 `steam:<appid>:<movie>`
- 빌드 전 겹침 검사는 아직 없다. 같은 게임을 다시 쓸 때는 기록을 보고 `ss` 를 겹치지 않게 잡는다
- 시안·예시는 reel_id 를 넣지 않는다(기록 안 남김)

## 카드뉴스 발행
장별 mp4 를 올린 뒤 `playn_ig_queue` 에 kind='carousel', image_urls=[mp4 주소…], status='ready_v' 로 넣으면 `playn-vcarousel` 함수가 5분마다 처리한다(tools/edge/playn-vcarousel).
