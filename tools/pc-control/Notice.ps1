# Play N Control - 손님 화면 안내 창 (윈도우 Home 에는 msg.exe 가 없어서 직접 띄운다)
# UserHelper 가 로그인한 사용자 화면에서 실행한다. 맨 위에 뜨고 정해진 시간 뒤 스스로 닫힌다. 게임 입력은 뺏지 않는다
param([string]$TextFile, [int]$Sec = 40)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
if (-not ('PNNoticeForm' -as [type])) {
  Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing -TypeDefinition @'
using System; using System.Windows.Forms;
public class PNNoticeForm : Form {
  protected override bool ShowWithoutActivation { get { return true; } }
  protected override CreateParams CreateParams { get { var p = base.CreateParams; p.ExStyle |= 0x08000000 | 0x00000008 | 0x00000080; return p; } } // NOACTIVATE | TOPMOST | TOOLWINDOW
}
'@
}
$text = (Get-Content -LiteralPath $TextFile -Raw -Encoding UTF8).Trim()
Remove-Item -LiteralPath $TextFile -Force -ErrorAction SilentlyContinue
if (-not $text) { return }
if ($text.Length -gt 200) { $text = $text.Substring(0, 200) }
$scr = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$f = New-Object PNNoticeForm
$f.FormBorderStyle = 'None'; $f.StartPosition = 'Manual'; $f.ShowInTaskbar = $false; $f.TopMost = $true
$f.BackColor = [System.Drawing.Color]::FromArgb(20, 20, 24); $f.Opacity = 0.94
$w = [math]::Min(900, $scr.Width - 80); $f.Size = New-Object System.Drawing.Size($w, 150)
$f.Location = New-Object System.Drawing.Point(($scr.Left + [int](($scr.Width - $w) / 2)), ($scr.Top + 40))
$head = New-Object System.Windows.Forms.Label
$head.Text = 'Play N 안내'; $head.ForeColor = [System.Drawing.Color]::FromArgb(255, 196, 64)
$head.Font = New-Object System.Drawing.Font('Malgun Gothic', 11, [System.Drawing.FontStyle]::Bold)
$head.AutoSize = $false; $head.Dock = 'Top'; $head.Height = 38; $head.TextAlign = 'BottomCenter'
$body = New-Object System.Windows.Forms.Label
$body.Text = $text; $body.ForeColor = [System.Drawing.Color]::White
$body.Font = New-Object System.Drawing.Font('Malgun Gothic', 20, [System.Drawing.FontStyle]::Bold)
$body.AutoSize = $false; $body.Dock = 'Fill'; $body.TextAlign = 'MiddleCenter'
$f.Controls.Add($body); $f.Controls.Add($head)
$close = { $f.Close() }; $body.Add_Click($close); $head.Add_Click($close)
$t = New-Object System.Windows.Forms.Timer; $t.Interval = [math]::Max(5, [math]::Min(300, $Sec)) * 1000; $t.Add_Tick({ $t.Stop(); $f.Close() }); $t.Start()
[System.Windows.Forms.Application]::Run($f)
