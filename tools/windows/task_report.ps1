# 작업 스케줄러 사용자 작업 점검표를 옵시디언 00_AI공유 폴더에 저장해요 (읽기만 함, 바꾸지 않음)
$out = Join-Path $env:USERPROFILE 'Documents\작업실\00_AI공유\작업스케줄러 점검.md'
$bk = @{}
$csv = Join-Path $env:USERPROFILE 'hidden-tasks\_backup.csv'
if (Test-Path $csv) { Import-Csv $csv | ForEach-Object { $bk[$_.Task] = $_ } }
$lines = @('# 작업 스케줄러 점검 (' + (Get-Date -Format 'yyyy-MM-dd HH:mm') + ')', '')
Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\Microsoft\*' } | ForEach-Object {
  $t = $_; $i = $t | Get-ScheduledTaskInfo
  $key = $t.TaskPath + $t.TaskName
  $act = ($t.Actions | ForEach-Object { ($_.Execute + ' ' + $_.Arguments).Trim() }) -join ' ; '
  if ($bk.ContainsKey($key)) { $act = ($bk[$key].Execute + ' ' + $bk[$key].Arguments).Trim() + '  [숨김 감쌈]' ; $wd = $bk[$key].WorkingDirectory } else { $wd = ($t.Actions | Select-Object -First 1).WorkingDirectory }
  $trg = ($t.Triggers | ForEach-Object {
      $s = $_.CimClass.CimClassName -replace 'MSFT_Task','' -replace 'Trigger',''
      if ($_.Repetition -and $_.Repetition.Interval) { $s += ' every ' + $_.Repetition.Interval }
      if ($_.StartBoundary) { $s += ' from ' + $_.StartBoundary }
      if ($_.DaysInterval) { $s += ' days/' + $_.DaysInterval }
      $s }) -join ' | '
  # 실행 파일·스크립트 경로가 실제로 있는지
  $paths = [regex]::Matches($act, '([A-Za-z]:\\[^"''\s;]+|~?/[^"''\s;]+\.(sh|py|js|ps1|bat|cmd|vbs))') | ForEach-Object { $_.Value }
  $miss = @()
  foreach ($p in $paths) {
    if ($p -match '^[A-Za-z]:\\') { if (-not (Test-Path $p)) { $miss += $p } }
  }
  $lines += '## ' + $key
  $lines += '- 상태: ' + $t.State + ' / 마지막 실행: ' + $i.LastRunTime + ' / 결과 코드: ' + $i.LastTaskResult + ' / 다음 실행: ' + $i.NextRunTime + ' / 놓친 횟수: ' + $i.NumberOfMissedRuns
  $lines += '- 트리거: ' + $trg
  $lines += '- 실행: ' + $act
  if ($wd) { $lines += '- 작업 폴더: ' + $wd }
  if ($miss.Count) { $lines += '- 없는 파일: ' + ($miss -join ', ') }
  $lines += ''
}
# WSL 안에서 각 작업이 남긴 로그 꼬리 (있으면)
$lines += '## WSL 홈 로그 최근 수정 (상위 30)'
$lines += '```'
$lines += (wsl.exe -e bash -lc "find ~ -maxdepth 3 \( -name '*.log' -o -name 'run.out' \) -printf '%TY-%Tm-%Td %TH:%TM  %s  %p\n' 2>/dev/null | sort -r | head -30")
$lines += '```'
Set-Content -Path $out -Value $lines -Encoding UTF8
Write-Output ('저장: ' + $out)
