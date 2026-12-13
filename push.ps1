param($from)
$r='C:\Users\dk21y\AppData\Local\Temp\llbpush'
if(!(Test-Path "$r\.git")){ git init -q $r; git -C $r remote add origin https://github.com/dk21yoon-design/playn-help }
git -C $r fetch -q origin tmp-loadout-lightbar
git -C $r checkout -q -B tmp-loadout-lightbar FETCH_HEAD
New-Item -ItemType Directory "$r\pc" -Force | Out-Null
Copy-Item "$from\*" "$r\pc\" -Recurse -Force
git -C $r add pc
git -C $r -c user.email=noreply@anthropic.com -c user.name=Claude commit -qm "pc out"
git -C $r push -q origin tmp-loadout-lightbar 2>&1 | Select-String -NotMatch '^remote'
git -C $r rev-parse --short HEAD
