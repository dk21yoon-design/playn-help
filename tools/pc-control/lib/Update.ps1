# Play N Control - 윈도우 업데이트와 프로그램 설치 (우리가 정한 목록만)

function Find-PNWinUpdates {
  $ses = New-Object -ComObject Microsoft.Update.Session
  $r = $ses.CreateUpdateSearcher().Search("IsInstalled=0 and Type='Software' and IsHidden=0")
  # 윈도우 판올림(25H2 같은 큰 업데이트)과 미리 보기는 건드리지 않는다
  $ok = @($r.Updates | Where-Object { "$($_.Title)" -notmatch 'Preview|미리 보기|Feature update|기능 업데이트|Upgrade to Windows|Windows 11, version|Windows 11, 버전' -and -not $_.BrowseOnly })
  @{ session = $ses; list = $ok; skipped = $r.Updates.Count - $ok.Count }
}
function Get-PNWinUpdateReport {
  $f = Find-PNWinUpdates; $o = @("설치할 윈도우 업데이트: $($f.list.Count)개$(if ($f.skipped) { " (큰 업데이트·선택 항목 $($f.skipped)개 제외)" })")
  foreach ($u in $f.list) { $o += "  $($u.Title) · $([int]($u.MaxDownloadSize / 1MB))MB" }
  $o -join "`n"
}
function Install-PNWinUpdates {
  if ((Get-PNBootMode) -in 'childA', 'childB') { throw '초기화 모드에서는 재부팅하면 업데이트가 사라져요. 정비 모드에서 해 주세요' }
  $f = Find-PNWinUpdates; if (-not $f.list.Count) { return '설치할 윈도우 업데이트가 없어요.' }
  $col = New-Object -ComObject Microsoft.Update.UpdateColl
  foreach ($u in $f.list) { if (-not $u.EulaAccepted) { try { $u.AcceptEula() } catch { } }; [void]$col.Add($u) }
  $dl = $f.session.CreateUpdateDownloader(); $dl.Updates = $col; [void]$dl.Download()
  $ins = $f.session.CreateUpdateInstaller(); $ins.Updates = $col; $res = $ins.Install()
  $names = @{ 2 = '설치됨'; 3 = '설치됨(일부 문제)'; 4 = '실패'; 5 = '취소됨' }; $o = @("윈도우 업데이트 $($col.Count)개 설치 시도")
  for ($i = 0; $i -lt $col.Count; $i++) { $c = [int]$res.GetUpdateResult($i).ResultCode; $o += "  [$(if ($names[$c]) { $names[$c] } else { "코드 $c" })] $($col.Item($i).Title)" }
  if ($res.RebootRequired) { $o += '[재부팅 필요] 자리가 비었을 때 재부팅해야 적용돼요.' }
  $o -join "`n"
}
# 영업 시간에는 윈도우가 마음대로 재부팅하지 않게 한다 (윈도우가 정해 둔 최대 폭은 18시간)
function Set-PNUpdateHours([int]$Open, [int]$Close) {
  if ($Open -lt 0 -or $Open -gt 23 -or $Close -lt 0 -or $Close -gt 24) { throw '시각은 0~24 로 적어 주세요' }
  $len = ($Close - $Open + 24) % 24; $cut = ''; if ($len -eq 0 -or $len -gt 18) { $Close = $Open + 18; $cut = ' (윈도우 한도라 18시간까지만)' }
  $k = 'HKLM:\SOFTWARE\Microsoft\WindowsUpdate\UX\Settings'; if (-not (Test-Path $k)) { New-Item $k -Force | Out-Null }
  Set-ItemProperty $k -Name ActiveHoursStart -Value $Open -Type DWord; Set-ItemProperty $k -Name ActiveHoursEnd -Value ($Close % 24) -Type DWord
  Set-ItemProperty $k -Name SmartActiveHoursState -Value 0 -Type DWord
  $a = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate\AU'; if (-not (Test-Path $a)) { New-Item $a -Force | Out-Null }
  Set-ItemProperty $a -Name NoAutoRebootWithLoggedOnUsers -Value 1 -Type DWord
  "$($Open)시~$($Close % 24)시에는 윈도우가 스스로 재부팅하지 않아요$cut"
}

# ── 프로그램 설치·삭제: 윈도우 공식 도구(winget)로 이 목록만
$PN_APPS = [ordered]@{
  chrome = @('크롬', 'Google.Chrome'); steam = @('스팀', 'Valve.Steam'); epic = @('에픽게임즈', 'EpicGames.EpicGamesLauncher'); discord = @('디스코드', 'Discord.Discord')
  sevenzip = @('7-Zip', '7zip.7zip'); bandizip = @('반디집', 'Bandisoft.Bandizip'); honeyview = @('꿀뷰', 'Bandisoft.Honeyview'); vlc = @('VLC 플레이어', 'VideoLAN.VLC')
  kakaotalk = @('카카오톡 PC', 'Kakao.KakaoTalk'); acrobat = @('어도비 PDF 리더', 'Adobe.Acrobat.Reader.64-bit')
}
function Get-PNWinget {
  $c = Get-Command winget.exe -ErrorAction SilentlyContinue; if ($c) { return $c.Source }
  $p = Get-ChildItem "$env:ProgramFiles\WindowsApps" -Filter 'Microsoft.DesktopAppInstaller_*_x64__8wekyb3d8bbwe' -Directory -ErrorAction SilentlyContinue | Sort-Object { [version](($_.Name -split '_')[1]) } -Descending | Select-Object -First 1
  if ($p -and (Test-Path (Join-Path $p.FullName 'winget.exe'))) { return (Join-Path $p.FullName 'winget.exe') }
  throw '이 PC에는 윈도우 앱 설치 도구(winget)가 없어요. 마이크로소프트 스토어에서 앱 설치 관리자를 업데이트해 주세요'
}
function Invoke-PNApp([string]$Key, [string]$Do) {
  $a = $PN_APPS[$Key]; if (-not $a) { throw "목록에 없는 프로그램이에요: $Key" }
  $w = Get-PNWinget; $arg = @($Do, '--id', $a[1], '-e', '--silent', '--accept-source-agreements', '--disable-interactivity')
  if ($Do -eq 'install') { $arg += @('--source', 'winget', '--accept-package-agreements') } elseif ($Do -ne 'uninstall') { throw '설치나 삭제만 돼요' }
  $out = (& $w @arg 2>&1 | Out-String); $code = $LASTEXITCODE; $ko = $(if ($Do -eq 'install') { '설치' } else { '삭제' })
  if ($code -eq 0) { return "$($a[0]) $ko 끝" }
  if ($code -eq -1978335189) { return "$($a[0]): 이미 최신이에요" }
  if ($code -eq -1978335212) { throw "$($a[0]): 이 PC에서 찾지 못했어요" }
  $tail = (($out -split "`n" | Where-Object { $_.Trim() -match '[가-힣A-Za-z]{3}' } | Select-Object -Last 2) -join ' ').Trim()
  throw "$($a[0]) $ko 실패 (코드 $code) $tail"
}
