# Play N Control - 한 줄 설치 (관리자 PowerShell 에서)
#   irm https://playn.kr/tools/pc-control/quick.ps1 | iex
# 이 PC가 토큰을 스스로 만들고 해시만 서버에 올린 뒤, 관리자가 승인하면 설치를 이어 간다
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host '관리자 PowerShell 에서 실행해 주세요 (시작 버튼 우클릭 → 터미널(관리자))' -ForegroundColor Red; return }
$api = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/pc-agent'
$ver = '0.4.3'
$root = 'C:\ProgramData\PlayN'
if (Test-Path "$root\config.json") { Write-Host '이미 설치된 PC입니다. 다시 깔려면 Install.ps1 -Uninstall 뒤에 실행해 주세요.' -ForegroundColor Yellow; return }

Write-Host '=== Play N Control 한 줄 설치 ===' -ForegroundColor Yellow
Write-Host '1/4 키트 받기'
$zip = Join-Path $env:TEMP 'playn-kit.zip'; $dir = Join-Path $env:TEMP 'playn-kit'
Invoke-WebRequest "https://playn.kr/tools/pc-control/PlayN-Control-v$ver.zip" -OutFile $zip -UseBasicParsing
if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
Expand-Archive $zip $dir -Force
$kit = Join-Path $dir 'PlayN-Control'

Write-Host '2/4 이 PC 열쇠 만들기'
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $tok = -join ($b | ForEach-Object { $_.ToString('x2') })
$h = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($tok)) | ForEach-Object { $_.ToString('x2') })
$nic = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object Status -eq 'Up' | Sort-Object LinkSpeed -Descending | Select-Object -First 1
$body = @{ action = 'enroll'; hash = $h; host = $env:COMPUTERNAME; mac = "$($nic.MacAddress)"; os = (Get-CimInstance Win32_OperatingSystem).Caption } | ConvertTo-Json -Compress

Write-Host "3/4 승인 기다리는 중 (컴퓨터 이름: $env:COMPUTERNAME) - 창을 닫지 마세요"
$dev = $null; $t0 = Get-Date
while (-not $dev -and ((Get-Date) - $t0).TotalMinutes -lt 30) {
  try { $r = Invoke-RestMethod -Uri $api -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 20; if ($r.device) { $dev = $r.device } }
  catch { Write-Host "   서버 연결 재시도: $_" }
  if (-not $dev) { Start-Sleep -Seconds 5 }
}
if (-not $dev) { Write-Host '30분 동안 승인이 없어 멈춥니다. 다시 실행해 주세요.' -ForegroundColor Red; return }
Write-Host "   승인됨: $dev" -ForegroundColor Green

Write-Host '4/4 설치'
& (Join-Path $kit 'Install.ps1') -Device $dev -Token $tok -Quick
Remove-Item $zip -Force -ErrorAction SilentlyContinue; Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
