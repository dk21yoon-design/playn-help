# Play N Control - 초기화 엔진 (윈도우 기본 기능 "VHDX 차등 디스크 부팅"만 사용, 커널 드라이버 없음)
#
# 구조 (PC 한 대 안에서)
#   실제 SSD의 기존 윈도우 = "관리 윈도우"(평소엔 안 씀. 자식 디스크를 다시 만들 때만 1분 부팅)
#   C:\PlayN\vhd\base.vhdx   = 원본(골든 이미지). 윈도우·드라이버·런처·뱅가드·에이전트가 들어 있음
#   C:\PlayN\vhd\childA.vhdx / childB.vhdx = 원본 위에 쌓이는 "변경분". 손님이 바꾼 건 전부 여기에만 남음
#   부팅할 때마다 A↔B 번갈아 부팅하고, 안 쓰는 쪽을 새로 만든다 → 재부팅 = 초기화
#
# 동작(-Action)
#   new-base -Wim <install.wim 경로> [-SizeGB 128]  : (관리 윈도우에서) 원본 VHDX 만들기 + 부팅 메뉴 등록
#   build-children                                    : (관리 윈도우에서) 자식 A/B 새로 만들고 A로 부팅하게 설정
#   rotate                                            : (자식으로 부팅된 상태, 시작할 때 자동) 반대쪽 자식을 새로 만들고 다음 부팅을 거기로
#   maint-on                                          : (자식에서) 다음 부팅을 원본으로 → 원본에 직접 설치·업데이트
#   maint-off                                         : (원본에서) 관리 윈도우로 한 번 부팅해 자식을 다시 만들게 예약
#   host-boot                                         : (관리 윈도우 시작 때 자동) 예약이 있으면 자식 다시 만들고 재부팅
#   status                                            : 지금 상태 출력
param(
  [Parameter(Mandatory)][ValidateSet('new-base', 'build-children', 'rotate', 'maint-on', 'maint-off', 'host-boot', 'status')][string]$Action,
  [string]$Wim, [int]$Index = 0, [int]$SizeGB = 128, [switch]$Reboot
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\lib\Common.ps1')

function Find-HostVol {
  # 지금 어느 드라이브 문자로 보이든, PlayN\vhd\base.vhdx 가 있는 볼륨을 찾는다
  foreach ($d in (Get-PSDrive -PSProvider FileSystem)) {
    $p = Join-Path $d.Root 'PlayN\vhd'
    if (Test-Path (Join-Path $p 'base.vhdx')) { return $p }
  }
  $null
}
function Get-Meta([string]$dir) { $f = Join-Path $dir 'bcd.json'; if (Test-Path $f) { Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null } }
function Set-Meta([string]$dir, $m) { $m | ConvertTo-Json | Set-Content (Join-Path $dir 'bcd.json') -Encoding UTF8 }
function Invoke-DiskPart([string[]]$lines) {
  $f = Join-Path $env:TEMP ('pn-dp-' + [guid]::NewGuid().ToString('N') + '.txt')
  $lines | Set-Content $f -Encoding ASCII
  $out = & diskpart /s $f 2>&1; $code = $LASTEXITCODE; Remove-Item $f -Force
  if ($code -ne 0) { throw "diskpart 실패($code): $($out -join ' ')" }
  $out -join "`n"
}
function Bcd([string[]]$a) { $o = & bcdedit @a 2>&1; if ($LASTEXITCODE -ne 0) { throw "bcdedit $($a -join ' ') 실패: $o" }; $o -join "`n" }
function New-Child([string]$dir, [string]$name) {
  $child = Join-Path $dir "$name.vhdx"; $base = Join-Path $dir 'base.vhdx'
  if (Test-Path $child) { Remove-Item $child -Force }
  Invoke-DiskPart @("create vdisk file=`"$child`" parent=`"$base`"") | Out-Null
  $child
}
function Get-Letter([string]$dir) { (Split-Path $dir -Qualifier) }   # 예: "C:"
# bcdedit 출력은 윈도우 언어에 따라 항목 이름이 바뀐다. 그래서 /v(실제 GUID)로 받아 빈 줄 기준 블록의 셋째 줄 GUID를 쓴다
function Get-BcdBlocks([string]$what = 'all') {
  $txt = (& bcdedit /enum $what /v 2>$null) -join "`n"
  foreach ($blk in ($txt -split "\n\s*\n")) {
    $ls = @($blk -split "\n" | Where-Object { $_.Trim() })
    if ($ls.Count -lt 3) { continue }
    $g = [regex]::Match($ls[2], '\{[0-9a-fA-F-]{36}\}').Value
    if ($g) { [pscustomobject]@{ id = $g; text = $blk } }
  }
}
function Get-CurrentId { (Get-BcdBlocks '{current}' | Select-Object -First 1).id }

switch ($Action) {

  'new-base' {
    if ((Get-PNBootMode) -ne 'normal') { throw '관리 윈도우(실제 SSD의 기존 윈도우)에서만 실행하세요' }
    if (-not $Wim -or -not (Test-Path $Wim)) { throw '-Wim 에 윈도우 설치 이미지 경로를 넣어 주세요 (예: E:\sources\install.wim, ISO를 더블클릭해 연 드라이브)' }
    $dir = 'C:\PlayN\vhd'; New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $base = Join-Path $dir 'base.vhdx'
    if (Test-Path $base) { throw "이미 원본이 있어요: $base (새로 만들려면 직접 지우고 다시 실행)" }
    $free = (Get-PSDrive C).Free / 1GB
    # VHDX 부팅은 부팅할 때 최대 크기까지 늘어날 자리가 있어야 한다 (원본 실제 크기 + 자식 최대 크기)
    if ($free -lt 120) { throw "C: 여유 공간 $([math]::Round($free))GB 로는 부족해요 (120GB 이상 필요, 150GB 권장)" }
    if ($Index -eq 0) {
      $imgs = & dism /English /Get-WimInfo /WimFile:$Wim
      $cur = $null; $map = @{}
      foreach ($l in $imgs) { if ($l -match '^Index : (\d+)') { $cur = [int]$Matches[1] } elseif ($l -match '^Name : (.+)$') { $map[$cur] = $Matches[1] } }
      $Index = ($map.GetEnumerator() | Where-Object { $_.Value -match 'Pro$' -or $_.Value -match 'Pro\s*$' } | Select-Object -First 1).Key
      if (-not $Index) { throw "이미지 안에서 Pro 에디션을 못 찾았어요. -Index 를 직접 넣어 주세요: $(($map.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ', ')" }
      Write-Host "에디션: $($map[$Index]) (Index $Index)"
    }
    $hostId = Get-CurrentId
    if (-not $hostId) { throw '지금 부팅 항목 GUID를 못 읽었어요 (관리자 권한 확인)' }
    Write-Host '1/4 원본 VHDX 만드는 중...'
    Invoke-DiskPart @("create vdisk file=`"$base`" maximum=$($SizeGB*1024) type=expandable", "select vdisk file=`"$base`"", 'attach vdisk', 'create partition primary', 'format fs=ntfs quick label=PlayN', 'assign letter=V') | Out-Null
    try {
      Write-Host '2/4 윈도우 설치 이미지 풀어 넣는 중 (10~20분)...'
      & dism /Apply-Image /ImageFile:$Wim /Index:$Index /ApplyDir:V:\
      if ($LASTEXITCODE -ne 0) { throw "dism 실패($LASTEXITCODE)" }
      # 부팅할 때 VHDX를 최대 크기까지 미리 늘리지 않게 (첫 부팅 전에 원본 레지스트리에 넣어 둔다)
      & reg load 'HKLM\PNSYS' 'V:\Windows\System32\config\SYSTEM' | Out-Null
      & reg add 'HKLM\PNSYS\ControlSet001\Services\FsDepends\Parameters' /v VirtualDiskExpandOnMount /t REG_DWORD /d 4 /f | Out-Null
      [gc]::Collect(); & reg unload 'HKLM\PNSYS' | Out-Null
      Write-Host '3/4 부팅 메뉴 등록...'
      $o = & bcdboot V:\Windows /l ko-KR 2>&1; if ($LASTEXITCODE -ne 0) { throw "bcdboot 실패: $o" }
    } finally {
      Invoke-DiskPart @("select vdisk file=`"$base`"", 'detach vdisk') | Out-Null
    }
    # bcdboot 가 만든 항목 찾기
    $baseId = (Get-BcdBlocks 'osloader' | Where-Object { $_.text -match 'base\.vhdx' -and $_.text -match 'winload' } | Select-Object -First 1).id
    if (-not $baseId) { throw '원본 부팅 항목을 못 찾았어요 (bcdedit /enum 확인)' }
    Bcd @('/set', $baseId, 'description', 'PlayN 정비(원본)') | Out-Null
    Bcd @('/set', $hostId, 'description', 'PlayN 관리 윈도우') | Out-Null
    Bcd @('/default', $baseId) | Out-Null
    Bcd @('/timeout', '5') | Out-Null
    Set-Meta $dir ([pscustomobject]@{ host = $hostId; base = $baseId; A = $null; B = $null; size_gb = $SizeGB; created = (Get-Date).ToString('o') })
    # 손님이 원본 파일을 못 건드리게
    & icacls 'C:\PlayN' /inheritance:r /grant:r 'SYSTEM:(OI)(CI)F' 'Administrators:(OI)(CI)F' | Out-Null
    Write-Host '4/4 완료. 재부팅하면 "PlayN 정비(원본)"으로 들어가 윈도우 첫 설정을 합니다.'
    Write-Host '   원본에서: 그래픽 드라이버·런처·게임 경로·뱅가드·Play N 에이전트(Install.ps1) 설치 → 끝나면 Reset.ps1 -Action maint-off'
  }

  'build-children' {
    if ((Get-PNBootMode) -ne 'normal') { throw '관리 윈도우에서만 실행하세요' }
    $dir = 'C:\PlayN\vhd'; $m = Get-Meta $dir; if (-not $m) { throw '원본 정보(bcd.json)가 없어요. new-base 부터' }
    $L = Get-Letter $dir
    foreach ($n in 'A', 'B') {
      $f = New-Child $dir "child$n"
      $id = $m.$n
      if (-not $id -or -not (Get-BcdBlocks $id)) {
        $o = Bcd @('/copy', $m.base, '/d', "PlayN 손님용 $n")
        $id = [regex]::Match($o, '\{[0-9a-f-]+\}').Value
      }
      Bcd @('/set', $id, 'device', "vhd=[$L]\PlayN\vhd\child$n.vhdx") | Out-Null
      Bcd @('/set', $id, 'osdevice', "vhd=[$L]\PlayN\vhd\child$n.vhdx") | Out-Null
      $m.$n = $id
    }
    Set-Meta $dir $m
    Bcd @('/default', $m.A) | Out-Null
    Bcd @('/timeout', '2') | Out-Null
    Write-Host '자식 A/B 준비 완료. 다음 부팅부터 손님용(초기화 모드)입니다.'
    Write-PNLog 'build-children 완료' 'reset'
  }

  'rotate' {
    $mode = Get-PNBootMode
    if ($mode -notin 'childA', 'childB') { Write-PNLog "rotate 건너뜀(모드 $mode)" 'reset'; return }
    $dir = Find-HostVol; if (-not $dir) { throw '원본 볼륨을 못 찾았어요' }
    $m = Get-Meta $dir
    $other = if ($mode -eq 'childA') { 'B' } else { 'A' }
    New-Child $dir "child$other" | Out-Null
    Bcd @('/default', $m.$other) | Out-Null
    Write-PNLog "rotate: 지금 $mode → 다음 부팅 child$other 새로 만듦" 'reset'
    "다음 부팅: child$other (새 것)"
  }

  'maint-on' {
    $dir = Find-HostVol; $m = Get-Meta $dir; if (-not $m) { throw '초기화 엔진이 설치돼 있지 않아요' }
    Bcd @('/default', $m.base) | Out-Null
    Write-PNLog 'maint-on: 다음 부팅을 원본으로' 'reset'
    if ($Reboot) { & shutdown /r /t 10 /c 'Play N 정비 모드로 재부팅' }
    '다음 부팅: 정비(원본). 원본을 한 번 켜면 자식 A/B는 무효가 되므로 끝나면 꼭 maint-off'
  }

  'maint-off' {
    if ((Get-PNBootMode) -ne 'base') { throw '정비(원본) 상태에서만 실행하세요' }
    $dir = Find-HostVol; $m = Get-Meta $dir
    New-Item -ItemType File -Path (Join-Path $dir 'rebuild.flag') -Force | Out-Null
    Bcd @('/bootsequence', $m.host) | Out-Null   # 다음 한 번만 관리 윈도우로
    Write-PNLog 'maint-off: 관리 윈도우에서 자식 다시 만들기 예약' 'reset'
    if ($Reboot) { & shutdown /r /t 10 /c 'Play N 정비 끝 → 초기화 모드로 전환' }
    '다음 부팅: 관리 윈도우(약 1분) → 자식 A/B 새로 만들고 자동 재부팅'
  }

  'host-boot' {
    if ((Get-PNBootMode) -ne 'normal') { return }
    $flag = 'C:\PlayN\vhd\rebuild.flag'
    if (-not (Test-Path $flag)) { return }
    Remove-Item $flag -Force
    & $PSCommandPath -Action build-children
    & shutdown /r /t 5 /c 'Play N 초기화 모드로 재부팅'
  }

  'status' {
    $dir = Find-HostVol
    [pscustomobject]@{ mode = Get-PNBootMode; vhd_dir = $dir; meta = $(if ($dir) { Get-Meta $dir }); files = $(if ($dir) { Get-ChildItem $dir -Filter *.vhdx | ForEach-Object { "$($_.Name) $([math]::Round($_.Length/1GB,1))GB" } }) } | ConvertTo-Json -Depth 4
  }
}
