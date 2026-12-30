# Play N Control - 정리 후보 찾기 (읽기만 한다. 지우는 것은 사장님이 고른 뒤 따로)
# 게임: 마지막 실행이 N일 넘은 것 (스팀 기록 + 윈도우 실행 기록 Prefetch)
# 자료: 다운로드·바탕화면·동영상·사진·문서 폴더에서 N일 넘게 손대지 않은 것

function Get-PNDirSize([string]$Path) {
  $sum = [long]0
  try { foreach ($f in [IO.Directory]::EnumerateFiles($Path, '*', [IO.SearchOption]::AllDirectories)) { try { $sum += ([IO.FileInfo]$f).Length } catch { } } } catch { }
  $sum
}

function Get-PNPrefetchMap {
  $m = @{}
  Get-ChildItem 'C:\Windows\Prefetch' -Filter '*.pf' -ErrorAction SilentlyContinue | ForEach-Object {
    $n = ($_.BaseName -replace '-[0-9A-Fa-f]{8}$', '').ToUpper()
    if (-not $m.ContainsKey($n) -or $m[$n] -lt $_.LastWriteTime) { $m[$n] = $_.LastWriteTime }
  }
  $m
}

# 폴더 안 실행 파일들의 마지막 실행 시각 (기록이 없으면 $null)
function Get-PNLastRun([string]$Dir, $Pf) {
  $best = $null; $n = 0
  try {
    foreach ($f in [IO.Directory]::EnumerateFiles($Dir, '*.exe', [IO.SearchOption]::AllDirectories)) {
      if (++$n -gt 600) { break }
      $k = [IO.Path]::GetFileName($f).ToUpper(); if ($k.Length -gt 29) { $k = $k.Substring(0, 29) }
      if ($Pf.ContainsKey($k) -and (-not $best -or $Pf[$k] -gt $best)) { $best = $Pf[$k] }
    }
  } catch { }
  $best
}

function Get-PNCleanScan([int]$Days = 30) {
  $cut = (Get-Date).AddDays(-$Days); $pf = Get-PNPrefetchMap
  $games = @(); $seen = @{}
  function Add-Game($name, $path, $last, $src, $bytes) {
    $key = $path.TrimEnd('\').ToLower(); if ($seen[$key]) { return }; $seen[$key] = $true
    $run = Get-PNLastRun $path $pf
    if ($run -and (-not $last -or $run -gt $last)) { $last = $run }
    if (-not $bytes) { $bytes = Get-PNDirSize $path }
    $name = ("$name" -replace '[\x00-\x1F]', ' ').Trim(); if ($name.Length -gt 60) { $name = $name.Substring(0, 60) }
    $script:__games += [pscustomobject]@{ name = $name; path = $path; gb = [math]::Round($bytes / 1GB, 1); last = $(if ($last) { $last.ToString('yyyy-MM-dd') } else { $null }); src = $src
      old = [bool]((-not $last) -or $last -lt $cut); known = [bool]$last }
  }
  $script:__games = @()
  # 스팀: 라이브러리마다 appmanifest 의 LastPlayed
  $steam = $null
  foreach ($k in 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam', 'HKLM:\SOFTWARE\Valve\Steam') { try { $v = (Get-ItemProperty $k -ErrorAction Stop).InstallPath; if ($v) { $steam = $v; break } } catch { } }
  if ($steam) {
    $libs = @($steam)
    $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
    if (Test-Path $vdf) { $libs += @([regex]::Matches((Get-Content $vdf -Raw), '"path"\s+"([^"]+)"') | ForEach-Object { $_.Groups[1].Value -replace '\\\\', '\' }) }
    foreach ($lib in ($libs | Select-Object -Unique)) {
      Get-ChildItem (Join-Path $lib 'steamapps') -Filter 'appmanifest_*.acf' -ErrorAction SilentlyContinue | ForEach-Object {
        $t = Get-Content $_.FullName -Raw
        $nm = [regex]::Match($t, '"name"\s+"([^"]+)"').Groups[1].Value; $dir = [regex]::Match($t, '"installdir"\s+"([^"]+)"').Groups[1].Value
        $lp = [regex]::Match($t, '"LastPlayed"\s+"(\d+)"').Groups[1].Value; $sz = [regex]::Match($t, '"SizeOnDisk"\s+"(\d+)"').Groups[1].Value
        $p = Join-Path $lib "steamapps\common\$dir"
        if ($dir -and (Test-Path $p) -and $nm -notmatch 'Steamworks Common|Redistributable') {
          $last = $null; if ($lp -and [long]$lp -gt 0) { $last = [DateTimeOffset]::FromUnixTimeSeconds([long]$lp).LocalDateTime }
          Add-Game $nm $p $last '스팀' ([long]$(if ($sz) { $sz } else { 0 }))
        }
      }
    }
  }
  # 런처별 기본 폴더
  foreach ($root in 'C:\Nexon', 'C:\Riot Games', 'C:\Program Files\Epic Games', 'D:\Games', 'C:\Games') {
    Get-ChildItem $root -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -notmatch '^(Launcher|DirectXRedist|Riot Client)$' } | ForEach-Object { Add-Game $_.Name $_.FullName $null (Split-Path $root -Leaf) 0 }
  }
  # 설치 목록에서 2GB 넘는 것 (배틀넷·카카오·스토브 게임 등)
  foreach ($k in 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*') {
    Get-ItemProperty $k -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and $_.DisplayName -and (Test-Path $_.InstallLocation) } | ForEach-Object {
      $loc = "$($_.InstallLocation)".Trim('"').TrimEnd('\')
      if ($loc.Length -gt 3 -and $loc -notmatch '^C:\\(Windows|Program Files( \(x86\))?\\(Common Files|Microsoft|Windows|NVIDIA|Steam$|Epic Games$))' -and $loc -notmatch 'steamapps\\common') {
        $est = [long]0; try { $est = [long]$_.EstimatedSize * 1KB } catch { }
        if ($est -eq 0 -or $est -ge 2GB) { $b = Get-PNDirSize $loc; if ($b -ge 2GB) { Add-Game $_.DisplayName $loc $null '설치 목록' $b } }
      }
    }
  }
  $games = @($script:__games | Sort-Object gb -Descending)

  # 자료 폴더: 맨 위 항목 단위로, 만든 날·고친 날이 모두 N일 전인 것
  $files = @(); $folders = @()
  Get-ChildItem 'C:\Users' -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -notin 'Public', 'Default', 'Default User', 'All Users', 'defaultuser0', 'playnsync', 'WsiAccount', 'WDAGUtilityAccount' } | ForEach-Object {
    $u = $_
    foreach ($sub in 'Downloads', 'Desktop', 'Videos', 'Pictures', 'Documents') {
      $d = Join-Path $u.FullName $sub; if (-not (Test-Path -LiteralPath $d -ErrorAction SilentlyContinue)) { continue }
      $oldB = [long]0; $allB = [long]0; $oldN = 0
      Get-ChildItem -LiteralPath $d -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne 'desktop.ini' -and $_.Extension -notin '.lnk', '.url' -and -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | ForEach-Object {
        $b = if ($_.PSIsContainer) { Get-PNDirSize $_.FullName } else { $_.Length }
        $allB += $b
        $newest = if ($_.CreationTime -gt $_.LastWriteTime) { $_.CreationTime } else { $_.LastWriteTime }
        if ($newest -lt $cut) {
          $oldB += $b; $oldN++
          $files += [pscustomobject]@{ user = $u.Name; folder = $sub; name = $_.Name; path = $_.FullName; mb = [math]::Round($b / 1MB); date = $newest.ToString('yyyy-MM-dd'); dir = [bool]$_.PSIsContainer }
        }
      }
      $folders += [pscustomobject]@{ user = $u.Name; folder = $sub; all_gb = [math]::Round($allB / 1GB, 1); old_gb = [math]::Round($oldB / 1GB, 1); old_n = $oldN }
    }
  }
  $files = @($files | Sort-Object mb -Descending)
  [pscustomobject]@{ at = (Get-Date).ToString('o'); days = $Days; games = $games; folders = $folders; files = $files }
}

function Format-PNCleanScan($r) {
  $o = @(); $old = @($r.games | Where-Object old)
  $o += "게임 $(@($r.games).Count)개 중 $($r.days)일 넘게 안 켠 것 $($old.Count)개 · 합계 $([math]::Round((($old | Measure-Object gb -Sum).Sum), 1))GB"
  foreach ($g in $r.games) { $o += "$(if ($g.old) { '[오래됨]' } else { '[최근]  ' }) $($g.gb)GB · $($g.name) · 마지막 실행 $(if ($g.last) { $g.last } else { '기록 없음' }) · $($g.src)" }
  $o += ''
  foreach ($f in $r.folders) { if ($f.all_gb -gt 0 -or $f.old_n) { $o += "$($f.user)\$($f.folder): 전체 $($f.all_gb)GB · $($r.days)일 넘은 것 $($f.old_n)개 $($f.old_gb)GB" } }
  $o += ''
  foreach ($f in @($r.files | Select-Object -First 25)) { $o += "  $($f.mb)MB · $($f.user)\$($f.folder)\$($f.name) · $($f.date)" }
  $o -join "`n"
}
