#!/bin/bash
# Play N Control 묶음 만들기: 키트 zip + 설치 파일(exe). 저장소의 tools/pc-control 에서 실행
set -euo pipefail
cd "$(dirname "$0")"
ver=$(grep -o "'[0-9]\+\.[0-9]\+\.[0-9]\+'" lib/Common.ps1 | head -1 | tr -d "'")
grep -q "\$ver = '$ver'" q.txt || { echo "q.txt 버전이 $ver 가 아님"; exit 1; }
for f in *.ps1 lib/*.ps1 reset/*.ps1; do
  [ "$(head -c3 "$f" | od -An -tx1 | tr -d " \n")" = efbbbf ] || { echo "BOM 없음: $f"; exit 1; }
  [ "$(grep -vc $'\r$' "$f")" = 0 ] || { echo "LF 줄 있음: $f"; exit 1; }
done
if [ "${1:-}" != "--keep-zip" ] || [ ! -f "PlayN-Control-v$ver.zip" ]; then
  rm -f PlayN-Control-v*.zip
  python3 - "$ver" <<'PY'
import zipfile, glob, os, sys
z = zipfile.ZipFile(f'PlayN-Control-v{sys.argv[1]}.zip', 'w', zipfile.ZIP_DEFLATED)
for p in sorted(glob.glob('**/*', recursive=True)):
    if not os.path.isfile(p) or p.startswith('setup/') or p.endswith(('.zip', '.exe')) or p in ('q.txt', 'build.sh'): continue
    z.write(p, 'PlayN-Control/' + p)
z.close()
PY
fi
cp "PlayN-Control-v$ver.zip" setup/kit.zip
(cd setup && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-X main.version=$ver" -o ../PlayN-Control-Setup.exe .)
rm -f setup/kit.zip
ls -l "PlayN-Control-v$ver.zip" PlayN-Control-Setup.exe; sha256sum PlayN-Control-Setup.exe
