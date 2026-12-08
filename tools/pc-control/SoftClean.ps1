# Play N Control - 가벼운 청소 (초기화 엔진을 아직 안 쓰는 PC용, 부팅 때 SYSTEM 으로 실행)
# 손님이 로그인해 둔 계정만 끊는다: 스팀·라이엇·배틀넷·에픽·디스코드·브라우저, 다운로드 폴더
# 게임 파일·설정(키 배치·그래픽)은 건드리지 않는다
param([switch]$WhatIf)
$ErrorActionPreference = 'Continue'
$skip = @('Public', 'Default', 'Default User', 'All Users', 'defaultuser0')
$out = @()

function Zap([string]$p) {
  if (-not (Test-Path -LiteralPath $p)) { return }
  if ($WhatIf) { $script:out += "(미리보기) $p"; return }
  try { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction Stop; $script:out += "지움 $p" } catch { $script:out += "실패 $p : $($_.Exception.Message)" }
}

# 브라우저·런처가 켜져 있으면 파일이 잠겨 있으니 먼저 닫는다
'chrome', 'msedge', 'whale', 'steam', 'RiotClientServices', 'Battle.net', 'EpicGamesLauncher', 'Discord' | ForEach-Object { Get-Process -Name $_ -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue }

foreach ($u in (Get-ChildItem 'C:\Users' -Directory -ErrorAction SilentlyContinue)) {
  if ($skip -contains $u.Name) { continue }
  $L = Join-Path $u.FullName 'AppData\Local'; $R = Join-Path $u.FullName 'AppData\Roaming'
  Zap (Join-Path $L 'Riot Games\Riot Client\Data\RiotGamesPrivateSettings.yaml')
  Zap (Join-Path $L 'Steam\local.vdf')            # 스팀 자동 로그인 토큰 (2023년 이후 방식)
  Zap (Join-Path $R 'Battle.net\Battle.net.config')
  Zap (Join-Path $L 'EpicGamesLauncher\Saved\Config\Windows\GameUserSettings.ini')
  Zap (Join-Path $R 'discord\Local Storage')
  Zap (Join-Path $L 'Google\Chrome\User Data')
  Zap (Join-Path $L 'Microsoft\Edge\User Data')
  Zap (Join-Path $L 'Naver\Naver Whale\User Data')
  $dl = Join-Path $u.FullName 'Downloads'
  if (Test-Path $dl) { Get-ChildItem $dl -Force -ErrorAction SilentlyContinue | ForEach-Object { Zap $_.FullName } }
}

# 스팀 로그인 기록 (설치 폴더 공용)
$steam = (Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam' -ErrorAction SilentlyContinue).InstallPath
if ($steam) {
  Zap (Join-Path $steam 'config\loginusers.vdf')
  Get-ChildItem $steam -Filter 'ssfn*' -Force -ErrorAction SilentlyContinue | ForEach-Object { Zap $_.FullName }
}
if (-not $out) { $out = @('지울 것 없음') }
$out
