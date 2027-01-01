# Play N Control - 공통 함수
$script:PN_ROOT  = 'C:\ProgramData\PlayN'
$script:PN_BIN   = Join-Path $PN_ROOT 'bin'
$script:PN_STATE = Join-Path $PN_ROOT 'state'
$script:PN_LOG   = Join-Path $PN_ROOT 'logs'
$script:PN_VER   = '0.10.0'
$script:PN_API_DEFAULT = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/pc-agent'

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Write-PNLog([string]$msg, [string]$file = 'agent') {
  try {
    if (-not (Test-Path $PN_LOG)) { New-Item -ItemType Directory -Path $PN_LOG -Force | Out-Null }
    $p = Join-Path $PN_LOG ("$file-" + (Get-Date -Format 'yyyyMMdd') + '.log')
    Add-Content -Path $p -Value ((Get-Date -Format 'HH:mm:ss') + ' ' + $msg) -Encoding UTF8
    # 7일 넘은 로그 정리
    Get-ChildItem $PN_LOG -Filter '*.log' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) } | Remove-Item -Force -ErrorAction SilentlyContinue
  } catch { }
}

function Get-PNConfig {
  $p = Join-Path $PN_ROOT 'config.json'
  if (-not (Test-Path $p)) { throw "설정 파일이 없어요: $p (Install.ps1 먼저 실행)" }
  $c = Get-Content $p -Raw -Encoding UTF8 | ConvertFrom-Json
  if (-not $c.api) { $c | Add-Member -NotePropertyName api -NotePropertyValue $PN_API_DEFAULT -Force }
  $c
}

# 손님 계정에서도 읽는 공개 설정 (토큰 없음): 게임 폴더·역할·런처 경로
function Get-PNPublicConfig {
  $p = Join-Path $PN_ROOT 'public.json'
  if (-not (Test-Path $p)) { return [pscustomobject]@{ games_root = $null; role = 'client'; launchers = $null } }
  Get-Content $p -Raw -Encoding UTF8 | ConvertFrom-Json
}

function Invoke-PNApi([hashtable]$Body, $Config) {
  $Body.device = $Config.device; $Body.token = $Config.token
  $json = $Body | ConvertTo-Json -Depth 8 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  Invoke-RestMethod -Uri $Config.api -Method Post -Body $bytes -ContentType 'application/json; charset=utf-8' -TimeoutSec 25
}

# 사용자 세션 도우미(UserHelper)에게 일을 맡기고 결과를 기다린다 (모니터·런처처럼 화면이 필요한 일)
function Invoke-PNUserTask([string]$Action, [hashtable]$ArgsIn = @{}, [int]$TimeoutSec = 60) {
  $id = [guid]::NewGuid().ToString('N')
  $req = Join-Path $PN_STATE 'user-req.json'
  $res = Join-Path $PN_STATE "user-res-$id.json"
  @{ id = $id; action = $Action; args = $ArgsIn; at = (Get-Date).ToString('o') } | ConvertTo-Json -Depth 5 | Set-Content -Path $req -Encoding UTF8
  $t0 = Get-Date
  while (((Get-Date) - $t0).TotalSeconds -lt $TimeoutSec) {
    if (Test-Path $res) {
      Start-Sleep -Milliseconds 300
      $r = Get-Content $res -Raw -Encoding UTF8 | ConvertFrom-Json
      Remove-Item $res -Force -ErrorAction SilentlyContinue
      return $r
    }
    Start-Sleep -Seconds 1
  }
  Remove-Item $req -Force -ErrorAction SilentlyContinue
  return [pscustomobject]@{ ok = $false; out = '화면 도우미가 응답하지 않아요 (사용자 로그인 상태 확인)' }
}

# 손님 계정에서 도는 프로그램(도우미 창·화면 도우미)이 에이전트에게 알릴 일을 파일로 남긴다. 에이전트가 5초 안에 서버로 보낸다
function Write-PNEvt([string]$Kind, [string]$Msg) {
  $n = Join-Path $PN_STATE ('evt-' + [guid]::NewGuid().ToString('N'))
  @{ kind = $Kind; msg = $Msg; at = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress | Set-Content "$n.tmp" -Encoding UTF8
  Move-Item "$n.tmp" "$n.json" -Force
}

# 이 PC가 공유기 없이 인터넷에 직접 물려 있는지 (사설 대역이 아닌 IPv4 주소가 있으면 직접 연결)
function Test-PNPublicLan {
  $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { $_.IPAddress })
  [bool](@($ips | Where-Object { $_ -notmatch '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.)' }).Count)
}

function Send-PNMagicPacket([string]$Mac) {
  $hex = ($Mac -replace '[^0-9A-Fa-f]', '')
  if ($hex.Length -ne 12) { throw "MAC 형식 오류: $Mac" }
  $macBytes = for ($i = 0; $i -lt 12; $i += 2) { [Convert]::ToByte($hex.Substring($i, 2), 16) }
  $packet = [byte[]](@(0xFF) * 6 + ($macBytes * 16))
  $udp = New-Object System.Net.Sockets.UdpClient
  $udp.EnableBroadcast = $true
  foreach ($port in 7, 9) { [void]$udp.Send($packet, $packet.Length, '255.255.255.255', $port) }
  # 서브넷 브로드캐스트도 함께 (공유기에 따라 255.255.255.255 를 막는 경우)
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.PrefixOrigin -ne 'WellKnown' -and $_.IPAddress -notlike '169.*' -and $_.IPAddress -ne '127.0.0.1' } | ForEach-Object {
    $ip = [Net.IPAddress]::Parse($_.IPAddress).GetAddressBytes(); $len = [int]$_.PrefixLength
    $bc = for ($o = 0; $o -lt 4; $o++) {
      $bits = [math]::Max(0, [math]::Min(8, $len - 8 * $o))
      $maskByte = (0xFF -shl (8 - $bits)) -band 0xFF
      [byte]($ip[$o] -bor (0xFF -bxor $maskByte))
    }
    [void]$udp.Send($packet, $packet.Length, ($bc -join '.'), 9)
  }
  $udp.Close()
}

# 지금 부팅이 초기화 모드(차등 VHDX)인지
function Get-PNBootMode {
  try {
    $cur = (& bcdedit /enum '{current}' 2>$null) -join "`n"
    if ($cur -match 'vhd=.*\\(child[AB])\.vhdx') { return $Matches[1] }   # childA / childB = 초기화 모드
    if ($cur -match 'vhd=.*\\base\.vhdx') { return 'base' }              # 정비 모드 (원본에 바로 기록)
    if ($cur -match 'vhd=') { return 'vhd' }
    return 'normal'                                                       # 일반 윈도우 (초기화 없음)
  } catch { return 'unknown' }
}
