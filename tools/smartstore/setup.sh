#!/usr/bin/env bash
# 플레이앤 스마트스토어 동기화 설치 (WSL). 커머스API 애플리케이션 ID·시크릿만 물어봐요.
set -e
SRC="$(cd "$(dirname "$0")" && pwd)"
DST="$HOME/playn-ss"
mkdir -p "$DST" && cp "$SRC/ss_sync.py" "$SRC/products.json" "$DST/"
cd "$DST"
python3 -c "import bcrypt, requests" 2>/dev/null || pip3 install --user -q bcrypt requests 2>/dev/null || pip3 install --user -q --break-system-packages bcrypt requests
if [ ! -s .env ]; then
  echo "커머스API센터 > 내 스토어 애플리케이션 > '플레이앤 예약 동기화'의 값을 붙여넣으세요."
  read -r -p "애플리케이션 ID: " CID
  read -r -s -p "애플리케이션 시크릿 (화면에 안 보여요): " CSEC; echo
  SSK=$(python3 -c "import secrets;print(secrets.token_hex(24))")
  R=$(curl -s -o /dev/null -w "%{http_code}" -X POST "https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playand-intake?pair=ss" -H "content-type: application/json" -d "{\"key\":\"$SSK\"}")
  if [ "$R" != "200" ]; then echo "플레이앤 서버 연결 실패 ($R). 연결 시간이 지났으면 Claude에게 다시 열어달라고 해주세요."; exit 1; fi
  umask 077; printf "COMMERCE_CLIENT_ID=%s\nCOMMERCE_CLIENT_SECRET=%s\nSS_KEY=%s\n" "$CID" "$CSEC" "$SSK" > .env
fi
python3 ss_sync.py --test
WINHOME=$(wslpath "$(cmd.exe /c 'echo %USERPROFILE%' 2>/dev/null | tr -d '\r')")
printf 'CreateObject("WScript.Shell").Run "wsl.exe -e bash -lc ""cd ~/playn-ss && python3 ss_sync.py --loop >> run.out 2>&1""", 0, False\r\n' > "$WINHOME/playn-ss-start.vbs"
WINVBS=$(wslpath -w "$WINHOME/playn-ss-start.vbs")
# 관리자 권한 없이: 시작프로그램 폴더에 넣어서 로그인할 때 자동 실행
STARTUP=$(wslpath "$(cmd.exe /c 'echo %APPDATA%' 2>/dev/null | tr -d '\r')")"/Microsoft/Windows/Start Menu/Programs/Startup"
cp "$WINHOME/playn-ss-start.vbs" "$STARTUP/playn-ss-start.vbs" && echo "로그인할 때 자동 실행 등록 완료 (시작프로그램)"
pkill -f "ss_sync.py --loop" 2>/dev/null || true
cmd.exe /c start "" wscript.exe "$WINVBS" >/dev/null 2>&1
sleep 8; tail -n 5 "$DST/ss_sync.log" 2>/dev/null || true
echo "설치 끝. 지금부터 1분마다 스마트스토어 주문·품절을 맞춰요."
