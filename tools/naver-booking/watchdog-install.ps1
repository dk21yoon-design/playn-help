$ProgressPreference='SilentlyContinue'
$dir = "$env:USERPROFILE\playn-nb-watchdog"
New-Item -ItemType Directory -Force $dir | Out-Null
$ps = @'
param([switch]$Test)
# Play N: reopen the Naver booking manager tab in Whale (Profile 1) when the collector userscript stops reporting.
$ProgressPreference = 'SilentlyContinue'
$dir = "$env:USERPROFILE\playn-nb-watchdog"; $log = "$dir\watchdog.log"; $state = "$dir\state.txt"
$url = 'https://partner.booking.naver.com/bizes/1792939/booking-list-view'
$stamp = Get-Date -Format 'MM-dd HH:mm'
try { $r = Invoke-RestMethod 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/playn-nb-watch' -TimeoutSec 20 } catch { exit }
$n = 0; $last = [datetime]::MinValue
if (Test-Path $state) { $p = (Get-Content $state -TotalCount 1) -split '\|'; $n = [int]$p[0]; $last = [datetime]$p[1] }
if (-not $Test) {
  if ($r.run_min -lt 0) { exit }
  if ($r.run_min -lt 12) { if ($n -gt 0) { Add-Content $log "$stamp ok again (run_min=$($r.run_min))"; Remove-Item $state -Force }; exit }
  if ($n -ge 3) { exit }
  if (((Get-Date) - $last).TotalMinutes -lt 20) { exit }
}
$whale = 'C:\Program Files\Naver\Naver Whale\Application\whale.exe'
if (-not (Test-Path $whale)) { $whale = (Get-ChildItem 'C:\Program Files\Naver\Naver Whale\Application' -Recurse -Filter whale.exe | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName }
Start-Process $whale -ArgumentList '--profile-directory="Profile 1"', $url
if ($Test) { Add-Content $log "$stamp test open (run_min=$($r.run_min))" }
else { Set-Content $state ("{0}|{1}" -f ($n + 1), (Get-Date -Format s)); Add-Content $log "$stamp stalled run_min=$($r.run_min) -> reopened tab (try $($n + 1)/3)" }
'@
Set-Content "$dir\watchdog.ps1" $ps -Encoding ASCII
Set-Content "$dir\watchdog.vbs" ('CreateObject("WScript.Shell").Run "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""' + "$dir\watchdog.ps1" + '""", 0, False') -Encoding ASCII
schtasks /create /tn PlaynNbWatchdog /tr ('wscript.exe \"' + "$dir\watchdog.vbs" + '\"') /sc minute /mo 10 /f
powershell -NoProfile -ExecutionPolicy Bypass -File "$dir\watchdog.ps1"
'normal run done; state exists: ' + (Test-Path "$dir\state.txt")
powershell -NoProfile -ExecutionPolicy Bypass -File "$dir\watchdog.ps1" -Test
Get-Content "$dir\watchdog.log"
schtasks /query /tn PlaynNbWatchdog /fo list | Select-String 'Status|Next|TaskName'
