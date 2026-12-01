# 릴스 구성 분석 도구
레퍼런스 릴스와 우리 릴스를 같은 자로 잰다: 길이, 컷 수·평균 컷 길이, 첫 3초 컷, 첫 목소리 시점, 말 비율, 말 속도(초당 글자), 멈춤, 음량, 첫 문장·마지막 문장, 12칸 장면 시트.
사용: `pip install yt-dlp faster-whisper soundfile` → mp4와 같은 이름의 16k wav 준비(`ffmpeg -i a.mp4 -vn -ac 1 -ar 16000 a.wav`) → `python3 analyze.py a.mp4 b.mp4` → an.json + *_sheet.jpg
