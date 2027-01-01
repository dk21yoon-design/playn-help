# Play N Control - 화면 도우미 (로그인한 손님 계정 세션에서 숨은 채로 실행)
# 에이전트(SYSTEM)는 화면을 못 만지므로 모니터 복원·런처 업데이트는 이 도우미가 대신한다
# 30초마다 상태(마지막 입력 후 지난 시간·모니터)를 state\user.json 에 기록
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'lib\Common.ps1')
. (Join-Path $PSScriptRoot 'lib\Display.ps1')
. (Join-Path $PSScriptRoot 'lib\Games.ps1')
. (Join-Path $PSScriptRoot 'lib\Optimize.ps1')

Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class PNIdle {
  [StructLayout(LayoutKind.Sequential)] struct LII { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LII p);
  public static uint Seconds() { var l = new LII(); l.cbSize = (uint)Marshal.SizeOf(l); GetLastInputInfo(ref l); return ((uint)Environment.TickCount - l.dwTime) / 1000; }
}
'@

$dispProfile = Join-Path $PN_ROOT 'display-profile.json'
$req = Join-Path $PN_STATE 'user-req.json'
$stateFile = Join-Path $PN_STATE 'user.json'
$cfg = Get-PNPublicConfig

# 로그인 직후: 모니터 배치 복원 (손님이 바꿔 놓은 듀얼모니터·주사율 되돌리기)
Start-Sleep -Seconds 8
if ($cfg.display_on_logon -ne $false) { try { $r = Restore-PlayNDisplay $dispProfile; Write-PNLog "로그인 복원: $($r -replace "`n",' | ')" 'user' } catch { Write-PNLog "로그인 복원 실패: $_" 'user' } }

# 로그인할 때마다 게임용 사용자 설정을 다시 맞춘다 (손님이 바꾼 마우스 가속·주사율·고정키 되돌리기)
if ($cfg.opt_on_logon -ne $false) { try { $o = Set-PNOptUser; Write-PNLog "로그인 최적화: $($o -join ' | ')" 'user' } catch { Write-PNLog "로그인 최적화 실패: $_" 'user' } }
$lastState = [datetime]::MinValue

# ── 꺼지거나 멈춘 프로그램 다시 켜기. 목록은 관제실에서 정하고 에이전트가 watch.json 으로 내려 준다
$startAt = Get-Date; $lastWatch = Get-Date; $W = @{}
function Step-Watch {
  $f = Join-Path $PN_STATE 'watch.json'; if (-not (Test-Path $f)) { return }
  foreach ($x in @(Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json | ForEach-Object { $_ })) {
    $path = "$($x.path)"; if (-not $path -or -not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
    $exe = $(if ($x.proc) { "$($x.proc)" } else { [IO.Path]::GetFileNameWithoutExtension($path) }); $label = $(if ($x.name) { "$($x.name)" } else { $exe })
    if (-not $W[$path]) { $W[$path] = @{ miss = 0; hang = 0; runs = @(); rest = [datetime]::MinValue } }
    $s = $W[$path]; $now = Get-Date; if ($now -lt $s.rest) { continue }
    $ps = @(Get-Process -Name $exe -ErrorAction SilentlyContinue); $why = ''
    if (-not $ps.Count) { $s.miss++; $s.hang = 0; if ($s.miss -ge 2) { $why = '꺼져 있어서' } }
    else {
      $s.miss = 0; $hung = @($ps | Where-Object { $_.MainWindowHandle -ne 0 -and -not $_.Responding })
      if ($hung.Count) { $s.hang++ } else { $s.hang = 0 }
      if ($s.hang -ge 6) { $why = '1분 넘게 멈춰 있어서'; $hung | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Seconds 2 }
    }
    if (-not $why) { continue }
    $s.miss = 0; $s.hang = 0; $s.runs = @($s.runs | Where-Object { $_ -gt $now.AddHours(-1) })
    if ($s.runs.Count -ge 5) { $s.rest = $now.AddMinutes(30); Write-PNEvt 'watch_fail' "$label 이(가) 한 시간에 5번 넘게 꺼져서 30분 동안 다시 켜기를 멈춤"; continue }
    $s.runs += $now
    try { Start-Process -FilePath $path -WorkingDirectory (Split-Path $path) -ErrorAction Stop; Write-PNEvt 'watch' "$label $why 다시 켬"; Write-PNLog "다시 켬: $label ($why)" 'user' }
    catch { $s.rest = $now.AddMinutes(30); Write-PNEvt 'watch_fail' "$label 을(를) 다시 켜지 못함: $($_.Exception.Message)" }
  }
}
$selfTime = (Get-Item $PSCommandPath).LastWriteTimeUtc; $lastSelf = Get-Date
while ($true) {
  try {
    # 업데이트로 이 파일이 바뀌면 새 파일로 다시 뜬다 (다음 로그인까지 기다리지 않게)
    if (((Get-Date) - $lastSelf).TotalSeconds -ge 60) {
      $lastSelf = Get-Date
      if ((Get-Item $PSCommandPath).LastWriteTimeUtc -ne $selfTime) {
        Write-PNLog '도우미 파일이 바뀌어 다시 시작' 'user'
        Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`""
        exit 0
      }
    }
    if (Test-Path $req) {
      $q = Get-Content $req -Raw -Encoding UTF8 | ConvertFrom-Json
      Remove-Item $req -Force -ErrorAction SilentlyContinue
      $res = @{ ok = $true; out = '' }
      try {
        switch ($q.action) {
          'display_restore' { $res.out = Restore-PlayNDisplay $dispProfile }
          'display_save'    { $res.out = Save-PlayNDisplay $dispProfile }
          'opt_audit_user'  { $res.out = (@(Get-PNOptUser) | ConvertTo-Json -Compress -Depth 3) }
          'opt_apply_user'  { $res.out = ((Set-PNOptUser) -join "`n") }
          'notice' {
            # 안내 창은 따로 띄운다 (창이 떠 있는 동안 도우미가 멈추지 않게)
            $tf = Join-Path $env:TEMP ('pn-notice-' + [guid]::NewGuid().ToString('N') + '.txt')
            Set-Content -LiteralPath $tf -Value "$($q.args.text)" -Encoding UTF8
            $sec = 40; if ($q.args.sec) { $sec = [int]$q.args.sec }
            Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $PSScriptRoot 'Notice.ps1')`" -TextFile `"$tf`" -Sec $sec"
            $res.out = '안내 창 띄움'
          }
          'volume' {
            . (Join-Path $PSScriptRoot 'lib\Desk.ps1')
            if ($null -ne $q.args.level) { [PlayN.Av]::SetVolume([int]$q.args.level) }
            if ($null -ne $q.args.mute) { [PlayN.Av]::SetMute([bool]$q.args.mute) }
            $res.out = "소리 $([PlayN.Av]::GetVolume())%" + $(if ([PlayN.Av]::GetMute()) { ' · 음소거' } else { '' })
          }
          'screen_on' { . (Join-Path $PSScriptRoot 'lib\Power.ps1'); $res.out = Invoke-PNScreenOn }
          'wallpaper' { . (Join-Path $PSScriptRoot 'lib\Desk.ps1'); Set-PNWallpaper "$($q.args.path)"; $res.out = '바탕화면 그림 바꿈' }
          'apps_list' {
            $res.out = ((Get-Process | Where-Object { $_.MainWindowTitle -and $_.Name -notin 'explorer', 'TextInputHost', 'ApplicationFrameHost', 'SystemSettings' } | ForEach-Object { "$($_.Name) | $($_.MainWindowTitle) | $($_.Path)" }) -join "`n")
            if (-not $res.out) { $res.out = '창이 열린 프로그램이 없어요' }
          }
          'monitors'        { $res.out = (Get-PlayNMonitors | ConvertTo-Json -Compress) }
          'launchers_update' { $mx = 90; if ($q.args -and $q.args.max_min) { $mx = [int]$q.args.max_min }; $res = Update-PNLaunchers $cfg $mx }
          default { $res = @{ ok = $false; out = "모르는 일: $($q.action)" } }
        }
      } catch { $res = @{ ok = $false; out = "$_" } }
      $res | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $PN_STATE "user-res-$($q.id).json") -Encoding UTF8
    }
    if (((Get-Date) - $lastWatch).TotalSeconds -ge 10 -and ((Get-Date) - $startAt).TotalSeconds -gt 60) { $lastWatch = Get-Date; Step-Watch }
    if (((Get-Date) - $lastState).TotalSeconds -ge 30) {
      $mons = @(Get-PlayNMonitors)
      @{ at = (Get-Date).ToString('o'); user = $env:USERNAME; idle_sec = [PNIdle]::Seconds(); monitors = $mons.Count
         hz_bad = @($mons | Where-Object { $_.Hz -lt $_.MaxHz }).Count
         monitors_txt = (($mons | ForEach-Object { "$($_.W)x$($_.H) $($_.Hz)Hz" + $(if ($_.MaxHz -gt $_.Hz) { "(최대 $($_.MaxHz))" } else { '' }) }) -join ' / ') } | ConvertTo-Json | Set-Content $stateFile -Encoding UTF8
      $lastState = Get-Date
    }
  } catch { Write-PNLog "도우미 오류: $_" 'user' }
  Start-Sleep -Seconds 2
}
