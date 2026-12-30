# Play N Control - PC 등록과 설치
#   설치 파일(PlayN-Control-Setup.exe)이나 한 줄 명령(q.txt)이 키트를 풀고 이 파일을 실행한다
# 이 PC가 토큰을 스스로 만들고 해시만 서버에 올린 뒤, 관리자가 승인하면 설치를 이어 간다
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host '관리자 권한이 없어 멈춥니다. 설치 파일을 다시 실행해 확인 창에서 예를 눌러 주세요.' -ForegroundColor Red; return }
$api = 'https://bjrgtoyjrggxmdexnwib.supabase.co/functions/v1/pc-agent'
$root = 'C:\ProgramData\PlayN'
if (Test-Path "$root\config.json") {
  $old = ''; try { $old = "$((Get-Content "$root\config.json" -Raw -Encoding UTF8 | ConvertFrom-Json).device)" } catch { }
  Write-Host "이미 등록된 PC입니다$(if ($old) { " (아이디 $old)" }). 더 할 일이 없어요." -ForegroundColor Yellow
  Write-Host '새로 깔아야 하면 관제실에서 이 PC를 지운 뒤 C:\ProgramData\PlayN\bin\Install.ps1 -Uninstall 을 먼저 실행해 주세요.'
  return
}

Write-Host '=== Play N Control PC 등록 ===' -ForegroundColor Yellow
$kit = $PSScriptRoot
Write-Host '1/3 이 PC 열쇠 만들기'
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $tok = -join ($b | ForEach-Object { $_.ToString('x2') })
$h = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($tok)) | ForEach-Object { $_.ToString('x2') })
$nic = Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object Status -eq 'Up' | Sort-Object LinkSpeed -Descending | Select-Object -First 1
$body = @{ action = 'enroll'; hash = $h; host = $env:COMPUTERNAME; mac = "$($nic.MacAddress)"; os = (Get-CimInstance Win32_OperatingSystem).Caption } | ConvertTo-Json -Compress

Write-Host "2/3 승인 기다리는 중 - 창을 닫지 마세요"
Write-Host "   관제실(playn.kr/hq/pc)의 '새 PC 설치'에 컴퓨터 이름 $env:COMPUTERNAME 으로 떠 있어요. 거기서 승인해 주세요." -ForegroundColor Cyan
$dev = $null; $t0 = Get-Date
while (-not $dev -and ((Get-Date) - $t0).TotalMinutes -lt 30) {
  try { $r = Invoke-RestMethod -Uri $api -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($body)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 20; if ($r.device) { $dev = $r.device } }
  catch { Write-Host "   서버 연결 재시도: $_" }
  if (-not $dev) { Start-Sleep -Seconds 5 }
}
if (-not $dev) { Write-Host '30분 동안 승인이 없어 멈춥니다. 다시 실행해 주세요.' -ForegroundColor Red; return }
Write-Host "   승인됨: $dev" -ForegroundColor Green

Write-Host '3/3 설치'
& (Join-Path $kit 'Install.ps1') -Device $dev -Token $tok -Quick
