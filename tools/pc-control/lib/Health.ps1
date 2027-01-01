# Play N Control - 상태 점검: 저장장치 수명·튕김 기록·느린 원인·인터넷 품질·주변기기
# 모두 읽기만 한다. 에이전트(SYSTEM)가 부른다

# ── 저장장치 수명 (윈도우가 SSD·HDD 에서 읽어 주는 값)
function Get-PNDiskHealth {
  $o = @()
  foreach ($d in @(Get-PhysicalDisk -ErrorAction SilentlyContinue | Where-Object { $_.BusType -ne 'USB' -and $_.Size -gt 0 })) {
    $i = [ordered]@{ name = "$($d.FriendlyName)".Trim(); type = "$($d.MediaType)"; gb = [int]($d.Size / 1GB); health = "$($d.HealthStatus)"; bad = $false; why = '' }
    $why = @()
    if ($i.health -and $i.health -ne 'Healthy') { $why += "윈도우 판정 $($i.health)" }
    try {
      $r = $d | Get-StorageReliabilityCounter -ErrorAction Stop
      if ($null -ne $r.Wear) { $i.wear = [int]$r.Wear; if ($i.wear -ge 90 -and $i.type -ne 'HDD') { $why += "수명 $($i.wear)% 사용" } }
      if ($r.Temperature) { $i.temp = [int]$r.Temperature; if ($i.temp -ge 70) { $why += "$($i.temp)℃" } }
      if ($r.PowerOnHours) { $i.hours = [int64]$r.PowerOnHours }
      if ($r.ReadErrorsUncorrected -gt 0) { $i.errors = [int64]$r.ReadErrorsUncorrected; $why += "못 읽은 오류 $($i.errors)번" }
    } catch { }
    if ($why.Count) { $i.bad = $true; $i.why = ($why -join ', ') }
    $o += [pscustomobject]$i
  }
  , $o
}

# ── 튕김·파란 화면 기록 (윈도우 이벤트 기록)
function Get-PNCrashes([int]$Days = 7) {
  $from = (Get-Date).AddDays(-$Days); $o = [ordered]@{ days = $Days; bluescreen = 0; poweroff = 0; gpu_reset = 0; hw_error = 0; apps = @(); last = '' }
  $ev = { param($f) @(Get-WinEvent -FilterHashtable $f -MaxEvents 200 -ErrorAction SilentlyContinue) }
  $bs = & $ev @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WER-SystemErrorReporting'; Id = 1001; StartTime = $from }
  $pw = & $ev @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-Power'; Id = 41; StartTime = $from }
  $o.bluescreen = $bs.Count; $o.poweroff = [math]::Max(0, $pw.Count - $bs.Count)   # 파란 화면 뒤 부팅도 41번을 남기므로 뺀다
  $o.gpu_reset = (& $ev @{ LogName = 'System'; Id = 4101; StartTime = $from }).Count
  $o.hw_error = @(& $ev @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WHEA-Logger'; StartTime = $from } | Where-Object { $_.Level -le 2 }).Count
  if ($bs.Count) { $m = [regex]::Match("$($bs[0].Message)", '0x[0-9a-fA-F]{8}'); $o.last = "$($bs[0].TimeCreated.ToString('MM-dd HH:mm')) 파란 화면 $($m.Value)".Trim() }
  # 프로그램이 죽음(1000)·멈춤(1002). 첫 번째 값이 프로그램 이름이다
  $ap = @(); foreach ($p in @(@('Application Error', 1000), @('Application Hang', 1002))) { $ap += & $ev @{ LogName = 'Application'; ProviderName = $p[0]; Id = $p[1]; StartTime = $from } }
  $o.apps = @($ap | ForEach-Object { try { "$($_.Properties[0].Value)" } catch { } } | Where-Object { $_ } | Group-Object | Sort-Object Count -Descending | Select-Object -First 5 | ForEach-Object { [pscustomobject]@{ name = $_.Name; n = $_.Count } })
  [pscustomobject]$o
}

# ── 느린 원인: 부팅 시간, 부팅을 늦춘 프로그램, 지금 램·CPU 를 많이 쓰는 프로그램
function Get-PNSlow {
  $o = [ordered]@{ boot_sec = $null; boot_slow = @(); ram_top = @(); cpu_top = @(); startup = 0; reboot_wait = $false }
  $log = 'Microsoft-Windows-Diagnostics-Performance/Operational'
  try {
    $b = Get-WinEvent -FilterHashtable @{ LogName = $log; Id = 100 } -MaxEvents 1 -ErrorAction Stop
    $d = @{}; ([xml]$b.ToXml()).Event.EventData.Data | ForEach-Object { $d[$_.Name] = $_.'#text' }
    if ($d.BootTime) { $o.boot_sec = [int]([double]$d.BootTime / 1000) }
    $o.boot_slow = @(Get-WinEvent -FilterHashtable @{ LogName = $log; Id = 101, 102, 103; StartTime = (Get-Date).AddDays(-14) } -MaxEvents 60 -ErrorAction SilentlyContinue | ForEach-Object {
        $e = @{}; ([xml]$_.ToXml()).Event.EventData.Data | ForEach-Object { $e[$_.Name] = $_.'#text' }
        $n = $e.FriendlyName; if (-not $n) { $n = $e.Name }; [pscustomobject]@{ name = "$n"; sec = [math]::Round([double]$e.DegradationTime / 1000, 1) }
      } | Where-Object { $_.name -and $_.sec -ge 1 } | Group-Object name | ForEach-Object { [pscustomobject]@{ name = $_.Name; sec = [math]::Round(($_.Group | Measure-Object sec -Average).Average, 1) } } | Sort-Object sec -Descending | Select-Object -First 5)
  } catch { }
  $p1 = @{}; Get-Process -ErrorAction SilentlyContinue | ForEach-Object { try { $p1[$_.Id] = $_.TotalProcessorTime.TotalMilliseconds } catch { } }
  Start-Sleep -Seconds 5
  $ps = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Name -notin 'Idle', 'Memory Compression' }); $cores = [Environment]::ProcessorCount
  $o.cpu_top = @($ps | ForEach-Object { $x = 0; try { if ($p1.ContainsKey($_.Id)) { $x = ($_.TotalProcessorTime.TotalMilliseconds - $p1[$_.Id]) / 50 / $cores } } catch { }; [pscustomobject]@{ name = $_.Name; pct = $x } } | Group-Object name | ForEach-Object { [pscustomobject]@{ name = $_.Name; pct = [int](($_.Group | Measure-Object pct -Sum).Sum) } } | Where-Object { $_.pct -ge 3 } | Sort-Object pct -Descending | Select-Object -First 5)
  $o.ram_top = @($ps | Group-Object Name | ForEach-Object { [pscustomobject]@{ name = $_.Name; mb = [int](($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB) } } | Sort-Object mb -Descending | Select-Object -First 5)
  $o.startup = @(Get-CimInstance Win32_StartupCommand -ErrorAction SilentlyContinue | Where-Object { $_.Command -notmatch 'PlayN|SecurityHealth' }).Count
  $o.reboot_wait = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired')
  [pscustomobject]$o
}

function Get-PNHealth {
  [pscustomobject]@{ at = (Get-Date).ToUniversalTime().ToString('o'); disks = (Get-PNDiskHealth); crash = (Get-PNCrashes 7); slow = (Get-PNSlow) }
}

function Format-PNHealth($h) {
  $o = @('[저장장치]')
  foreach ($d in $h.disks) { $o += "  $(if ($d.bad) { '위험' } else { '정상' }) $($d.name) $($d.gb)GB$(if ($null -ne $d.wear) { " · 수명 $($d.wear)% 사용" })$(if ($d.temp) { " · $($d.temp)℃" })$(if ($d.why) { " → $($d.why)" })" }
  $c = $h.crash; $o += "[최근 $($c.days)일 튕김]", "  파란 화면 $($c.bluescreen) · 갑자기 꺼짐 $($c.poweroff) · 그래픽 드라이버 멈춤 $($c.gpu_reset) · 부품 오류 $($c.hw_error)$(if ($c.last) { " · 마지막 $($c.last)" })"
  foreach ($a in $c.apps) { $o += "  $($a.name) $($a.n)번" }
  $s = $h.slow; $o += '[속도]', "  부팅 $(if ($s.boot_sec) { "$($s.boot_sec)초" } else { '기록 없음' }) · 시작 프로그램 $($s.startup)개$(if ($s.reboot_wait) { ' · 재부팅 기다리는 업데이트 있음' })"
  if ($s.boot_slow.Count) { $o += "  부팅을 늦춘 것: $(($s.boot_slow | ForEach-Object { "$($_.name) $($_.sec)초" }) -join ', ')" }
  $o += "  램 많이 쓰는 것: $(($s.ram_top | ForEach-Object { "$($_.name) $($_.mb)MB" }) -join ', ')"
  if ($s.cpu_top.Count) { $o += "  CPU 많이 쓰는 것: $(($s.cpu_top | ForEach-Object { "$($_.name) $($_.pct)%" }) -join ', ')" }
  $o -join "`n"
}

# ── 인터넷 품질: 30초마다 공유기와 바깥(1.1.1.1)에 한 번씩 신호를 보낸다. 세 번 이어서 실패하면 끊김으로 적는다
$script:PNNet = @{ sent = 0; lost = 0; sum = 0; max = 0; miss = 0; from = $null; gwOk = $true; gw = $null; gwAt = [datetime]::MinValue; done = @() }
function Test-PNPing([string]$ip) {
  $p = New-Object System.Net.NetworkInformation.Ping
  try { $r = $p.Send($ip, 1000); if ($r.Status -eq 'Success') { return [int]$r.RoundtripTime } } catch { } finally { $p.Dispose() }
  return -1
}
function Update-PNNet {
  $n = $script:PNNet; $now = Get-Date
  if (($now - $n.gwAt).TotalMinutes -gt 10) { $n.gwAt = $now; try { $n.gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction Stop | Sort-Object RouteMetric | Select-Object -First 1).NextHop } catch { } }
  $ms = Test-PNPing '1.1.1.1'; $n.sent++
  if ($ms -ge 0) {
    $n.sum += $ms; if ($ms -gt $n.max) { $n.max = $ms }
    if ($n.from -and $n.miss -ge 3) { $n.done += @{ from = $n.from.ToUniversalTime().ToString('o'); min = [math]::Round(($now - $n.from).TotalMinutes, 1); router_ok = $n.gwOk } }
    $n.miss = 0; $n.from = $null
  } else {
    $n.lost++; if (-not $n.from) { $n.from = $now }; $n.miss++
    if ($n.gw) { $n.gwOk = ((Test-PNPing $n.gw) -ge 0) }
  }
}
function Reset-PNNetMiss { $script:PNNet.miss = 0; $script:PNNet.from = $null }   # 절전에서 깨어난 직후는 끊김으로 세지 않는다
function Read-PNNet {
  $n = $script:PNNet; $ok = $n.sent - $n.lost
  @{ sent = $n.sent; lost = $n.lost; avg = $(if ($ok) { [int]($n.sum / $ok) } else { 0 }); max = $n.max; outs = @($n.done) }
}
function Clear-PNNet { $n = $script:PNNet; $n.sent = 0; $n.lost = 0; $n.sum = 0; $n.max = 0; $n.done = @() }

# ── 주변기기: 기준으로 저장해 둔 USB 키보드·마우스·헤드셋이 빠졌는지
function Get-PNPeri {
  $o = @{}
  foreach ($d in @(Get-PnpDevice -PresentOnly -Class Keyboard, Mouse, MEDIA -ErrorAction SilentlyContinue)) {
    $m = [regex]::Match("$($d.InstanceId)", 'VID_[0-9A-F]{4}&PID_[0-9A-F]{4}', 'IgnoreCase'); if (-not $m.Success) { continue }
    $k = $m.Value.ToUpper(); $c = switch ("$($d.Class)") { 'Keyboard' { '키보드' } 'Mouse' { '마우스' } default { '헤드셋·소리 장치' } }
    if (-not $o[$k]) { $o[$k] = @() }; if ($o[$k] -notcontains $c) { $o[$k] += $c }
  }
  $o
}
function Save-PNPeri { $p = Get-PNPeri; $p | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $PN_ROOT 'peri.json') -Encoding UTF8; "주변기기 기준 저장: $($p.Count)개 ($(($p.Values | ForEach-Object { $_ -join '·' }) -join ', '))" }
function Test-PNPeri {
  $f = Join-Path $PN_ROOT 'peri.json'; if (-not (Test-Path $f)) { return $null }
  $base = Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json; $now = Get-PNPeri
  , @($base.PSObject.Properties | Where-Object { -not $now.ContainsKey($_.Name) } | ForEach-Object { @($_.Value) -join '·' })
}
