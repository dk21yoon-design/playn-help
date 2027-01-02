# 3D 도구형 릴스 (R320~R322), 트레일러 묶음 릴스 (R319)
- `lib.js`: 캐릭터·모니터·휴대폰·자막·마무리 화면 공통. 편마다 `<편>.js`만 새로 쓴다
- `conf.json`: 대본·자막 끊는 자리·효과음·음악. `python3 mk.py <편> a` 가 낱말 시각에 맞춰 tl_<편>.json 과 vo/<편>/mix.wav 를 만든다
- 미리보기 `prev.py <편> 초,초,…`, 렌더 `rend.py <편> 0 2` 와 `rend.py <편> 1 2` 동시에, 커버 `cov.py`
- 필요한 것(저장소에 없음): three.module.js, Pretendard otf 3개, whisperx 결과(vo/wx), 음악(bgm), 휴대폰 화면 캡처(ph_*.png). 작업 폴더에서 `python3 -m http.server 8097`
- 숫자가 들어간 줄은 whisper 시각이 어긋난다. 말 사이 쉬는 곳을 재서 conf.json 의 `fix` 로 맞춘다
