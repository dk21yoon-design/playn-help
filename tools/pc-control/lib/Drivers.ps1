# Play N Control - 드라이버 점검·업데이트 (윈도우 업데이트에 올라온 드라이버만 다룬다. 메인보드 펌웨어·BIOS는 건드리지 않는다)

function Get-PNGpuDriver {
  $g = Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'NVIDIA|AMD|Radeon|Intel' } | Sort-Object AdapterRAM -Descending | Select-Object -First 1
  if (-not $g) { return $null }
  $ver = "$($g.DriverVersion)"; $nice = $ver
  # NVIDIA 는 윈도우 표기(32.0.15.6094)의 끝 다섯 자리가 흔히 보는 버전(560.94)이다
  if ($g.Name -match 'NVIDIA') { $d = ($ver -replace '\.', ''); if ($d.Length -ge 5) { $t = $d.Substring($d.Length - 5); $nice = "$($t.Substring(0, 3)).$($t.Substring(3))" } }
  $days = $null; if ($g.DriverDate) { $days = [int]((Get-Date) - $g.DriverDate).TotalDays }
  return @{ name = "$($g.Name)"; version = $nice; raw = $ver; days = $days }
}

function Find-PNDriverUpdates {
  $ses = New-Object -ComObject Microsoft.Update.Session
  $q = $ses.CreateUpdateSearcher()
  $r = $q.Search("IsInstalled=0 and Type='Driver' and IsHidden=0")
  return @{ session = $ses; updates = $r.Updates }
}

function Test-PNDriverSkip($u) { return ("$($u.DriverClass)" -match 'Firmware|BIOS|System') -or ("$($u.Title)" -match 'Firmware|BIOS|UEFI') }

function Format-PNDriverLine($u) {
  $d = ''; try { if ($u.DriverVerDate) { $d = " · $(([datetime]$u.DriverVerDate).ToString('yyyy-MM-dd'))" } } catch { }
  $mb = 0; try { $mb = [int]($u.MaxDownloadSize / 1MB) } catch { }
  return "$($u.Title) [$($u.DriverClass)]$d · ${mb}MB"
}

# 보기만 한다 (아무것도 설치하지 않음)
function Get-PNDriverReport {
  $o = @()
  $g = Get-PNGpuDriver
  if ($g) { $o += "그래픽 드라이버: $($g.name) $($g.version)$(if ($null -ne $g.days) { " · $($g.days)일 전 것" })" }
  $f = Find-PNDriverUpdates; $ok = @(); $skip = @()
  foreach ($u in $f.updates) { if (Test-PNDriverSkip $u) { $skip += $u } else { $ok += $u } }
  $o += "윈도우 업데이트에 올라온 드라이버: $($ok.Count)개"
  foreach ($u in $ok) { $o += "  [새 버전] $(Format-PNDriverLine $u)" }
  if ($skip.Count) { $o += "건드리지 않는 것(펌웨어·BIOS): $($skip.Count)개"; foreach ($u in $skip) { $o += "  [제외] $(Format-PNDriverLine $u)" } }
  if (-not $ok.Count) { $o += '설치할 드라이버가 없어요.' }
  if ($g -and $g.name -match 'NVIDIA' -and $null -ne $g.days -and $g.days -gt 120) { $o += '참고: 그래픽 드라이버는 윈도우 업데이트보다 NVIDIA 공식 사이트 쪽이 더 최신이에요.' }
  return ($o -join "`n")
}

# 올라온 드라이버를 받아 설치한다. 재부팅은 하지 않는다
function Install-PNDriverUpdates {
  $f = Find-PNDriverUpdates
  $col = New-Object -ComObject Microsoft.Update.UpdateColl
  foreach ($u in $f.updates) { if (-not (Test-PNDriverSkip $u)) { if (-not $u.EulaAccepted) { try { $u.AcceptEula() } catch { } }; [void]$col.Add($u) } }
  if (-not $col.Count) { return '설치할 드라이버가 없어요.' }
  $dl = $f.session.CreateUpdateDownloader(); $dl.Updates = $col; [void]$dl.Download()
  $ins = $f.session.CreateUpdateInstaller(); $ins.Updates = $col; $res = $ins.Install()
  $names = @{ 2 = '설치됨'; 3 = '설치됨(일부 문제)'; 4 = '실패'; 5 = '취소됨' }
  $o = @("드라이버 $($col.Count)개 설치 시도")
  for ($i = 0; $i -lt $col.Count; $i++) { $c = [int]$res.GetUpdateResult($i).ResultCode; $o += "  [$(if ($names[$c]) { $names[$c] } else { "코드 $c" })] $($col.Item($i).Title)" }
  if ($res.RebootRequired) { $o += '재부팅해야 적용돼요. 자리가 비었을 때 재부팅을 눌러 주세요.' }
  return ($o -join "`n")
}
