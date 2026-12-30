# Play N Control - 절전으로 재우고 정해 둔 시각에 깨우기 (에이전트가 부른다. Invoke-PNScreenOn 만 UserHelper 가 부른다)
$PN_WAKE_TASK = 'PlayNWake'

# 이 PC가 일반 절전(S3)을 쓸 수 있는지. powercfg /a 의 첫 묶음이 "쓸 수 있는 상태" 목록이다
function Test-PNSleepS3 {
  $txt = ((& powercfg /a 2>$null) -join "`n") -replace "`r", ''
  $first = ($txt -split "`n\s*`n")[0]
  return ($first -match 'S3')
}

function Set-PNSleepPower {
  # 깨우기 타이머 허용, 깨어난 뒤 2분 만에 다시 잠드는 것 끔, 본체 전원 버튼은 절전
  & powercfg /setacvalueindex SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 bd3b718a-0680-4d9d-8ab2-e1d2b4ac806d 1 2>$null
  & powercfg /setacvalueindex SCHEME_CURRENT 238c9fa8-0aad-41ed-83f4-97be242c8f20 7bc4a2f9-d8fc-4469-b07b-33eb785aaca0 0 2>$null
  & powercfg /setacvalueindex SCHEME_CURRENT 4f971e89-eebd-4455-a8de-9e59040e7347 7648efa3-dd9c-4e3e-b566-50f929386280 1 2>$null
  & powercfg /setactive SCHEME_CURRENT 2>$null
}

function Set-PNWakeTask([datetime]$At) {
  $a = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\cmd.exe" -Argument '/c exit 0'
  $t = New-ScheduledTaskTrigger -Once -At $At
  $s = New-ScheduledTaskSettingsSet -WakeToRun -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
  Register-ScheduledTask -TaskName $PN_WAKE_TASK -Action $a -Trigger $t -Settings $s -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
}

# 결과를 서버에 보고할 시간을 두고(20초) 절전에 들어간다. $WakeAt 은 UTC 시각 글자(없으면 깨우기 예약 없이 잠든다)
function Start-PNSleep([string]$WakeAt) {
  if (-not (Test-PNSleepS3)) { throw '이 PC는 일반 절전(S3)을 쓸 수 없어요. 메인보드 설정을 확인해야 해요' }
  Set-PNSleepPower
  $msg = '20초 뒤 절전'
  if ($WakeAt) {
    $at = ([datetime]::Parse($WakeAt, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind)).ToLocalTime()
    if ($at -lt (Get-Date).AddMinutes(3)) { throw '깨어날 시각이 너무 가까워 재우지 않았어요' }
    Set-PNWakeTask $at
    $msg += " · $($at.ToString('M월 d일 HH:mm:ss'))에 깨어남"
  } else {
    Unregister-ScheduledTask -TaskName $PN_WAKE_TASK -Confirm:$false -ErrorAction SilentlyContinue
    $msg += ' · 깨어날 시각 없음(키보드·마우스로 깨움)'
  }
  $cmd = "Start-Sleep -Seconds 20; Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.Application]::SetSuspendState('Suspend', `$false, `$false)"
  Start-Process "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe" -WindowStyle Hidden -ArgumentList "-NoProfile -WindowStyle Hidden -Command `"$cmd`""
  return $msg
}

# 깨어난 뒤 화면을 켠다 (마우스를 1칸 움직였다 되돌린다). 로그인한 사용자 화면에서만 동작
function Invoke-PNScreenOn {
  if (-not ('PlayN.Ms' -as [type])) { Add-Type -Namespace PlayN -Name Ms -MemberDefinition '[DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, System.UIntPtr e);' }
  [PlayN.Ms]::mouse_event(1, 1, 0, 0, [UIntPtr]::Zero); [PlayN.Ms]::mouse_event(1, -1, 0, 0, [UIntPtr]::Zero)
  return '화면 켬'
}
