# 작업 스케줄러에서 도는 cmd·wsl·python·powershell 창을 화면에 안 뜨게 바꿔요.
# 각 작업의 실행 명령을 그대로 두고 wscript(창 숨김)로 한 번 감싸기만 해요. 원래대로 돌리려면 hidden-tasks\_backup.csv 참고.
$dir = Join-Path $env:USERPROFILE 'hidden-tasks'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$console = 'wsl.exe','wsl','cmd.exe','cmd','bash.exe','bash','python.exe','python','pythonw.exe','py.exe','py','powershell.exe','powershell','pwsh.exe','pwsh'
$backup = @()
$n = 0
Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\Microsoft\*' } | ForEach-Object {
  $t = $_; $changed = $false; $acts = @(); $i = 0
  foreach ($a in $t.Actions) {
    $i++
    $exe = [IO.Path]::GetFileName(($a.Execute -replace '"','')).ToLower()
    if ($console -contains $exe) {
      $line = ('"' + ($a.Execute -replace '"','') + '" ' + $a.Arguments).Trim()
      $safe = ($t.TaskPath + $t.TaskName) -replace '[\\/:*?"<>| ]','_'
      $vbs = Join-Path $dir ("$safe-$i.vbs")
      $body = 'Set s = CreateObject("WScript.Shell")' + "`r`n"
      if ($a.WorkingDirectory) { $body += 's.CurrentDirectory = "' + $a.WorkingDirectory + '"' + "`r`n" }
      $body += 's.Run "' + ($line -replace '"','""') + '", 0, True' + "`r`n"
      Set-Content -Path $vbs -Value $body -Encoding ASCII
      $backup += [pscustomobject]@{ Task = $t.TaskPath + $t.TaskName; Execute = $a.Execute; Arguments = $a.Arguments; WorkingDirectory = $a.WorkingDirectory }
      $acts += New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('"' + $vbs + '"')
      $changed = $true
    } else { $acts += $a }
  }
  if ($changed) {
    try { Set-ScheduledTask -TaskName $t.TaskName -TaskPath $t.TaskPath -Action $acts -ErrorAction Stop | Out-Null; Write-Output ("숨김 처리: " + $t.TaskName); $n++ }
    catch { Write-Output ("권한 부족(관리자 CMD에서 다시 실행): " + $t.TaskName) }
  }
}
if ($backup.Count) { $backup | Export-Csv -Path (Join-Path $dir '_backup.csv') -NoTypeInformation -Encoding UTF8 -Append }
Write-Output ("끝. 숨김 처리한 작업 " + $n + "개")
