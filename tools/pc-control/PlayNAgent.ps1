# Play N Control - 에이전트 (SYSTEM 권한, 부팅할 때 자동 시작)
# 20초마다 서버에 상태를 보내고, 관제실 명령을 받아 실행한 뒤 결과를 돌려준다
$ErrorActionPreference = 'Continue'
. (Join-Path $PSScriptRoot 'lib\Common.ps1')
. (Join-Path $PSScriptRoot 'lib\Games.ps1')
. (Join-Path $PSScriptRoot 'lib\Optimize.ps1')
. (Join-Path $PSScriptRoot 'lib\Clean.ps1')
. (Join-Path $PSScriptRoot 'lib\Remote.ps1')
. (Join-Path $PSScriptRoot 'lib\Health.ps1')

$cfg = Get-PNConfig
$pub = Get-PNPublicConfig
New-Item -ItemType Directory -Path $PN_STATE -Force | Out-Null
$KNOWN_GAMES = @('League of Legends', 'VALORANT-Win64-Shipping', 'TslGame', 'Overwatch', 'cs2', 'FC26', 'FCOnline', 'MapleStory', 'suddenattack', 'Lostark', 'eldenring', 'GTA5', 'r5apex', 'FortniteClient-Win64-Shipping', 'TFT')
$script:Room = $null; $script:Master = $null; $script:Respawn = $false; $script:WokeAt = $null; $script:HelperKick = [datetime]::MinValue; $script:GuideV = ''
$script:Beat = 300; $script:WatchJson = ''; $script:NetAt = [datetime]::MinValue

function Send-Event([string]$kind, [string]$msg, $data = $null) {
  try { Invoke-PNApi @{ action = 'event'; kind = $kind; msg = $msg; data = $data } $cfg | Out-Null } catch { Write-PNLog "event 실패: $_" }
}

# 손님 고장 신고·프로그램 자동 다시 켜기 기록을 서버로 보낸다 (손님 계정이 쓴 파일이라 종류와 길이를 거른다)
function Send-PNEvtFiles {
  foreach ($f in @(Get-ChildItem $PN_STATE -Filter 'evt-*.json' -ErrorAction SilentlyContinue | Select-Object -First 10)) {
    try {
      if ($f.Length -lt 4096) {
        $j = Get-Content $f.FullName -Raw -Encoding UTF8 | ConvertFrom-Json; $m = "$($j.msg)"; if ($m.Length -gt 200) { $m = $m.Substring(0, 200) }
        if (@('report', 'watch', 'watch_fail') -contains "$($j.kind)" -and $m) { Invoke-PNApi @{ action = 'event'; kind = "$($j.kind)"; msg = $m; data = @{ at = "$($j.at)" } } $cfg | Out-Null }
      }
      Remove-Item $f.FullName -Force
    } catch {
      # 인터넷이 끊겨 못 보낸 것은 하루까지 두었다가 다시 보낸다
      if ($f.LastWriteTime -lt (Get-Date).AddDays(-1)) { Remove-Item $f.FullName -Force -ErrorAction SilentlyContinue }
      return
    }
  }
}

# ── 부팅 직후 1회
$mode = Get-PNBootMode
Write-PNLog "에이전트 시작 v$PN_VER 모드=$mode"
# 예전 업데이트로 권한이 좁아진 파일을 고친다 (화면 도우미가 스크립트를 못 읽어 바로 꺼지던 문제)
try { & icacls $PSScriptRoot /reset /T /C /Q 2>$null | Out-Null } catch { }
try { $gj = Join-Path $PN_STATE 'guide.json'; if (Test-Path $gj) { $script:GuideV = "$((Get-Content $gj -Raw -Encoding UTF8 | ConvertFrom-Json).v)" } } catch { }
# 손님용 "Play N 도우미" 바로가기를 공용 바탕화면에 둔다 (손님이 지워도 에이전트가 켜질 때 다시 생긴다)
try {
  $gp = Join-Path $PSScriptRoot 'Guide.ps1'; $lnk = Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Play N 도우미.lnk'
  if ((Test-Path $gp) -and -not (Test-Path $lnk)) {
    $sh = New-Object -ComObject WScript.Shell; $sc = $sh.CreateShortcut($lnk)
    $sc.TargetPath = "$env:WINDIR\System32\conhost.exe"
    $sc.Arguments = "--headless `"$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe`" -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File `"$gp`""
    $sc.IconLocation = "$env:WINDIR\System32\shell32.dll,23"; $sc.Description = '소리·마우스·화면 설정과 이용 안내'; $sc.Save()
    Write-PNLog '바탕화면에 Play N 도우미 바로가기를 만듦'
  }
} catch { Write-PNLog "도우미 바로가기 만들기 실패: $_" }
if ($mode -in 'childA', 'childB') {
  # 다음 부팅을 반대쪽 새 자식으로 → 재부팅하면 지금 바뀐 것이 모두 사라진다
  try { $r = & (Join-Path $PSScriptRoot 'reset\Reset.ps1') -Action rotate; Write-PNLog "rotate: $r" }
  catch { Write-PNLog "rotate 실패: $_"; Send-Event 'error' "초기화 준비 실패: $_" }
}
if ($mode -eq 'normal' -and $pub.soft_clean) {
  # 초기화 엔진이 없는 PC: 손님 계정 로그인 흔적만 지운다 (스팀·라이엇·디스코드·브라우저)
  try { & (Join-Path $PSScriptRoot 'SoftClean.ps1') | ForEach-Object { Write-PNLog "soft-clean: $_" } } catch { Write-PNLog "soft-clean 실패: $_" }
}
# 초기화 모드에서는 윈도우 업데이트를 받아도 재부팅하면 사라진다 → 이번 부팅 동안만 멈춘다 (업데이트는 정비 모드에서)
if ($mode -in 'childA', 'childB') {
  try {
    $until = (Get-Date).ToUniversalTime().AddDays(7).ToString('yyyy-MM-ddTHH:mm:ssZ'); $nowZ = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    $k = 'HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings'; New-Item -Path $k -Force | Out-Null
    foreach ($n in 'PauseUpdatesExpiryTime', 'PauseFeatureUpdatesEndTime', 'PauseQualityUpdatesEndTime') { Set-ItemProperty -Path $k -Name $n -Value $until }
    foreach ($n in 'PauseUpdatesStartTime', 'PauseFeatureUpdatesStartTime', 'PauseQualityUpdatesStartTime') { Set-ItemProperty -Path $k -Name $n -Value $nowZ }
    Stop-Service wuauserv -Force -ErrorAction SilentlyContinue
    Write-PNLog '초기화 모드: 윈도우 업데이트 일시 중지'
  } catch { Write-PNLog "업데이트 중지 실패: $_" }
}
# 공유기 없이 인터넷에 직접 물린 PC는 네트워크를 '공용'으로 되돌린다 (개인이면 공유·검색 규칙이 바깥에 열림)
try { if (Test-PNPublicLan) { $pv = @(Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Private'); if ($pv.Count) { $pv | Set-NetConnectionProfile -NetworkCategory Public; Write-PNLog '공인 주소 직접 연결: 네트워크를 공용으로 되돌림' } } } catch { Write-PNLog "네트워크 확인 실패: $_" }
$bootAt = $null; try { $bootAt = (Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime().ToString('o') } catch { }
$monExpected = $null
try { $dp = Join-Path $PN_ROOT 'display-profile.json'; if (Test-Path $dp) { $j = Get-Content $dp -Raw -Encoding UTF8 | ConvertFrom-Json; $monExpected = @($j).Count } } catch { }
$specs = Get-PNSpecs
Send-Event 'boot' "부팅 완료 (모드 $mode)"

function Get-Status {
  $s = [ordered]@{ mode = $mode; role = $pub.role; ver = $PN_VER; boot_at = $bootAt; monitors_expected = $monExpected; spec = $specs }
  $rf = Join-Path $PN_STATE 'remote.json'
  if (Test-Path $rf) { try { $s.remote = Get-Content $rf -Raw -Encoding UTF8 | ConvertFrom-Json } catch { } }
  $of = Join-Path $PN_STATE 'opt.json'
  if (Test-Path $of) { try { $s.opt = Get-Content $of -Raw -Encoding UTF8 | ConvertFrom-Json } catch { } }
  $hf = Join-Path $PN_STATE 'health.json'
  if (Test-Path $hf) { try { $s.health = Get-Content $hf -Raw -Encoding UTF8 | ConvertFrom-Json } catch { } }
  $s.net_q = Read-PNNet
  try { $pm = Test-PNPeri; if ($null -ne $pm) { $s.peri_missing = @($pm) } } catch { }
  try {
    $os = Get-CimInstance Win32_OperatingSystem
    $s.uptime_min = [int]((Get-Date) - $os.LastBootUpTime).TotalMinutes
    $s.ram_pct = [int](100 - $os.FreePhysicalMemory * 100 / $os.TotalVisibleMemorySize)
    $s.os = "$($os.Caption) $($os.BuildNumber)"
    $s.cpu_pct = [int](Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average
    $s.user = (Get-CimInstance Win32_ComputerSystem).UserName
  } catch { }
  try {
    $vols = @(Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveType -eq 'Fixed' })
    $s.disks = @($vols | ForEach-Object { "$($_.DriveLetter): $([math]::Round($_.SizeRemaining/1GB))GB 남음" }) -join ' · '
    $s.disk_low = [bool](@($vols | Where-Object { $_.SizeRemaining -lt 15GB }).Count)
  } catch { }
  $nv = 'C:\Windows\System32\nvidia-smi.exe'
  if (Test-Path $nv) {
    try { $g = (& $nv --query-gpu=name,temperature.gpu,utilization.gpu --format=csv,noheader,nounits) -split ',\s*'; $s.gpu = $g[0]; $s.gpu_temp = [int]$g[1]; $s.gpu_util = [int]$g[2] } catch { }
  }
  $u = Join-Path $PN_STATE 'user.json'
  if (Test-Path $u) {
    try { $j = Get-Content $u -Raw -Encoding UTF8 | ConvertFrom-Json
      if (((Get-Date) - [datetime]$j.at).TotalSeconds -lt 120) { $s.idle_sec = [int]$j.idle_sec; $s.monitors = $j.monitors; $s.monitors_txt = $j.monitors_txt; $s.hz_bad = $j.hz_bad } } catch { }
  }
  $procs = Get-Process -ErrorAction SilentlyContinue
  $games = @($procs | Where-Object { $KNOWN_GAMES -contains $_.Name } | Select-Object -ExpandProperty Name -Unique)
  if ($pub.games_root) { $games += @($procs | Where-Object { $_.Path -and $_.Path.StartsWith($pub.games_root, 'OrdinalIgnoreCase') -and $_.MainWindowTitle } | Select-Object -ExpandProperty Name -Unique) }
  $s.games = @($games | Select-Object -Unique)
  # 손님이 쓰는 중: 게임 실행 중이거나 10분 안에 키보드·마우스 입력
  $s.user_active = ($s.games.Count -gt 0) -or ($null -ne $s.idle_sec -and $s.idle_sec -lt 600)
  # 절전에서 깨어나며 우리가 화면을 켠 것은 손님 입력으로 치지 않는다 (그 뒤로 입력이 없을 때)
  if ($script:WokeAt -and -not $s.games.Count -and $null -ne $s.idle_sec -and $s.idle_sec -ge (((Get-Date) - $script:WokeAt).TotalSeconds - 30)) { $s.user_active = $false }
  try { $vg = Get-Service vgc -ErrorAction Stop; $s.vanguard = "$($vg.Status)" } catch { $s.vanguard = '없음' }
  $s
}

function Invoke-Command1($c) {
  $a = $c.args
  switch ($c.cmd) {
    'msg'    {
      if (-not "$($a.text)".Trim()) { throw '보낼 글이 비어 있어요' }
      $sec = 40; if ($a.sec) { $sec = [int]$a.sec }
      $r = Invoke-PNUserTask 'notice' @{ text = "$($a.text)"; sec = $sec } 20
      if (-not $r.ok) { throw "안내 창을 못 띄웠어요: $(if (-not (Get-CimInstance Win32_ComputerSystem).UserName) { '아직 로그인 전이에요 (윈도우 로그인 화면)' } else { $r.out })" }
      return '안내 창 띄움'
    }
    'apps_close' {
      # 손님이 켜 둔 게임과 런처를 닫는다 (퇴실 뒤 정리용). 윈도우·드라이버·우리 프로그램은 건드리지 않는다
      $names = @($KNOWN_GAMES) + @('steam', 'steamwebhelper', 'EpicGamesLauncher', 'RiotClientServices', 'RiotClientUx', 'RiotClientUxRender', 'LeagueClient', 'LeagueClientUx', 'LeagueClientUxRender', 'Battle.net', 'NGM64', 'NexonPlug', 'KakaoGamesLauncher', 'STOVE', 'Discord', 'chrome', 'msedge', 'whale')
      if ($a.keep) { $names = @($names | Where-Object { @($a.keep) -notcontains $_ }) }
      $closed = @()
      foreach ($n in ($names | Select-Object -Unique)) { $p = Get-Process -Name $n -ErrorAction SilentlyContinue; if ($p) { $p | Stop-Process -Force -ErrorAction SilentlyContinue; $closed += "$n($(@($p).Count))" } }
      return $(if ($closed.Count) { "닫음: $($closed -join ', ')" } else { '닫을 게임·런처가 없어요' })
    }
    'volume' {
      $q = @{}; if ($null -ne $a.level) { $q.level = [int]$a.level }; if ($null -ne $a.mute) { $q.mute = [bool]$a.mute }
      $r = Invoke-PNUserTask 'volume' $q 20; if (-not $r.ok) { throw $r.out }; return $r.out
    }
    'file_push' {
      # 우리 사이트·서버 저장소의 그림·문서만 받아 공용 바탕화면에 놓거나 바탕화면 그림으로 쓴다 (실행 파일은 안 받는다)
      $uri = [Uri]"$($a.url)"
      if ($uri.Scheme -ne 'https' -or @('playn.kr', 'bjrgtoyjrggxmdexnwib.supabase.co') -notcontains $uri.Host) { throw '허용된 주소가 아니에요' }
      $ext = [IO.Path]::GetExtension($uri.AbsolutePath).ToLower()
      if (@('.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt') -notcontains $ext) { throw '그림·pdf·txt 만 받을 수 있어요' }
      $name = "$($a.name)"; if (-not $name) { $name = [IO.Path]::GetFileName($uri.AbsolutePath) }
      $name = ($name -replace '[\\/:*?"<>|]', '_'); if ([IO.Path]::GetExtension($name).ToLower() -ne $ext) { $name += $ext }
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      if ("$($a.to)" -eq 'wallpaper') {
        if (@('.png', '.jpg', '.jpeg') -notcontains $ext) { throw '바탕화면 그림은 png·jpg 만 돼요' }
        $dir = Join-Path $PN_ROOT 'files'; New-Item -ItemType Directory -Path $dir -Force | Out-Null
        $dst = Join-Path $dir "wallpaper$ext"; Invoke-WebRequest -Uri $uri -OutFile $dst -UseBasicParsing
        $r = Invoke-PNUserTask 'wallpaper' @{ path = $dst } 20; if (-not $r.ok) { throw $r.out }; return "바탕화면 그림 바꿈 ($name)"
      }
      $dst = Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) $name
      Invoke-WebRequest -Uri $uri -OutFile $dst -UseBasicParsing
      return "바탕화면에 놓음: $name ($([int]((Get-Item $dst).Length / 1KB))KB)"
    }
    'logs'   {
      $n = 40; if ($a.lines) { $n = [math]::Min(200, [int]$a.lines) }
      $o = @()
      foreach ($k in 'agent', 'user') {
        $f = Get-ChildItem $PN_LOG -Filter "$k-*.log" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($f) { $o += "== $($f.Name)"; $o += @(Get-Content $f.FullName -Encoding UTF8 -Tail $n) }
      }
      return (($o -join "`n") -replace '[\x00-\x08\x0B\x0C\x0E-\x1F]', ' ')
    }
    'kill'   { $n = "$($a.name)" -replace '\.exe$', ''; $p = Get-Process -Name $n -ErrorAction SilentlyContinue; if (-not $p) { return "$n 실행 중 아님" }; $p | Stop-Process -Force; return "$n 종료" }
    'reboot' { & shutdown /r /t 15 /c 'Play N 관리: 15초 뒤 재부팅합니다'; return '15초 뒤 재부팅' }
    'reset_now' { & shutdown /r /t 15 /c 'Play N 관리: 15초 뒤 초기화(재부팅)합니다'; return '15초 뒤 초기화 재부팅' }
    'shutdown' { & shutdown /s /t 15 /c 'Play N 관리: 15초 뒤 꺼집니다'; return '15초 뒤 종료' }
    'sleep'  { . (Join-Path $PSScriptRoot 'lib\Power.ps1'); return (Start-PNSleep "$($a.wake_at)") }
    'login_nopass' {
      # 손님 계정 비밀번호를 없애고 켜면 바로 로그인되게 한다 (사장님이 정한 방식). 마이크로소프트 계정은 건드리지 않는다
      $n = "$($a.user)"
      if (-not $n) { $u = (Get-CimInstance Win32_ComputerSystem).UserName; if ($u) { $n = ($u -split '\\')[-1] } }
      if (-not $n) { throw '로그인된 계정을 못 찾았어요 (계정 이름을 지정해 주세요)' }
      $lu = Get-LocalUser -Name $n -ErrorAction Stop
      if ("$($lu.PrincipalSource)" -ne 'Local') { throw "$n 계정은 마이크로소프트 계정($($lu.PrincipalSource))이라 비밀번호를 없앨 수 없어요. 자동 로그인 방식으로 해야 해요" }
      Set-LocalUser -Name $n -Password (New-Object System.Security.SecureString) -ErrorAction Stop
      & net.exe user $n /passwordreq:no | Out-Null
      $wl = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
      Set-ItemProperty $wl -Name AutoAdminLogon -Value '1'; Set-ItemProperty $wl -Name DefaultUserName -Value $n
      Set-ItemProperty $wl -Name DefaultDomainName -Value $env:COMPUTERNAME; Set-ItemProperty $wl -Name DefaultPassword -Value ''
      $others = @(Get-LocalUser | Where-Object { $_.Enabled -and $_.Name -ne $n } | ForEach-Object { $_.Name })
      return "$n 비밀번호 없앰 · 켜면 바로 로그인" + $(if ($others.Count) { " · 다른 계정: $($others -join ', ')" } else { '' })
    }
    'peri_save' { return (Save-PNPeri) }
    'apps_list' { $r = Invoke-PNUserTask 'apps_list' @{} 20; if (-not $r.ok) { throw $r.out }; return $r.out }
    'update_hours' { . (Join-Path $PSScriptRoot 'lib\Update.ps1'); return (Set-PNUpdateHours ([int]$a.open) ([int]$a.close)) }
    'wol'    { Send-PNMagicPacket "$($a.mac)"; return "$($a.target) 켜기 신호 보냄" }
    'display_restore' { $r = Invoke-PNUserTask 'display_restore' @{} 40; if (-not $r.ok) { throw $r.out }; return $r.out }
    'display_save'    { $r = Invoke-PNUserTask 'display_save' @{} 40; if (-not $r.ok) { throw $r.out }; return $r.out }
    'maint_on'  { $o = & (Join-Path $PSScriptRoot 'reset\Reset.ps1') -Action maint-on -Reboot; return "$o" }
    'maint_off' { $o = & (Join-Path $PSScriptRoot 'reset\Reset.ps1') -Action maint-off -Reboot; return "$o" }
    'agent_update' {
      # args.files = [{name:'PlayNAgent.ps1', sha256:'...'}], 관제실이 해시를 함께 보낸다
      $base = 'https://playn.kr/tools/pc-control/'; $out = @()
      foreach ($f in $a.files) {
        $tmp = Join-Path $env:TEMP ('pn-' + [guid]::NewGuid().ToString('N'))
        Invoke-WebRequest -Uri ($base + $f.name) -OutFile $tmp -UseBasicParsing
        $h = (Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower()
        if ($h -ne "$($f.sha256)".ToLower()) { Remove-Item $tmp -Force; throw "$($f.name) 해시 불일치(받은 $h)" }
        $dst = Join-Path $PSScriptRoot $f.name; New-Item -ItemType Directory -Path (Split-Path $dst) -Force | Out-Null
        Move-Item $tmp $dst -Force; $out += "$($f.name) 교체"
        # 임시 폴더에서 옮긴 파일은 SYSTEM 만 읽을 수 있어서 화면 도우미(손님 계정)가 못 읽는다. 폴더 권한을 다시 물려받게 한다
        & icacls $dst /reset /Q 2>$null | Out-Null
      }
      $script:Respawn = $true   # 결과를 보고한 뒤 새 파일로 다시 뜬다
      return ($out -join ', ') + ' → 에이전트 재시작'
    }
    default { throw "모르는 명령: $($c.cmd)" }
  }
}

# 시작할 때 MAC·IP 한 번 확인 (켜기 신호용)
$nic = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object Status -eq 'Up' | Sort-Object -Property LinkSpeed -Descending | Select-Object -First 1
$mac = if ($nic) { $nic.MacAddress } else { $null }
$ip = if ($nic) { (Get-NetIPAddress -InterfaceIndex $nic.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1).IPAddress } else { $null }

# 오래 걸리는 일(게임 업데이트·동기화·진단)은 따로 돌려서 상태 보고가 끊기지 않게 한다
$LONG = @('games_update', 'games_sync', 'diag', 'opt_audit', 'opt_apply', 'frames', 'clean_scan', 'remote_install', 'remote_info', 'clean_apply', 'drv_check', 'drv_apply', 'health', 'win_check', 'win_update', 'app_install', 'app_remove')
$script:Jobs = @()
$here = $PSScriptRoot

function Report($id, $ok, $out) {
  if (-not $id) { Write-PNLog "  (자동) → $(if ($ok) {'성공'} else {'실패'}): $(("$out" -split "`n")[0])"; return }
  Write-PNLog "  #$id → $(if ($ok) {'성공'} else {'실패'}): $out"
  try { Invoke-PNApi @{ action = 'result'; id = $id; ok = $ok; out = "$out" } $cfg | Out-Null } catch { Write-PNLog "결과 보고 실패: $_" }
}

function Start-Long($cmd, $cargs) {
  $mip = $null; if ($cargs -and $cargs.master_ip) { $mip = $cargs.master_ip } elseif ($script:Master) { $mip = $script:Master.lan_ip }
  $game = $null; try { $game = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $KNOWN_GAMES -contains $_.Name } | Select-Object -ExpandProperty Name -Unique)[0] } catch { }
  $aj = if ($cargs) { $cargs | ConvertTo-Json -Compress -Depth 5 } else { '{}' }
  Start-Job -ArgumentList $here, $cmd, $aj, $mip, $game -ScriptBlock {
    param($here, $cmd, $argsJson, $mip, $game)
    . (Join-Path $here 'lib\Common.ps1'); . (Join-Path $here 'lib\Games.ps1'); . (Join-Path $here 'lib\Optimize.ps1'); . (Join-Path $here 'lib\Clean.ps1'); . (Join-Path $here 'lib\Remote.ps1'); . (Join-Path $here 'lib\Drivers.ps1'); . (Join-Path $here 'lib\Health.ps1'); . (Join-Path $here 'lib\Update.ps1')
    $a = $argsJson | ConvertFrom-Json; $cfg = Get-PNConfig; $pub = Get-PNPublicConfig
    function Audit {
      $items = @(Get-PNOptMachine $pub.games_root); $note = ''
      $u = Invoke-PNUserTask 'opt_audit_user' @{} 40
      if ($u.ok) { $j = $u.out | ConvertFrom-Json; $items += @($j) } else { $note = "`n(화면 설정은 못 봤어요: 로그인된 사용자가 없음)" }
      $f = Format-PNOpt $items
      @{ at = (Get-Date).ToString('o'); score = $f.score; bad = $f.bad; bad_auto = $f.bad_auto; bad_manual = $f.bad_manual } | ConvertTo-Json | Set-Content (Join-Path $PN_STATE 'opt.json') -Encoding UTF8
      $f.text + $note
    }
    switch ($cmd) {
      'health' {
        $h = Get-PNHealth; $h | ConvertTo-Json -Depth 6 -Compress | Set-Content (Join-Path $PN_STATE 'health.json') -Encoding UTF8
        Format-PNHealth $h
      }
      'win_check' { Get-PNWinUpdateReport }
      'win_update' { Install-PNWinUpdates }
      'app_install' { Invoke-PNApp "$($a.app)" 'install' }
      'app_remove' { Invoke-PNApp "$($a.app)" 'uninstall' }
      'drv_check' { Get-PNDriverReport }
      'drv_apply' { Install-PNDriverUpdates }
      'games_update' {
        if ($pub.role -ne 'master') { throw '마스터 PC가 아니에요 (나머지 PC는 games_sync)' }
        $mx = 90; if ($a.max_min) { $mx = [int]$a.max_min }
        $r = Invoke-PNUserTask 'launchers_update' @{ max_min = $mx } (($mx + 5) * 60)
        if (-not $r.ok) { throw $r.out }; $r.out
      }
      'games_sync' { if ($pub.role -eq 'master') { '마스터 PC는 동기화하지 않아요' } else { Sync-PNGames $cfg $mip } }
      'diag' {
        $d = & (Join-Path $here 'Diagnose.ps1') -Json
        Invoke-PNApi @{ action = 'event'; kind = 'diag'; msg = '진단 결과'; data = ($d | ConvertFrom-Json) } $cfg | Out-Null
        '진단 결과를 기록에 올림'
      }
      'opt_audit' { Audit }
      'clean_apply' { Remove-PNCleanItems @($a.paths | ForEach-Object { "$_" }) (Join-Path $PN_STATE 'clean-scan.json') }
      'remote_install' { Install-PNRemote }
      'remote_info' { $i = Get-PNRemoteInfo; $i | ConvertTo-Json | Set-Content (Join-Path $PN_STATE 'remote.json') -Encoding UTF8; "RustDesk 설치 $($i.installed) · 접속 번호 $($i.id) · 버전 $($i.ver) · 서비스 $($i.service)" }
      'clean_scan' {
        $d = 30; if ($a.days) { $d = [int]$a.days }
        $r = Get-PNCleanScan $d
        $r | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $PN_STATE 'clean-scan.json') -Encoding UTF8
        Invoke-PNApi @{ action = 'event'; kind = 'clean'; msg = "정리 후보 (${d}일)"; data = @{ days = $d; games = @($r.games); folders = @($r.folders); files = @($r.files | Select-Object -First 80) } } $cfg | Out-Null
        Format-PNCleanScan $r
      }
      'opt_apply' {
        $m = Set-PNOptMachine; $u = Invoke-PNUserTask 'opt_apply_user' @{} 40
        "적용: $($m -join ' / ') / $(if ($u.ok) { $u.out -replace "`n", ' / ' } else { '화면 설정은 로그인 때 적용됨' })`n" + (Audit)
      }
      'frames' {
        $n = $game; if ($a.name) { $n = "$($a.name)" }
        $sec = 60; if ($a.sec) { $sec = [int]$a.sec }
        Measure-PNFrames $here $n $sec
      }
    }
  }
}

$fail = 0; $loopN = 0; $fast = $false; $burstUntil = (Get-Date).AddMinutes(3)
while ($true) {
  try {
    # 끝난 긴 작업 보고
    foreach ($j in @($script:Jobs)) {
      if ($j.job.State -in 'Completed', 'Failed', 'Stopped') {
        $out = (Receive-Job $j.job -ErrorAction SilentlyContinue 2>&1 | Out-String).Trim()
        $ok = ($j.job.State -eq 'Completed') -and -not ($j.job.ChildJobs[0].Error.Count)
        if (-not $ok -and $j.job.ChildJobs[0].Error.Count) { $out = ($out + "`n" + ($j.job.ChildJobs[0].Error | Out-String)).Trim() }
        Report $j.id $ok $out
        Remove-Job $j.job -Force; $script:Jobs = @($script:Jobs | Where-Object { $_.id -ne $j.id })
      }
    }
    $loopN++
    if ($loopN -eq 3 -and -not ($script:Jobs | Where-Object { $_.cmd -like 'opt_*' })) { $script:Jobs += @{ id = 0; cmd = 'opt_audit'; job = (Start-Long 'opt_audit' $null) } }
    $st = Get-Status
    if ($st.user -and $null -eq $st.idle_sec -and ((Get-Date) - $script:HelperKick).TotalSeconds -gt 120) {
      $script:HelperKick = Get-Date
      try {
        $ti = Get-ScheduledTaskInfo -TaskPath '\PlayN\' -TaskName 'UserHelper' -ErrorAction Stop
        Write-PNLog "화면 도우미가 안 돌아 다시 띄움 (마지막 실행 $($ti.LastRunTime), 결과 $($ti.LastTaskResult))"
        Start-ScheduledTask -TaskPath '\PlayN\' -TaskName 'UserHelper'
      } catch { Write-PNLog "화면 도우미 다시 띄우기 실패: $_" }
    }
    $st.beat_sec = $script:Beat
    try { $st.net = (@(Get-NetConnectionProfile | ForEach-Object { "$($_.NetworkCategory)" }) -join ','); $st.public_lan = (Test-PNPublicLan) } catch { }
    $st.task = @($script:Jobs | ForEach-Object { $_.cmd }) -join ','
    $r = Invoke-PNApi @{ action = 'beat'; ver = $PN_VER; mode = $mode; status = $st; mac = $mac; lan_ip = $ip; guide_v = $script:GuideV } $cfg
    $script:Room = $r.room; $script:Master = $r.master; $fail = 0; $fast = [bool]$r.fast
    Clear-PNNet; if ($r.beat) { $script:Beat = [math]::Max(60, [math]::Min(300, [int]$r.beat)) }
    # 꺼지면 다시 켤 프로그램 목록 (관제실에서 정한다). 화면 도우미가 읽어서 지킨다
    $wj = ConvertTo-Json @($r.watch | Where-Object { $_ }) -Depth 3 -Compress
    if ($wj -ne $script:WatchJson) { Set-Content (Join-Path $PN_STATE 'watch.json') -Value $wj -Encoding UTF8; $script:WatchJson = $wj }
    # 손님 도우미 창이 읽는 파일 (지점 안내, 이용 시간, PC 사양). state 폴더는 손님 계정도 읽을 수 있다
    try {
      if ($r.guide) { ($r.guide | ConvertTo-Json -Depth 8) | Set-Content (Join-Path $PN_STATE 'guide.json') -Encoding UTF8; $script:GuideV = "$($r.guide.v)" }
      (@{ branch = "$($r.branch)"; room = $r.room; spec = $specs; monitors_expected = $monExpected; at = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Depth 6) | Set-Content (Join-Path $PN_STATE 'room.json') -Encoding UTF8
    } catch { }
    if (@($r.commands).Count) { $burstUntil = (Get-Date).AddMinutes(3) }   # 명령을 받은 뒤 3분은 자주 확인
    foreach ($c in @($r.commands)) {
      if (-not $c) { continue }
      Write-PNLog "명령 #$($c.id) $($c.cmd)"
      if ($LONG -contains $c.cmd) {
        if ($script:Jobs | Where-Object { $_.cmd -eq $c.cmd }) { Report $c.id $false '같은 작업이 이미 돌고 있어요'; continue }
        $job = Start-Long $c.cmd $c.args
        $script:Jobs += @{ id = $c.id; cmd = $c.cmd; job = $job }
        continue
      }
      $ok = $true; $out = ''
      try { $out = Invoke-Command1 $c } catch { $ok = $false; $out = "$_" }
      Report $c.id $ok $out
      if ($script:Respawn) {
        Write-PNLog '새 파일로 에이전트 다시 시작'
        Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`""
        exit 0
      }
    }
  } catch {
    $fail++
    if ($fail -le 3 -or $fail % 30 -eq 0) { Write-PNLog "서버 연결 실패($fail): $_" }
  }
  # 평소 5분, 관제실 화면이 열려 있거나 명령 직후·작업 중엔 15초, 서버가 안 잡히면 5분
  $wait = $(if ($fail -gt 5) { 300 } elseif ($fast -or (Get-Date) -lt $burstUntil -or $script:Jobs.Count) { 15 } else { $script:Beat })
  # 5초씩 끊어 기다린다. 시계가 갑자기 뛰었으면 절전에서 깨어난 것이라 바로 보고하고 화면을 켠다
  $t0 = Get-Date; $prev = $t0
  while (((Get-Date) - $t0).TotalSeconds -lt $wait) {
    Start-Sleep -Seconds 5; $nowT = Get-Date
    if (($nowT - $prev).TotalSeconds -gt 60) {
      Write-PNLog '절전에서 깨어남'; $burstUntil = $nowT.AddMinutes(3); $script:WokeAt = $nowT; Reset-PNNetMiss
      try { [void](Invoke-PNUserTask 'screen_on' @{} 15) } catch { }
      Start-Sleep -Seconds 10   # 랜이 다시 붙을 시간
      break
    }
    $prev = $nowT
    Send-PNEvtFiles
    if (($nowT - $script:NetAt).TotalSeconds -ge 30) { $script:NetAt = $nowT; try { Update-PNNet } catch { } }
  }
}
