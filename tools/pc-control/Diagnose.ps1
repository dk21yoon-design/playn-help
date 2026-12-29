# Play N Control - PC 진단 (읽기만 함, 아무것도 바꾸지 않음)
# 매장 PC마다 한 번 실행 → 초기화 엔진·뱅가드·원격 켜기를 이 PC에 쓸 수 있는지 판정
#   관리자 PowerShell:  powershell -ExecutionPolicy Bypass -File Diagnose.ps1
#   결과는 바탕화면 PlayN-진단-<컴퓨터이름>.txt / .json 으로도 저장
param([switch]$Json)
$ErrorActionPreference = 'SilentlyContinue'
$r = [ordered]@{}; $checks = New-Object System.Collections.ArrayList
function Check($name, $ok, $detail, $why) { [void]$checks.Add([pscustomobject]@{ 항목 = $name; 결과 = $(if ($ok -eq $true) { '통과' } elseif ($ok -eq $false) { '실패' } else { '확인' }); 내용 = "$detail"; 의미 = $why }) }

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$os = Get-CimInstance Win32_OperatingSystem; $cs = Get-CimInstance Win32_ComputerSystem
$cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'
$r.pc = $env:COMPUTERNAME; $r.at = (Get-Date).ToString('yyyy-MM-dd HH:mm')
$r.os = "$($os.Caption) $($cv.DisplayVersion) (빌드 $($os.BuildNumber).$($cv.UBR))"
$r.edition = $cv.EditionID
$r.cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name
$r.ram_gb = [math]::Round($cs.TotalPhysicalMemory / 1GB)
$r.gpu = @(Get-CimInstance Win32_VideoController | ForEach-Object { "$($_.Name) (드라이버 $($_.DriverVersion))" })
$r.board = "$((Get-CimInstance Win32_BaseBoard).Manufacturer) $((Get-CimInstance Win32_BaseBoard).Product) / BIOS $((Get-CimInstance Win32_BIOS).SMBIOSBIOSVersion)"

Check '관리자 권한' $isAdmin $(if ($isAdmin) { '관리자' } else { '일반 권한' }) '관리자로 실행해야 보안 부팅·디스크·부팅 메뉴를 읽을 수 있어요'
Check '윈도우 에디션' ($r.edition -in 'Professional', 'Enterprise', 'Education', 'IoTEnterprise', 'IoTEnterpriseS', 'EnterpriseS') $r.edition 'Pro 이상이어야 VHDX 부팅(우리 초기화 엔진) 가능. Home 이면 불가'
$uwf = $r.edition -in 'Enterprise', 'Education', 'IoTEnterprise', 'IoTEnterpriseS', 'EnterpriseS'
Check 'UWF(윈도우 내장 초기화)' $(if ($uwf) { $true } else { $null }) $(if ($uwf) { '사용 가능 에디션' } else { $(if ($r.edition -in 'Core', 'CoreSingleLanguage', 'CoreCountrySpecific') { 'Home 이라 없음' } else { 'Pro 라서 없음 → 우리 엔진(VHDX) 사용' }) }) 'Enterprise/IoT 이면 마이크로소프트 공식 쓰기 필터도 선택지'
$build = [int]$os.BuildNumber
Check '윈도우 버전' ($build -ge 26200) $r.os '뱅가드 온디맨드는 25H2(빌드 26200) 이상 필요'

# 보안 기능 (뱅가드 요구 사항)
$sb = $null; try { $sb = Confirm-SecureBootUEFI } catch { }
Check '보안 부팅(Secure Boot)' ($sb -eq $true) $(if ($sb -eq $true) { '켜짐' } elseif ($sb -eq $false) { '꺼짐' } else { '레거시 BIOS 또는 확인 불가' }) '뱅가드(롤·발로란트) 필수'
$tpm = Get-CimInstance -Namespace root\cimv2\security\microsofttpm -ClassName Win32_Tpm
Check 'TPM 2.0' ($tpm -and $tpm.IsEnabled_InitialValue -and "$($tpm.SpecVersion)" -match '^2') "$(if ($tpm) { "스펙 $($tpm.SpecVersion)" } else { '없음/확인 불가' })" '뱅가드·윈도우11 필수'
$dg = Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard
$vbs = $dg.VirtualizationBasedSecurityStatus; $hvci = @($dg.SecurityServicesRunning) -contains 2
Check 'VBS·메모리 무결성(HVCI)' ($vbs -eq 2 -and $hvci) "VBS 상태 $vbs (2=실행), HVCI $(if ($hvci) { '실행' } else { '꺼짐' })" '뱅가드 온디맨드 조건. 꺼져 있으면 항상 켜짐 모드로 동작'
$fwType = $env:firmware_type; if (-not $fwType) { $fwType = $(if ($sb -ne $null) { 'UEFI' } else { '?' }) }
Check '펌웨어' ($fwType -eq 'UEFI') $fwType 'UEFI 여야 VHDX 부팅·보안 부팅이 함께 됨'

# 디스크
$vols = @(Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveType -eq 'Fixed' })
$r.disks = @(Get-PhysicalDisk | ForEach-Object { "$($_.FriendlyName) $([math]::Round($_.Size/1GB))GB $($_.MediaType) $($_.BusType)" })
$r.volumes = @($vols | ForEach-Object { "$($_.DriveLetter): $($_.FileSystemLabel) 전체 $([math]::Round($_.Size/1GB))GB / 남은 $([math]::Round($_.SizeRemaining/1GB))GB" })
$cFree = [math]::Round((Get-Volume -DriveLetter C).SizeRemaining / 1GB)
Check 'C: 여유 공간' ($cFree -ge 150) "${cFree}GB" '초기화 엔진: 원본 VHDX(윈도우+런처 약 60GB) + 손님 변경분 + 여유 = 150GB 이상 권장 (게임은 다른 폴더·드라이브)'
$bl = Get-BitLockerVolume -MountPoint C:
Check 'BitLocker' (-not $bl -or $bl.ProtectionStatus -eq 'Off') "$(if ($bl) { "$($bl.VolumeStatus) / 보호 $($bl.ProtectionStatus)" } else { '없음' })" 'VHDX 부팅은 BitLocker 볼륨에서 안 됨 → 켜져 있으면 끄고 진행'
$hib = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Power').HibernateEnabled
Check '최대 절전·빠른 시작' ($hib -ne 1) $(if ($hib -eq 1) { '켜짐' } else { '꺼짐' }) 'VHDX 부팅은 최대 절전 불가, 원격 켜기(WOL)도 빠른 시작이 꺼져야 잘 됨 → powercfg /h off'

# 부팅 상태
$bcd = (& bcdedit /enum '{current}' 2>$null) -join "`n"
$r.boot_mode = $(if ($bcd -match 'vhd=') { 'VHDX 부팅 중' } else { '일반' })
$restore = @(Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -match 'Deep Freeze|Reboot Restore|RollBack Rx|Shadow Defender|하드보안관|Toolwiz|DiskShot|마에스트로' } | Select-Object -ExpandProperty DisplayName)
$restore += @(Get-Service | Where-Object { $_.Name -match 'DFServ|RebootRestore|ShadowDefender|HDGuard|Boankwan' } | Select-Object -ExpandProperty Name)
Check '기존 복구 프로그램' ($restore.Count -eq 0) $(if ($restore.Count) { $restore -join ', ' } else { '없음' }) '이미 있으면 우리 엔진과 겹치지 않게 먼저 정리 필요'

# 네트워크·원격 켜기
$nics = @(Get-NetAdapter -Physical | Where-Object Status -eq 'Up')
$r.nic = @($nics | ForEach-Object { "$($_.InterfaceDescription) $($_.LinkSpeed) MAC $($_.MacAddress)" })
foreach ($n in $nics) {
  $pm = Get-NetAdapterPowerManagement -Name $n.Name
  $adv = @(Get-NetAdapterAdvancedProperty -Name $n.Name | Where-Object { $_.DisplayName -match 'Wake on Magic|Magic Packet|매직 패킷|WOL' })
  $wol = @($adv | Where-Object { $_.DisplayName -notmatch 'S0ix|S0' }) + $adv | Select-Object -First 1   # S0ix(모던 대기) 항목보다 일반 항목 우선
  Check "원격 켜기(WOL) $($n.Name)" ("$($pm.WakeOnMagicPacket)" -eq 'Enabled') "윈도우 설정 $($pm.WakeOnMagicPacket) / 드라이버 $($wol.DisplayName)=$($wol.DisplayValue)" '꺼진 PC를 밖에서 켜려면 윈도우·BIOS 둘 다 켜야 함 (BIOS는 직접 확인)'
  Check "랜 속도 $($n.Name)" ($n.LinkSpeed -match 'Gbps') $n.LinkSpeed '게임 동기화는 1Gbps 이상 권장'
}
$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Select-Object -First 1).NextHop
$r.gateway = $gw
try { $ip = Invoke-RestMethod 'https://api.ipify.org' -TimeoutSec 5 } catch { $ip = '?' }
$r.public_ip = $ip

# 모니터 (이 세션에서 보이는 것)
try { . (Join-Path $PSScriptRoot 'lib\Display.ps1'); $r.monitors = @(Get-PlayNMonitors | ForEach-Object { "$($_.Name) $($_.W)x$($_.H) $($_.Hz)Hz (최대 $($_.MaxHz)Hz)$(if ($_.Primary) { ' 주' })" }) } catch { $r.monitors = @("확인 불가: $_") }

# 게임·런처
$apps = @()
$roots = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
$want = 'Steam|Riot|League|VALORANT|Battle\.net|Overwatch|Epic Games|Nexon|넥슨|메이플|FC 온라인|FC Online|서든|PUBG|배틀그라운드|Lost ?Ark|로스트아크|Discord|Vanguard|Faceit|Kakao'
foreach ($k in (Get-ItemProperty $roots)) { if ($k.DisplayName -match $want) { $apps += "$($k.DisplayName) → $($k.InstallLocation)" } }
$r.games = @($apps | Sort-Object -Unique)
$steam = (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam').InstallPath
if ($steam -and (Test-Path "$steam\steamapps\libraryfolders.vdf")) { $r.steam_libraries = @((Get-Content "$steam\steamapps\libraryfolders.vdf") | Select-String '"path"\s+"(.+)"' | ForEach-Object { $_.Matches[0].Groups[1].Value -replace '\\\\', '\' }) }
$vg = Get-Service vgc, vgk
$r.vanguard = @($vg | ForEach-Object { "$($_.Name)=$($_.Status)/$($_.StartType)" })
$r.users = @(Get-LocalUser | Where-Object Enabled | ForEach-Object { "$($_.Name)$(if ((Get-LocalGroupMember Administrators -ErrorAction SilentlyContinue).Name -match "\\$($_.Name)$") { ' (관리자)' })" })
$r.autologon = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon').DefaultUserName
$r.remote_tools = @(Get-Process | Where-Object { $_.Name -match 'AnyDesk|TeamViewer|rustdesk|MeshAgent|ToDesk|RemoteView|ezHelp' } | Select-Object -ExpandProperty Name -Unique)

# 게임 최적화 점검 (읽기만)
try {
  . (Join-Path $PSScriptRoot 'lib\Optimize.ps1')
  $optItems = @(Get-PNOptMachine $null) + @(Get-PNOptUser)
  $optF = Format-PNOpt $optItems
  $r.specs = Get-PNSpecs; $r.opt_score = $optF.score; $r.opt = $optF.text
} catch { $r.opt = "최적화 점검 실패: $_" }

# 판정
$fails = @($checks | Where-Object 결과 -eq '실패')
$canVhd = ($r.edition -in 'Professional', 'Enterprise', 'Education', 'IoTEnterprise', 'IoTEnterpriseS', 'EnterpriseS') -and ($fwType -eq 'UEFI')
$r.verdict = [ordered]@{
  '초기화 엔진(VHDX)' = $(if ($canVhd -and $cFree -ge 150) { '바로 가능' } elseif ($canVhd) { "가능하지만 C: 공간 확보 필요(지금 ${cFree}GB)" } else { '불가(에디션 또는 UEFI)' })
  '뱅가드 온디맨드' = $(if ($sb -and $vbs -eq 2 -and $hvci -and $build -ge 26200) { '조건 충족' } else { '미충족 → 항상 켜짐 모드(원본에 미리 설치·업데이트 필수)' })
  '실패 항목' = $fails.Count
}
$r.checks = $checks

$jsonTxt = $r | ConvertTo-Json -Depth 5
if ($Json) { return $jsonTxt }

$lines = @("Play N PC 진단 · $($r.pc) · $($r.at)", "$($r.os) · $($r.cpu) · RAM $($r.ram_gb)GB", "GPU: $($r.gpu -join ' / ')", '')
$lines += ($checks | Format-Table -AutoSize -Wrap | Out-String -Width 200)
$lines += '[판정]'; $r.verdict.GetEnumerator() | ForEach-Object { $lines += "  $($_.Key): $($_.Value)" }
$lines += '', '[게임 최적화]', $r.opt
$lines += '', '[디스크]'; $lines += $r.disks; $lines += $r.volumes
$lines += '', '[모니터]'; $lines += $r.monitors
$lines += '', '[게임·런처]'; $lines += $r.games; if ($r.steam_libraries) { $lines += "스팀 라이브러리: $($r.steam_libraries -join ', ')" }
$lines += '', "[뱅가드] $($r.vanguard -join ', ')", "[계정] $($r.users -join ', ') · 자동 로그인: $($r.autologon)", "[원격 프로그램 실행 중] $($r.remote_tools -join ', ')", "[네트워크] $($r.nic -join ' / ') · 공유기 $($r.gateway) · 공인 IP $($r.public_ip)"
$txt = $lines -join "`r`n"
$desk = [Environment]::GetFolderPath('Desktop')
$txt | Set-Content (Join-Path $desk "PlayN-진단-$($r.pc).txt") -Encoding UTF8
$jsonTxt | Set-Content (Join-Path $desk "PlayN-진단-$($r.pc).json") -Encoding UTF8
$txt
"`r`n바탕화면에 저장: PlayN-진단-$($r.pc).txt"
