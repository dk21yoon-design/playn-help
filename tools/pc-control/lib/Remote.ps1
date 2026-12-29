# Play N Control - 원격 화면 (RustDesk, 오픈소스·무료)
# 공식 깃허브 릴리스에서 정해 둔 버전만 받고, 파일 지문(SHA-256)이 맞을 때만 설치한다
# 접속 비밀번호는 여기서 만들지 않는다. 사장님이 RustDesk 설정에서 직접 정한다 (서버·채팅에 비밀번호가 남지 않게)
$script:PN_RD_VER = '1.5.5'
$script:PN_RD_URL = 'https://github.com/rustdesk/rustdesk/releases/download/1.5.5/rustdesk-1.5.5-x86_64.msi'
$script:PN_RD_SHA = 'ce62a2b8a9071c295eb7a8661854005caeca502a27d99fee377ebc5e775efa8b'
$script:PN_RD_EXE = 'C:\Program Files\RustDesk\rustdesk.exe'

function Get-PNRemoteInfo {
  if (-not (Test-Path $PN_RD_EXE)) { return [pscustomobject]@{ installed = $false; id = $null; ver = $null; service = $null } }
  $id = $null
  try { $id = ((& $PN_RD_EXE --get-id | Out-String) -replace '\s', ''); if ($id -notmatch '^\d{6,12}$') { $id = $null } } catch { }
  $svc = $null; try { $svc = "$((Get-Service -Name 'RustDesk' -ErrorAction Stop).Status)" } catch { }
  $ver = $null; try { $ver = (Get-Item $PN_RD_EXE).VersionInfo.ProductVersion } catch { }
  [pscustomobject]@{ installed = $true; id = $id; ver = $ver; service = $svc }
}

function Install-PNRemote {
  $log = @()
  $cur = Get-PNRemoteInfo
  if (-not $cur.installed) {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $msi = Join-Path $env:TEMP ('pn-rustdesk-' + [guid]::NewGuid().ToString('N') + '.msi')
    try {
      Invoke-WebRequest -Uri $PN_RD_URL -OutFile $msi -UseBasicParsing
      $h = (Get-FileHash $msi -Algorithm SHA256).Hash.ToLower()
      if ($h -ne $PN_RD_SHA) { throw "받은 파일 지문이 달라 설치하지 않았어요 (받은 $h)" }
      $p = Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn /norestart CREATESTARTMENUSHORTCUTS=`"Y`" CREATEDESKTOPSHORTCUTS=`"N`" INSTALLPRINTER=`"N`"" -Wait -PassThru
      if ($p.ExitCode -notin 0, 3010) { throw "설치 실패 (msiexec 코드 $($p.ExitCode))" }
      $log += "RustDesk $PN_RD_VER 설치"
    } finally { Remove-Item $msi -Force -ErrorAction SilentlyContinue }
  } else { $log += "이미 설치돼 있음 ($($cur.ver))" }
  # 서비스가 뜰 때까지 기다린다 (부팅 때 자동 시작 → 로그인 화면에서도 접속 가능)
  $t0 = Get-Date
  while (((Get-Date) - $t0).TotalSeconds -lt 60) { try { if ((Get-Service 'RustDesk' -ErrorAction Stop).Status -eq 'Running') { break } } catch { }; Start-Sleep -Seconds 3 }
  try { Set-Service -Name 'RustDesk' -StartupType Automatic -ErrorAction Stop } catch { }
  # 화면에 뜨는 임시 비밀번호로는 접속 못 하게: 고정 비밀번호만 인정
  try { & $PN_RD_EXE --option verification-method use-permanent-password | Out-Null; $log += '임시 비밀번호 접속 끔(고정 비밀번호만)' } catch { $log += "옵션 설정 실패: $_" }
  Start-Sleep -Seconds 3
  $i = Get-PNRemoteInfo
  $i | ConvertTo-Json | Set-Content (Join-Path $PN_STATE 'remote.json') -Encoding UTF8
  if (-not $i.id) { $log += '접속 번호를 아직 못 읽었어요 (1~2분 뒤 remote_info 로 다시)' } else { $log += "접속 번호 $($i.id)" }
  $log += "서비스 $($i.service)"
  $log += '비밀번호: 이 PC에서 RustDesk 열기 → 설정 → 보안 → 고정 비밀번호 설정 (사장님이 직접)'
  $log -join "`n"
}
