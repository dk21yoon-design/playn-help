# Play N Control - 게임 업데이트(마스터 PC)·동기화(나머지 PC)
# PC방 방식 그대로: 기준 PC 1대만 인터넷으로 패치 → 나머지는 매장 안 랜선으로 바뀐 파일만 복사

# 런처 실행 정보. 경로는 config.launchers 로 덮어쓸 수 있다
$script:PN_LAUNCHERS = @(
  @{ name = 'Steam';    exe = 'steam.exe';               args = '-silent';                                                   procs = @('steam', 'steamwebhelper') },
  @{ name = 'Riot';     exe = 'RiotClientServices.exe';  args = '--launch-product=league_of_legends --launch-patchline=live'; procs = @('RiotClientServices', 'Riot Client', 'RiotClientUx', 'LeagueClient', 'LeagueClientUx', 'LeagueClientUxRender'); doneProc = 'LeagueClientUx' },
  @{ name = 'Battle.net'; exe = 'Battle.net.exe';        args = '';                                                          procs = @('Battle.net', 'Agent') },
  @{ name = 'Epic';     exe = 'EpicGamesLauncher.exe';   args = '-silent';                                                   procs = @('EpicGamesLauncher', 'EpicWebHelper') }
)

function Find-PNExe([string]$exe, [string[]]$roots) {
  foreach ($r in $roots) {
    if (-not $r -or -not (Test-Path $r)) { continue }
    $f = Get-ChildItem -Path $r -Filter $exe -Recurse -Depth 3 -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($f) { return $f.FullName }
  }
  $null
}

function Get-PNRxBytes { (Get-NetAdapterStatistics -ErrorAction SilentlyContinue | Measure-Object -Property ReceivedBytes -Sum).Sum }

# 사용자 세션에서 실행: 런처를 켜서 자동 패치시키고, 받는 속도가 일정 시간 조용해지면 끝난 것으로 본다
function Update-PNLaunchers($Config, [int]$MaxMinutes = 90) {
  $roots = @($Config.games_root, 'C:\Program Files (x86)', 'C:\Program Files', 'C:\Riot Games', 'D:\', 'P:\')
  $log = @(); $started = @()
  foreach ($L in $PN_LAUNCHERS) {
    $path = $null
    if ($Config.launchers -and $Config.launchers.($L.name)) { $path = $Config.launchers.($L.name) }
    if (-not $path) { $path = Find-PNExe $L.exe $roots }
    if (-not $path) { $log += "$($L.name): 설치 안 됨(건너뜀)"; continue }
    Start-Process -FilePath $path -ArgumentList $L.args -WindowStyle Minimized | Out-Null
    $started += $L; $log += "$($L.name): 실행 $path"
  }
  if (-not $started) { return @{ ok = $false; out = ($log + '실행한 런처가 없어요') -join "`n" } }

  $t0 = Get-Date; $rx0 = Get-PNRxBytes; $last = $rx0; $quiet = 0
  Start-Sleep -Seconds 180   # 런처가 패치 목록을 받아 오는 시간
  while (((Get-Date) - $t0).TotalMinutes -lt $MaxMinutes) {
    Start-Sleep -Seconds 60
    $rx = Get-PNRxBytes; $mbps = [math]::Round(($rx - $last) * 8 / 60 / 1MB, 1); $last = $rx
    if ($mbps -lt 2) { $quiet++ } else { $quiet = 0 }
    # 롤은 패치가 끝나면 클라이언트 창(LeagueClientUx)이 뜬다
    if ($quiet -ge 4) { break }   # 4분 연속 2Mbps 미만이면 끝
  }
  $mb = [math]::Round(((Get-PNRxBytes) - $rx0) / 1MB)
  foreach ($L in $started) { foreach ($p in $L.procs) { Get-Process -Name $p -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue } }
  $min = [math]::Round(((Get-Date) - $t0).TotalMinutes)
  $log += "받은 양 약 ${mb}MB · ${min}분 · 런처 종료"
  @{ ok = $true; out = $log -join "`n" }
}

# SYSTEM 으로 실행: 마스터 PC 공유 폴더에서 바뀐 파일만 복사
function Sync-PNGames($Config, [string]$MasterIp) {
  if (-not $MasterIp) { throw '마스터 PC 주소를 몰라요 (관제실에서 마스터 PC가 켜져 있는지 확인)' }
  $dst = $Config.games_root
  if (-not $dst -or -not (Test-Path $dst)) { throw "게임 폴더가 없어요: $dst" }
  $running = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dst, 'OrdinalIgnoreCase') }
  if ($running) { throw "게임 실행 중이라 동기화하지 않아요: $(($running.Name | Select-Object -Unique) -join ', ')" }
  $share = "\\$MasterIp\PlayNGames"
  & net use $share /delete /y 2>$null | Out-Null
  $u = "$($Config.sync_user)"; $pw = "$($Config.sync_pass)"
  $nu = & net use $share $pw /user:$u /persistent:no 2>&1
  if ($LASTEXITCODE -ne 0) { throw "마스터 공유 폴더 연결 실패: $nu" }
  try {
    $logf = Join-Path $PN_LOG ('sync-' + (Get-Date -Format 'yyyyMMdd-HHmm') + '.log')
    & robocopy $share $dst /MIR /MT:16 /R:1 /W:2 /NP /NFL /NDL /XJ /XD '$RECYCLE.BIN' 'System Volume Information' /XF '*.log' 'desktop.ini' "/LOG:$logf" | Out-Null
    $code = $LASTEXITCODE
    $tail = (Get-Content $logf -Tail 14 -ErrorAction SilentlyContinue) -join "`n"
    if ($code -ge 8) { throw "robocopy 오류 코드 $code`n$tail" }
    $extra = ''
    # 라이엇은 설치 정보를 C:\ProgramData\Riot Games 에 따로 둔다. 게임 파일만 복사하면 클라이언트가 다시 검사하므로 함께 맞춘다(실험)
    $meta = "\\$MasterIp\PlayNRiotMeta"
    & net use $meta $pw /user:$u /persistent:no 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) {
      & robocopy $meta 'C:\ProgramData\Riot Games' /MIR /R:1 /W:2 /NP /NFL /NDL /XF '*.log' 'RiotGamesPrivateSettings.yaml' | Out-Null
      $extra = " · 라이엇 설치 정보 맞춤(코드 $LASTEXITCODE)"; & net use $meta /delete /y 2>$null | Out-Null
    }
    "동기화 완료(코드 $code, 0=바뀐 것 없음 1=복사함)$extra`n$tail"
  } finally { & net use $share /delete /y 2>$null | Out-Null }
}
