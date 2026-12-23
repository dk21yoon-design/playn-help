# playn-nb-watch

네이버 예약 수집(웨일 사용자 스크립트)이 마지막으로 돈 뒤 몇 분 지났는지만 돌려준다 (`run_min`, `collect_min`). 예약·손님 정보는 내보내지 않는다.
PC 예약 작업 `PlaynNbWatchdog`(10분마다, `tools/naver-booking/watchdog-install.ps1`로 설치)가 읽고 12분 넘게 멈췄으면 웨일 Profile 1에 네이버 예약 관리 탭을 다시 연다. 한 번 멈춘 동안 최대 3번, 20분 간격.
