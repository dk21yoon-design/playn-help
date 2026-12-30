# Play N Control - 게임 최적화 점검·적용
# 원칙: 마이크로소프트·제조사가 문서로 밝힌 설정, PC방에서 기본으로 맞추는 설정만 다룬다.
#       효과가 검증 안 된 레지스트리 "꿀팁"(타이머 해상도·네트워크 스로틀 등)은 넣지 않는다.
# 기계 설정(전원·HAGS·사양 점검)은 SYSTEM 에이전트가, 사용자 설정(주사율·마우스·고정키·게임 모드)은 화면 도우미가 맡는다.

function New-PNOptItem($id, $name, $cur, $want, $ok, $fix, $why) {
  # ok: $true 통과 / $false 고쳐야 함 / $null 참고.  fix: auto(프로그램이 고침) / manual(사람 손) / none
  [pscustomobject]@{ id = $id; name = $name; cur = "$cur"; want = "$want"; ok = $ok; fix = $fix; why = $why }
}

function Get-PNSpecs {
  $s = [ordered]@{}
  try {
    $s.cpu = ((Get-CimInstance Win32_Processor | Select-Object -First 1).Name -replace '\s+', ' ').Trim()
    $s.gpu = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Remote|Virtual|Parsec|Meta' } | ForEach-Object { $_.Name }) -join ' + '
    $mem = @(Get-CimInstance Win32_PhysicalMemory)
    $s.ram_gb = [int][math]::Round((($mem | Measure-Object Capacity -Sum).Sum) / 1GB)
    $s.ram_sticks = $mem.Count
    $s.ram_mhz = [int](($mem | Measure-Object ConfiguredClockSpeed -Minimum).Minimum)
    $bb = Get-CimInstance Win32_BaseBoard; $s.board = "$($bb.Manufacturer) $($bb.Product)".Trim()
  } catch { }
  $s
}

# ── 기계 설정 점검 (읽기만)
function Get-PNOptMachine([string]$GamesRoot) {
  $items = @()
  # 전원 관리 옵션
  $act = (& powercfg /getactivescheme 2>$null) -join ' '
  $guid = [regex]::Match($act, '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}').Value.ToLower()
  $hi = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'; $bal = '381b4222-f694-41f0-9685-ff5bb260df2e'; $save = 'a1841308-3541-4fab-bc81-f71556f20b4a'
  $pname = if ($guid -eq $hi) { '고성능' } elseif ($guid -eq $bal) { '균형 조정' } elseif ($guid -eq $save) { '절전' } else { '사용자 지정/최고 성능' }
  $items += New-PNOptItem 'power' '전원 관리 옵션' $pname '고성능' ($guid -ne $bal -and $guid -ne $save) 'auto' '균형·절전은 CPU 클럭을 낮춰 순간 프레임이 떨어질 수 있음'
  # 하드웨어 가속 GPU 예약 (HAGS)
  $h = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers' -ErrorAction SilentlyContinue).HwSchMode
  $items += New-PNOptItem 'hags' '하드웨어 가속 GPU 예약' $(if ($h -eq 2) { '켜짐' } elseif ($h -eq 1) { '꺼짐' } else { '드라이버 기본값' }) '켜짐' ($h -eq 2) 'auto' 'DLSS 프레임 생성에 필요, 재부팅 뒤 적용'
  # 그래픽 드라이버 날짜
  foreach ($g in @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'NVIDIA|Radeon RX|Arc' })) {
    $days = if ($g.DriverDate) { [int]((Get-Date) - $g.DriverDate).TotalDays } else { $null }
    $items += New-PNOptItem 'gpudrv' "그래픽 드라이버 ($($g.Name))" "$($g.DriverVersion) · $days 일 전" '6개월 안' ($null -ne $days -and $days -le 180) 'manual' '새 게임·패치 최적화는 드라이버로 들어옴. 정비 모드에서 업데이트'
  }
  # 램: XMP/EXPO, 듀얼 채널
  $mem = @(Get-CimInstance Win32_PhysicalMemory)
  if ($mem.Count) {
    $cfg = [int](($mem | Measure-Object ConfiguredClockSpeed -Minimum).Minimum); $rated = [int](($mem | Measure-Object Speed -Maximum).Maximum)
    $type = [int]$mem[0].SMBIOSMemoryType   # 26=DDR4, 34=DDR5
    $base = if ($type -eq 34) { 4800 } else { 2666 }
    $ok = if ($rated -gt $cfg) { $false } elseif ($cfg -le $base) { $null } else { $true }
    $items += New-PNOptItem 'xmp' '램 속도 (XMP/EXPO)' "${cfg}MHz (표기 ${rated}MHz)" '램 표기 속도' $ok 'manual' $(if ($ok -eq $true) { '정상' } else { '기본 속도로 도는 것으로 보임 → BIOS에서 XMP/EXPO 켜면 최저 프레임이 오름' })
    $items += New-PNOptItem 'dual' '램 듀얼 채널' "$($mem.Count)개" '2개 이상' ($mem.Count -ge 2) 'manual' '램 1개면 프레임이 크게 떨어짐'
  }
  # 랜 속도
  foreach ($n in @(Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object Status -eq 'Up')) {
    $items += New-PNOptItem 'lan' "랜 속도 ($($n.Name))" $n.LinkSpeed '1Gbps 이상' ($n.LinkSpeed -match 'Gbps') 'manual' '100Mbps면 랜선·포트 불량 의심'
  }
  # 게임 폴더 저장장치
  if ($GamesRoot -and (Test-Path $GamesRoot)) {
    try {
      $dl = (Split-Path $GamesRoot -Qualifier).TrimEnd(':')
      $pd = Get-Partition -DriveLetter $dl -ErrorAction Stop | Get-Disk | Get-PhysicalDisk
      $items += New-PNOptItem 'gamedisk' '게임 저장장치' "$($pd.FriendlyName) $($pd.MediaType)" 'SSD' ("$($pd.MediaType)" -ne 'HDD') 'manual' 'HDD면 로딩이 길고 맵 이동 때 끊김'
      $free = [int]((Get-Volume -DriveLetter $dl).SizeRemaining / 1GB)
      $items += New-PNOptItem 'gamefree' '게임 드라이브 여유' "${free}GB" '30GB 이상' ($free -ge 30) 'manual' '패치 받을 자리가 없으면 업데이트 실패'
    } catch { }
  }
  # 보안 기능 (성능과 뱅가드 사이 선택)
  $dg = Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard -ErrorAction SilentlyContinue
  if ($dg) {
    $hvci = @($dg.SecurityServicesRunning) -contains 2
    $items += New-PNOptItem 'hvci' '메모리 무결성(VBS)' $(if ($hvci) { '켜짐' } else { '꺼짐' }) '사장님 결정' $null 'none' '켜면 뱅가드 온디맨드 조건 충족, 끄면 프레임이 조금 오름. 롤·발로란트 위주면 켜 둠'
  }
  # 시작 프로그램
  $st = @(Get-CimInstance Win32_StartupCommand -ErrorAction SilentlyContinue | Where-Object { $_.Command -notmatch 'PlayN|SecurityHealth|RtkAudUService' })
  $items += New-PNOptItem 'startup' '시작 프로그램' "$($st.Count)개: $((($st | Select-Object -First 8).Name) -join ', ')" '6개 이하' ($st.Count -le 6) 'manual' '런처가 전부 자동 실행되면 부팅이 느리고 게임 중 업데이트가 돎'
  # 지금 GPU 온도
  $nv = 'C:\Windows\System32\nvidia-smi.exe'
  if (Test-Path $nv) {
    try { $t = [int]((& $nv --query-gpu=temperature.gpu --format=csv,noheader,nounits) | Select-Object -First 1)
      $items += New-PNOptItem 'gputemp' 'GPU 온도(지금)' "${t}℃" '85℃ 미만' ($t -lt 85) 'manual' '높으면 먼지 청소·팬 확인. 게임 중 온도는 관제실 카드에서 확인' } catch { }
  }
  $items
}

function Set-PNOptMachine {
  $log = @()
  $hi = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'
  & powercfg /setactive $hi 2>$null
  if ($LASTEXITCODE -ne 0) {
    # 모던 대기 PC는 고성능이 숨겨져 있다 → 복제해서 쓴다
    $o = (& powercfg /duplicatescheme $hi 2>$null) -join ' '
    $g = [regex]::Match($o, '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}').Value
    if ($g) { & powercfg /setactive $g 2>$null }
  }
  $log += "전원: 고성능 적용(코드 $LASTEXITCODE)"
  & powercfg /change standby-timeout-ac 0
  # USB 선택적 절전 끔 (마우스·키보드·헤드셋 끊김 방지)
  & powercfg /setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 0 2>$null
  & powercfg /setactive SCHEME_CURRENT 2>$null
  $log += 'USB 선택적 절전 끔'
  $k = 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers'
  if ((Get-ItemProperty $k -ErrorAction SilentlyContinue).HwSchMode -ne 2) {
    try { Set-ItemProperty -Path $k -Name HwSchMode -Value 2 -Type DWord -ErrorAction Stop; $log += '하드웨어 가속 GPU 예약 켬 (재부팅 뒤 적용)' }
    catch { $log += '하드웨어 가속 GPU 예약: 못 바꿈(관리자 권한 필요)' }
  }
  $log
}

# ── 사용자 설정 (로그인한 계정 세션에서 실행)
if (-not ('PNMouse' -as [type])) {
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class PNMouse {
  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint a, uint b, int[] p, uint f);
  public static bool AccelOff() { return SystemParametersInfo(0x0004, 0, new int[] { 0, 0, 0 }, 3); }
}
'@
}

function Get-PNOptUser {
  $items = @()
  $mons = @(Get-PlayNMonitors)
  $dgpu = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -match 'NVIDIA|Radeon RX|Arc' }).Count -gt 0
  foreach ($m in $mons) {
    $items += New-PNOptItem 'hz' "주사율 $($m.Name -replace '\\\\\.\\', '')" "$($m.W)x$($m.H) $($m.Hz)Hz" "$($m.MaxHz)Hz" ($m.Hz -ge $m.MaxHz) 'auto' '모니터가 낼 수 있는 최고 주사율로'
    if ($dgpu -and $m.Adapter -match 'Intel\(R\).*Graphics|Radeon\(TM\) Graphics|AMD Radeon Graphics$|UHD Graphics') {
      $items += New-PNOptItem 'igpu' "모니터 연결 위치 $($m.Name -replace '\\\\\.\\', '')" $m.Adapter '그래픽카드 단자' $false 'manual' '케이블이 메인보드 단자에 꽂혀 있음 → 그래픽카드 단자로 옮겨야 제 성능'
    }
  }
  $ms = Get-ItemProperty 'HKCU:\Control Panel\Mouse' -ErrorAction SilentlyContinue
  $items += New-PNOptItem 'mouse' '마우스 가속(포인터 정확도 향상)' $(if ("$($ms.MouseSpeed)" -eq '0') { '꺼짐' } else { '켜짐' }) '꺼짐' ("$($ms.MouseSpeed)" -eq '0') 'auto' 'FPS 조준이 일정해짐'
  $sk = (Get-ItemProperty 'HKCU:\Control Panel\Accessibility\StickyKeys' -ErrorAction SilentlyContinue).Flags
  $items += New-PNOptItem 'sticky' '고정 키 단축키(Shift 5번)' $(if ("$sk" -eq '506') { '꺼짐' } else { '켜짐' }) '꺼짐' ("$sk" -eq '506') 'auto' '게임 중 Shift 연타 때 창이 뜨는 것 방지 (다음 로그인부터)'
  $gm = (Get-ItemProperty 'HKCU:\Software\Microsoft\GameBar' -ErrorAction SilentlyContinue).AutoGameModeEnabled
  $items += New-PNOptItem 'gamemode' '게임 모드' $(if ($gm -eq 0) { '꺼짐' } else { '켜짐' }) '켜짐' ($gm -ne 0) 'auto' '게임 중 윈도우 업데이트 설치·알림을 미룸'
  $hc = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR' -ErrorAction SilentlyContinue).HistoricalCaptureEnabled
  $items += New-PNOptItem 'bgrec' '백그라운드 녹화' $(if ($hc -eq 1) { '켜짐' } else { '꺼짐' }) '꺼짐' ($hc -ne 1) 'auto' '항상 녹화하면 프레임 손해 (직접 누르는 녹화는 그대로 됨)'
  $dx = "$((Get-ItemProperty 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences' -ErrorAction SilentlyContinue).DirectXUserGlobalSettings)"
  $items += New-PNOptItem 'windowed' '창 모드 게임 최적화' $(if ($dx -match 'SwapEffectUpgradeEnable=1') { '켜짐' } else { '꺼짐' }) '켜짐' ($dx -match 'SwapEffectUpgradeEnable=1') 'auto' '테두리 없는 창 모드의 입력 지연을 줄임 (윈도우 11 공식 기능)'
  $items
}

function Set-PNOptUser {
  $log = @()
  # 주사율: 해상도는 그대로 두고 최고 주사율로
  foreach ($m in @(Get-PlayNMonitors)) {
    if ($m.MaxHz -gt $m.Hz) { $r = [PlayN.Disp]::SetMode($m.Name, $m.W, $m.H, $m.MaxHz); $log += "$($m.Name) $($m.Hz)→$($m.MaxHz)Hz(코드 $r)" }
  }
  $k = 'HKCU:\Control Panel\Mouse'
  if ("$((Get-ItemProperty $k).MouseSpeed)" -ne '0') {
    Set-ItemProperty $k -Name MouseSpeed -Value '0'; Set-ItemProperty $k -Name MouseThreshold1 -Value '0'; Set-ItemProperty $k -Name MouseThreshold2 -Value '0'
    [void][PNMouse]::AccelOff(); $log += '마우스 가속 끔'
  }
  foreach ($p in @(@('StickyKeys', '506'), @('ToggleKeys', '58'), @('Keyboard Response', '122'))) {
    $kk = "HKCU:\Control Panel\Accessibility\$($p[0])"
    if (-not (Test-Path $kk)) { New-Item $kk -Force | Out-Null }
    if ("$((Get-ItemProperty $kk -ErrorAction SilentlyContinue).Flags)" -ne $p[1]) { Set-ItemProperty $kk -Name Flags -Value $p[1]; $log += "$($p[0]) 단축키 끔" }
  }
  $gb = 'HKCU:\Software\Microsoft\GameBar'; if (-not (Test-Path $gb)) { New-Item $gb -Force | Out-Null }
  if ((Get-ItemProperty $gb -ErrorAction SilentlyContinue).AutoGameModeEnabled -eq 0) { Set-ItemProperty $gb -Name AutoGameModeEnabled -Value 1 -Type DWord; $log += '게임 모드 켬' }
  $dv = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR'; if (-not (Test-Path $dv)) { New-Item $dv -Force | Out-Null }
  if ((Get-ItemProperty $dv -ErrorAction SilentlyContinue).HistoricalCaptureEnabled -eq 1) { Set-ItemProperty $dv -Name HistoricalCaptureEnabled -Value 0 -Type DWord; $log += '백그라운드 녹화 끔' }
  $ug = 'HKCU:\Software\Microsoft\DirectX\UserGpuPreferences'; if (-not (Test-Path $ug)) { New-Item $ug -Force | Out-Null }
  $dx = "$((Get-ItemProperty $ug -ErrorAction SilentlyContinue).DirectXUserGlobalSettings)"
  if ($dx -notmatch 'SwapEffectUpgradeEnable=1') {
    $dx = ($dx -replace 'SwapEffectUpgradeEnable=\d;?', '') + 'SwapEffectUpgradeEnable=1;'
    Set-ItemProperty $ug -Name DirectXUserGlobalSettings -Value $dx; $log += '창 모드 게임 최적화 켬'
  }
  if (-not $log) { $log = @('바꿀 것 없음') }
  $log
}

function Format-PNOpt($items) {
  $mark = { param($i) if ($i.ok -eq $true) { 'O' } elseif ($i.ok -eq $false) { if ($i.fix -eq 'auto') { 'X 자동' } else { 'X 손' } } else { '-' } }
  $bad = @($items | Where-Object { $_.ok -eq $false }); $judged = @($items | Where-Object { $null -ne $_.ok })
  $score = if ($judged.Count) { [int](100 * ($judged.Count - $bad.Count) / $judged.Count) } else { 0 }
  $lines = @("최적화 점수 ${score}점 ($($judged.Count - $bad.Count)/$($judged.Count))")
  foreach ($i in $items) { $lines += "[$(& $mark $i)] $($i.name): $($i.cur)" + $(if ($i.ok -ne $true) { " → $($i.want) · $($i.why)" } else { '' }) }
  [pscustomobject]@{ score = $score; bad = @($bad | ForEach-Object { $_.name }); bad_auto = @($bad | Where-Object fix -eq 'auto').Count; bad_manual = @($bad | Where-Object fix -eq 'manual').Count; text = ($lines -join "`n") }
}

# ── 프레임 측정: 인텔 PresentMon(무료·공개)으로 실행 중인 게임의 프레임 시간을 잰다. 관리자 권한 필요
function Measure-PNFrames([string]$BinDir, [string]$ProcName, [int]$Seconds = 60) {
  $exe = Get-ChildItem (Join-Path $BinDir 'tools') -Filter 'PresentMon*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $exe) {
    # 인텔 공식 깃허브 릴리스에서 정해 둔 버전만 받고, 파일 지문이 맞을 때만 쓴다
    $td = Join-Path $BinDir 'tools'; New-Item -ItemType Directory -Path $td -Force | Out-Null
    $dst = Join-Path $td 'PresentMon-2.6.1-x64.exe'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri 'https://github.com/GameTechDev/PresentMon/releases/download/v2.6.1/PresentMon-2.6.1-x64.exe' -OutFile $dst -UseBasicParsing
    if ((Get-FileHash $dst -Algorithm SHA256).Hash.ToLower() -ne '809c339627136cb618b1c702a330045614d90bed42a9a4c74f0d817d8142845a') { Remove-Item $dst -Force; throw '측정 도구 파일 지문이 달라 쓰지 않았어요' }
    $exe = Get-Item $dst
  }
  if (-not $ProcName) { throw '실행 중인 게임을 못 찾았어요 (게임을 켠 뒤 다시)' }
  $csv = Join-Path $env:TEMP ('pn-frames-' + [guid]::NewGuid().ToString('N') + '.csv')
  $pn = if ($ProcName -match '\.exe$') { $ProcName } else { "$ProcName.exe" }
  & $exe.FullName --process_name $pn --output_file $csv --timed $Seconds --terminate_after_timed --no_console_stats --v1_metrics --stop_existing_session --session_name PlayNFrames 2>&1 | Out-Null
  if (-not (Test-Path $csv)) { throw 'PresentMon이 결과 파일을 만들지 못했어요' }
  try {
    $ft = @(Import-Csv $csv | ForEach-Object { [double]$_.MsBetweenPresents } | Where-Object { $_ -gt 0 })
    if ($ft.Count -lt 100) { throw "프레임이 너무 적게 잡혔어요($($ft.Count)개). 게임 화면이 떠 있는지 확인" }
    $sorted = $ft | Sort-Object
    $avg = ($ft | Measure-Object -Average).Average; $med = $sorted[[int]($sorted.Count / 2)]
    $p99 = $sorted[[int]($sorted.Count * 0.99) - 1]; $p999 = $sorted[[math]::Max(0, [int]($sorted.Count * 0.999) - 1)]
    $stutter = @($ft | Where-Object { $_ -gt ($med * 2.5) -and $_ -gt 20 }).Count
    $low1 = [int](1000 / $p99); $avgFps = [int](1000 / $avg)
    $verdict = if ($stutter -gt ($Seconds / 2)) { '끊김 많음' } elseif ($low1 -lt $avgFps * 0.5) { '순간 끊김 있음' } else { '안정' }
    "$pn ${Seconds}초: 평균 ${avgFps}fps · 하위 1% ${low1}fps · 하위 0.1% $([int](1000 / $p999))fps · 튀는 프레임 ${stutter}번 → $verdict"
  } finally { Remove-Item $csv -Force -ErrorAction SilentlyContinue }
}
