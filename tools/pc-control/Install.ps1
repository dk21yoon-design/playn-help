# Play N Control - 설치 (매장 PC마다 한 번, 관리자 PowerShell)
#   powershell -ExecutionPolicy Bypass -File Install.ps1
#   지우기: powershell -ExecutionPolicy Bypass -File Install.ps1 -Uninstall
# 정비(원본) 모드에서 설치하면 초기화 모드에서도 계속 남는다
param([switch]$Uninstall, [string]$Device, [string]$Token, [ValidateSet('master', 'client')][string]$Role, [string]$GamesRoot, [string]$SyncPass, [switch]$SoftClean, [switch]$Quick)
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
. (Join-Path $src 'lib\Common.ps1')

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw '관리자 PowerShell 에서 실행해 주세요 (시작 → PowerShell 우클릭 → 관리자 권한으로 실행)' }
$usersGroup = ([Security.Principal.SecurityIdentifier]'S-1-5-32-545').Translate([Security.Principal.NTAccount]).Value
$adminsGroup = ([Security.Principal.SecurityIdentifier]'S-1-5-32-544').Translate([Security.Principal.NTAccount]).Value
$SYNC_USER = 'playnsync'

if ($Uninstall) {
  'Agent', 'UserHelper', 'HostBoot' | ForEach-Object { Unregister-ScheduledTask -TaskPath '\PlayN\' -TaskName $_ -Confirm:$false -ErrorAction SilentlyContinue }
  'PlayNGames', 'PlayNRiotMeta' | ForEach-Object { Get-SmbShare -Name $_ -ErrorAction SilentlyContinue | Remove-SmbShare -Force }
  Get-LocalUser -Name $SYNC_USER -ErrorAction SilentlyContinue | Remove-LocalUser
  Remove-Item $PN_ROOT -Recurse -Force -ErrorAction SilentlyContinue
  '제거 완료 (초기화 엔진 C:\PlayN\vhd 는 그대로 둠)'; return
}

Write-Host '=== Play N Control 설치 ===' -ForegroundColor Yellow
if (-not $Device) { $Device = Read-Host 'PC 아이디 (관제실 PC 관리에서 등록한 이름, 예: hongdae-1)' }
if (-not $Token) { $Token = Read-Host 'PC 토큰 (등록할 때 한 번 보여준 값 붙여넣기)' }
if ($Quick) {
  # 한 줄 설치: 묻지 않고 기본값으로 (공유 없는 일반 PC, 게임 폴더 비움, 흔적 지우기 끔)
  if (-not $Role) { $Role = 'client' }
  if (-not $SyncPass) { $rb = New-Object byte[] 18; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($rb); $SyncPass = [Convert]::ToBase64String($rb) }
}
if (-not $Role) { $Role = $(if ((Read-Host '이 PC가 게임 업데이트 기준(마스터) PC인가요? (y/n)') -match '^[yY]') { 'master' } else { 'client' }) }
if (-not $GamesRoot -and -not $Quick) {
  $guess = @('D:\Games', 'P:\Games', 'D:\') | Where-Object { Test-Path $_ } | Select-Object -First 1
  $GamesRoot = Read-Host "게임 폴더 (지점 PC 모두 같은 경로, 엔터=$guess)"; if (-not $GamesRoot) { $GamesRoot = $guess }
}
if (-not $SyncPass) { $SyncPass = Read-Host '게임 동기화 비밀번호 (같은 지점 PC 모두 같은 값, 12자 이상)' }
if ($SyncPass.Length -lt 12) { throw '동기화 비밀번호는 12자 이상' }
if (-not $Quick -and -not $PSBoundParameters.ContainsKey('SoftClean')) { $SoftClean = [bool]((Read-Host '부팅 때 손님 로그인 흔적 지우기(초기화 엔진 안 쓰는 PC용)? (y/n)') -match '^[yY]') }

# 손님이 쓰는 계정이 관리자면 토큰·설정을 볼 수 있다 → 경고만 (계정 정리는 사장님 결정)
try {
  $auto = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon').DefaultUserName
  if ($auto -and (Get-LocalGroupMember -SID 'S-1-5-32-544' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "\\$([regex]::Escape($auto))$" })) {
    Write-Host "주의: 자동 로그인 계정 '$auto' 가 관리자입니다. 손님용은 표준 사용자 계정을 권장해요 (README '손님 계정' 참고)." -ForegroundColor Yellow
  }
} catch { }

# 1) 파일 복사
Write-Host '1/7 파일 복사'
New-Item -ItemType Directory -Path $PN_BIN, $PN_STATE, $PN_LOG -Force | Out-Null
if ((Resolve-Path $src).Path.TrimEnd('\') -ne $PN_BIN) { Copy-Item (Join-Path $src '*') $PN_BIN -Recurse -Force -Exclude '*.md', '*.zip' }
else { Write-Host '   (설치 폴더에서 바로 실행: 복사 건너뜀)' }

# 2) 설정: 비밀(토큰·동기화 비번)은 SYSTEM·관리자만, 공개 설정은 손님 계정도 읽기
Write-Host '2/7 설정 저장'
$cfgPath = Join-Path $PN_ROOT 'config.json'
@{ device = $Device.Trim().ToLower(); token = $Token.Trim(); api = $PN_API_DEFAULT; sync_user = $SYNC_USER; sync_pass = $SyncPass; games_root = $GamesRoot } | ConvertTo-Json | Set-Content $cfgPath -Encoding UTF8
& icacls $cfgPath /inheritance:r /grant:r 'SYSTEM:F' "${adminsGroup}:F" | Out-Null
@{ role = $Role; games_root = $GamesRoot; soft_clean = [bool]$SoftClean; opt_on_logon = $true; launchers = $null } | ConvertTo-Json | Set-Content (Join-Path $PN_ROOT 'public.json') -Encoding UTF8
& icacls $PN_STATE /grant "${usersGroup}:(OI)(CI)M" | Out-Null

# 3) 서버 연결 확인
Write-Host '3/7 서버 연결 확인'
try {
  $r = Invoke-PNApi @{ action = 'event'; kind = 'install'; msg = "설치 v$PN_VER (역할 $Role, 게임 $GamesRoot)" } (Get-PNConfig)
  if (-not $r.ok) { throw ($r | ConvertTo-Json) }
  Write-Host '   서버 연결 OK' -ForegroundColor Green
} catch { throw "서버 연결 실패 (아이디·토큰 확인): $_" }

# 4) 전원·원격 켜기
Write-Host '4/7 전원·원격 켜기(WOL) 설정'
& powercfg /h off
& powercfg /change standby-timeout-ac 0
foreach ($n in (Get-NetAdapter -Physical | Where-Object Status -eq 'Up')) {
  try { Set-NetAdapterPowerManagement -Name $n.Name -WakeOnMagicPacket Enabled -ErrorAction Stop } catch { Write-Host "   $($n.Name): 윈도우 WOL 설정 실패($_)" }
  Get-NetAdapterAdvancedProperty -Name $n.Name -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match 'Wake on Magic|Magic Packet|매직 패킷' } | ForEach-Object {
    $v = @($_.ValidDisplayValues) | Where-Object { $_ -match 'Enabled|사용' } | Select-Object -First 1
    if ($v) { Set-NetAdapterAdvancedProperty -Name $n.Name -DisplayName $_.DisplayName -DisplayValue $v -ErrorAction SilentlyContinue }
  }
}
# 손님이 쓰는 중에 윈도우가 마음대로 재부팅하지 않게 + 업데이트가 게임 중에 대역폭을 먹지 않게
$au = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU'; New-Item -Path $au -Force | Out-Null
Set-ItemProperty -Path $au -Name 'NoAutoRebootWithLoggedOnUsers' -Value 1 -Type DWord
$do = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization'; New-Item -Path $do -Force | Out-Null
Set-ItemProperty -Path $do -Name 'DODownloadMode' -Value 1 -Type DWord        # 같은 매장 PC끼리만 업데이트 나눠 받기
# VHDX 부팅 때 디스크를 최대 크기까지 미리 늘리지 않게 (C: 여유 공간 절약, 초기화 엔진용)
$fd = 'HKLM:\SYSTEM\CurrentControlSet\Services\FsDepends\Parameters'
if (Test-Path $fd) { Set-ItemProperty -Path $fd -Name 'VirtualDiskExpandOnMount' -Value 4 -Type DWord }
& w32tm /resync /force 2>$null | Out-Null
if (Test-PNPublicLan) {
  # 공유기 없이 인터넷에 직접 물린 PC: 방화벽이 가장 닫힌 '공용'으로 둔다
  Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Public -ErrorAction SilentlyContinue
  Write-Host '   주의: 이 PC는 공유기 없이 인터넷에 직접 연결돼 있어요. 네트워크를 공용으로 두고 공유는 만들지 않습니다.' -ForegroundColor Yellow
} else { Get-NetConnectionProfile | Where-Object NetworkCategory -eq 'Public' | Set-NetConnectionProfile -NetworkCategory Private -ErrorAction SilentlyContinue }

# 5) 마스터 PC: 게임 폴더 공유 (읽기 전용, 전용 계정)
if ($Role -eq 'master' -and (Test-PNPublicLan)) {
  Write-Host '5/7 게임 폴더 공유 건너뜀: 공유기 없이 인터넷에 직접 연결된 PC라 공유를 만들면 바깥에 노출돼요 (공유기 설치 뒤 다시 설치)' -ForegroundColor Yellow
} elseif ($Role -eq 'master') {
  Write-Host '5/7 게임 폴더 공유(마스터)'
  $sec = ConvertTo-SecureString $SyncPass -AsPlainText -Force
  if (Get-LocalUser -Name $SYNC_USER -ErrorAction SilentlyContinue) { Set-LocalUser -Name $SYNC_USER -Password $sec }
  else { New-LocalUser -Name $SYNC_USER -Password $sec -PasswordNeverExpires -UserMayNotChangePassword -Description 'Play N 게임 동기화 전용' | Out-Null }
  # 로그인 화면에 안 보이게
  $k = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon\SpecialAccounts\UserList'
  New-Item -Path $k -Force | Out-Null; New-ItemProperty -Path $k -Name $SYNC_USER -Value 0 -PropertyType DWord -Force | Out-Null
  Get-SmbShare -Name 'PlayNGames' -ErrorAction SilentlyContinue | Remove-SmbShare -Force
  New-SmbShare -Name 'PlayNGames' -Path $GamesRoot -ReadAccess "$env:COMPUTERNAME\$SYNC_USER" | Out-Null
  & icacls $GamesRoot /grant "${SYNC_USER}:(OI)(CI)RX" | Out-Null
  $riotMeta = 'C:\ProgramData\Riot Games'
  if (Test-Path $riotMeta) {
    Get-SmbShare -Name 'PlayNRiotMeta' -ErrorAction SilentlyContinue | Remove-SmbShare -Force
    New-SmbShare -Name 'PlayNRiotMeta' -Path $riotMeta -ReadAccess "$env:COMPUTERNAME\$SYNC_USER" | Out-Null
    & icacls $riotMeta /grant "${SYNC_USER}:(OI)(CI)RX" | Out-Null
  }
  Set-NetFirewallRule -Group '@FirewallAPI.dll,-28502' -Profile Private -Enabled True -ErrorAction SilentlyContinue   # 파일 및 프린터 공유
} else { Write-Host '5/7 (클라이언트: 공유 없음)' }

# 6) 예약 작업 등록
Write-Host '6/7 자동 실행 등록'
$ps = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
$sys = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$a1 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PN_BIN\PlayNAgent.ps1`""
Register-ScheduledTask -TaskPath '\PlayN\' -TaskName 'Agent' -Action $a1 -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $sys -Settings $set -Force | Out-Null
$a3 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PN_BIN\reset\Reset.ps1`" -Action host-boot"
Register-ScheduledTask -TaskPath '\PlayN\' -TaskName 'HostBoot' -Action $a3 -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $sys -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)) -Force | Out-Null
# 화면 도우미: 로그인한 사람 세션에서 숨은 창으로 (conhost --headless 로 창 깜빡임 없앰)
$usr = New-ScheduledTaskPrincipal -GroupId $usersGroup -RunLevel Limited
$a2 = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" -Argument "--headless `"$ps`" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PN_BIN\UserHelper.ps1`""
Register-ScheduledTask -TaskPath '\PlayN\' -TaskName 'UserHelper' -Action $a2 -Trigger (New-ScheduledTaskTrigger -AtLogOn) -Principal $usr -Settings $set -Force | Out-Null

# 7) 지금 모니터 배치를 "정답"으로 저장하고 시작
Write-Host '7/7 지금 모니터 배치 저장 + 시작'
try { . (Join-Path $PN_BIN 'lib\Display.ps1'); Save-PlayNDisplay (Join-Path $PN_ROOT 'display-profile.json') | Write-Host } catch { Write-Host "   모니터 저장 실패: $_ (관제실에서 '모니터 배치 저장'으로 다시)" }
& icacls (Join-Path $PN_ROOT 'display-profile.json') /grant "${usersGroup}:M" 2>$null | Out-Null
Start-ScheduledTask -TaskPath '\PlayN\' -TaskName 'Agent'
Start-ScheduledTask -TaskPath '\PlayN\' -TaskName 'UserHelper' -ErrorAction SilentlyContinue
Start-Sleep -Seconds 25
$log = Get-ChildItem $PN_LOG -Filter 'agent-*.log' | Sort-Object LastWriteTime | Select-Object -Last 1
Write-Host '--- 에이전트 로그 ---'; if ($log) { Get-Content $log.FullName -Tail 6 }
Write-Host "설치 완료. 관제실 → PC 관리에서 $Device 가 '켜짐'으로 보이면 성공" -ForegroundColor Green
