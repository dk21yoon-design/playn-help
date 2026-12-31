# Play N Control - 손님 도우미 창. 바탕화면 "Play N 도우미" 아이콘을 누르면 뜬다 (로그인한 사용자 화면에서 실행)
#   소리 나오는 곳·마이크 바꾸기, 화면 원래대로, 설정 초기화, 다시 시작, 와이파이·이용 안내 그림, 문의하기
#   -Shot <png> 를 주면 창을 띄우지 않고 그림으로만 저장한다 (확인용)
param([string]$Shot, [string]$GuideDir)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\Common.ps1')
. (Join-Path $PSScriptRoot 'lib\Sound.ps1')
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
if (-not $GuideDir) { $GuideDir = Join-Path $PN_ROOT 'guide' }
$pub = Get-PNPublicConfig
$branch = if ($pub.branch_name) { "$($pub.branch_name)" } else { '' }

[xml]$x = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Play N 도우미" Width="1040" Height="680" WindowStyle="None" AllowsTransparency="True" Background="Transparent"
        WindowStartupLocation="CenterScreen" Topmost="True" ResizeMode="NoResize" FontFamily="Malgun Gothic" ShowInTaskbar="True">
  <Window.Resources>
    <SolidColorBrush x:Key="Ink" Color="#F3F1FF"/><SolidColorBrush x:Key="Mute" Color="#B3AFDF"/><SolidColorBrush x:Key="Lamp" Color="#FFB547"/>
    <Style x:Key="Tile" TargetType="Button">
      <Setter Property="Foreground" Value="#F3F1FF"/><Setter Property="FontSize" Value="19"/><Setter Property="FontWeight" Value="Bold"/><Setter Property="Cursor" Value="Hand"/><Setter Property="Margin" Value="6"/>
      <Setter Property="Template"><Setter.Value><ControlTemplate TargetType="Button">
        <Border x:Name="b" Background="#241F63" BorderBrush="#473F9E" BorderThickness="1" CornerRadius="14" Padding="16,12">
          <ContentPresenter HorizontalAlignment="Left" VerticalAlignment="Center"/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="b" Property="Background" Value="#2F2980"/><Setter TargetName="b" Property="BorderBrush" Value="#FFB547"/></Trigger>
          <Trigger Property="IsPressed" Value="True"><Setter TargetName="b" Property="Background" Value="#1C1850"/></Trigger>
          <Trigger Property="Tag" Value="on"><Setter TargetName="b" Property="BorderBrush" Value="#FFB547"/><Setter TargetName="b" Property="BorderThickness" Value="2"/><Setter TargetName="b" Property="Background" Value="#2F2980"/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
  </Window.Resources>
  <Border x:Name="Root" Background="#16133F" BorderBrush="#473F9E" BorderThickness="1" CornerRadius="20" Padding="26,20,26,18">
    <Grid>
      <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
      <Grid x:Name="Bar" Background="Transparent">
        <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
          <TextBlock Text="Play N" FontSize="30" FontWeight="Black" Foreground="{StaticResource Ink}"/>
          <TextBlock Text=" 도우미" FontSize="30" FontWeight="Black" Foreground="{StaticResource Lamp}"/>
          <TextBlock x:Name="Branch" FontSize="17" Foreground="{StaticResource Mute}" VerticalAlignment="Bottom" Margin="16,0,0,5"/>
        </StackPanel>
        <Button x:Name="Close" Content="닫기" Style="{StaticResource Tile}" HorizontalAlignment="Right" FontSize="16" Margin="0" Padding="0"/>
      </Grid>
      <Grid Grid.Row="1" Margin="0,16,0,8">
        <Grid.ColumnDefinitions><ColumnDefinition Width="5*"/><ColumnDefinition Width="22"/><ColumnDefinition Width="6*"/></Grid.ColumnDefinitions>
        <Border Background="#1C1850" BorderBrush="#352F7A" BorderThickness="1" CornerRadius="16" Padding="14,12">
          <ScrollViewer VerticalScrollBarVisibility="Auto"><StackPanel>
            <TextBlock Text="소리 나오는 곳" FontSize="21" FontWeight="Bold" Foreground="{StaticResource Lamp}" Margin="8,4,0,2"/>
            <TextBlock Text="누르면 바로 바뀌어요. ✓ 가 지금 쓰는 장치예요" FontSize="15" Foreground="{StaticResource Mute}" Margin="8,0,0,6"/>
            <StackPanel x:Name="Outs"/>
            <TextBlock Text="마이크" FontSize="21" FontWeight="Bold" Foreground="{StaticResource Lamp}" Margin="8,16,0,6"/>
            <StackPanel x:Name="Ins"/>
            <Button x:Name="SndSet" Content="소리 설정 열기" Style="{StaticResource Tile}" FontSize="16" FontWeight="Normal" Margin="6,14,6,4"/>
          </StackPanel></ScrollViewer>
        </Border>
        <UniformGrid Grid.Column="2" Columns="2" Rows="3">
          <Button x:Name="Disp" Style="{StaticResource Tile}"><StackPanel><TextBlock Text="화면 원래대로" FontSize="22"/><TextBlock Text="배치·해상도·주사율 되돌리기" FontSize="14" FontWeight="Normal" Foreground="#B3AFDF" TextWrapping="Wrap" Margin="0,6,0,0"/></StackPanel></Button>
          <Button x:Name="Reset" Style="{StaticResource Tile}"><StackPanel><TextBlock Text="설정 초기화" FontSize="22"/><TextBlock Text="화면·마우스·키보드를 처음으로" FontSize="14" FontWeight="Normal" Foreground="#B3AFDF" TextWrapping="Wrap" Margin="0,6,0,0"/></StackPanel></Button>
          <Button x:Name="Wifi" Style="{StaticResource Tile}"><StackPanel><TextBlock Text="와이파이" FontSize="22"/><TextBlock Text="휴대폰으로 찍는 QR 보기" FontSize="14" FontWeight="Normal" Foreground="#B3AFDF" TextWrapping="Wrap" Margin="0,6,0,0"/></StackPanel></Button>
          <Button x:Name="Info" Style="{StaticResource Tile}"><StackPanel><TextBlock Text="이용 안내" FontSize="22"/><TextBlock Text="빔프로젝터·노래방·콘솔 사용법" FontSize="14" FontWeight="Normal" Foreground="#B3AFDF" TextWrapping="Wrap" Margin="0,6,0,0"/></StackPanel></Button>
          <Button x:Name="Ask" Style="{StaticResource Tile}"><StackPanel><TextBlock Text="문의하기" FontSize="22"/><TextBlock Text="카카오톡 채널 · 24시간 답해요" FontSize="14" FontWeight="Normal" Foreground="#B3AFDF" TextWrapping="Wrap" Margin="0,6,0,0"/></StackPanel></Button>
          <Button x:Name="Boot" Style="{StaticResource Tile}"><StackPanel><TextBlock Text="컴퓨터 다시 시작" FontSize="22"/><TextBlock Text="다 안 될 때. 한 번 더 물어봐요" FontSize="14" FontWeight="Normal" Foreground="#B3AFDF" TextWrapping="Wrap" Margin="0,6,0,0"/></StackPanel></Button>
        </UniformGrid>
      </Grid>
      <TextBlock x:Name="Msg" Grid.Row="2" FontSize="17" Foreground="{StaticResource Lamp}" Margin="8,2,0,0" Text="필요한 것을 눌러 주세요"/>
      <Border x:Name="View" Grid.RowSpan="3" Background="#F20E0C2C" CornerRadius="14" Visibility="Collapsed" Cursor="Hand">
        <Grid><Image x:Name="Pic" Stretch="Uniform" Margin="10"/><TextBlock Text="아무 곳이나 누르면 닫혀요" Foreground="#B3AFDF" FontSize="15" HorizontalAlignment="Center" VerticalAlignment="Bottom" Margin="0,0,0,6"/></Grid>
      </Border>
    </Grid>
  </Border>
</Window>
'@
$w = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $x))
$ui = @{}; 'Root','Bar','Branch','Close','Outs','Ins','SndSet','Disp','Reset','Wifi','Info','Ask','Boot','Msg','View','Pic' | ForEach-Object { $ui[$_] = $w.FindName($_) }
$ui.Branch.Text = $branch
$tile = $w.FindResource('Tile')
function Say([string]$t) { $ui.Msg.Text = $t }

function Show-Devices {
  foreach ($pair in @(@{ flow = 0; box = $ui.Outs }, @{ flow = 1; box = $ui.Ins })) {
    $pair.box.Children.Clear()
    $list = @(); try { $list = @(Get-PNSoundDevices $pair.flow) } catch { }
    if (-not $list.Count) { $t = New-Object Windows.Controls.TextBlock; $t.Text = '연결된 장치가 없어요'; $t.Foreground = '#B3AFDF'; $t.FontSize = 15; $t.Margin = '8,2,0,2'; [void]$pair.box.Children.Add($t); continue }
    foreach ($d in $list) {
      $b = New-Object Windows.Controls.Button; $b.Style = $tile; $b.FontSize = 16; $b.Margin = '6,4,6,4'
      $b.Content = $(if ($d.current) { "✓ $($d.label)" } else { $d.label }); $b.ToolTip = $d.name
      if ($d.current) { $b.Tag = 'on' }
      $b.DataContext = $d
      $b.Add_Click({ param($s, $e) $dev = $s.DataContext; try { Set-PNSoundDevice $dev.id; Say "바꿨어요: $($dev.label)"; Write-PNLog "도우미: 소리 장치 → $($dev.name)" 'user' } catch { Say "못 바꿨어요: $($_.Exception.Message)" }; Show-Devices })
      [void]$pair.box.Children.Add($b)
    }
  }
}
function Show-Picture([string]$name, [string]$none) {
  $f = Join-Path $GuideDir $name
  if (-not (Test-Path $f)) { Say $none; return }
  $bi = New-Object Windows.Media.Imaging.BitmapImage; $bi.BeginInit(); $bi.CacheOption = 'OnLoad'; $bi.UriSource = [Uri]$f; $bi.EndInit()
  $ui.Pic.Source = $bi; $ui.View.Visibility = 'Visible'
}
function Restore-Display {
  . (Join-Path $PSScriptRoot 'lib\Display.ps1')
  (Restore-PlayNDisplay (Join-Path $PN_ROOT 'display-profile.json')) -replace "`n", ' / '
}

$ui.Bar.Add_MouseLeftButtonDown({ $w.DragMove() })
$ui.Close.Add_Click({ $w.Close() })
$w.Add_KeyDown({ param($s, $e) if ($e.Key -eq 'Escape') { if ($ui.View.Visibility -eq 'Visible') { $ui.View.Visibility = 'Collapsed' } else { $w.Close() } } })
$ui.View.Add_MouseLeftButtonDown({ $ui.View.Visibility = 'Collapsed' })
$ui.SndSet.Add_Click({ Start-Process 'ms-settings:sound'; Say '소리 설정을 열었어요' })
$ui.Disp.Add_Click({ try { $r = Restore-Display; Say "화면: $r"; Write-PNLog "도우미: 화면 복원 $r" 'user' } catch { Say "화면을 못 되돌렸어요: $($_.Exception.Message)" } })
$ui.Reset.Add_Click({
  $o = @()
  try { $o += "화면 $(Restore-Display)" } catch { $o += '화면은 못 되돌림' }
  try { . (Join-Path $PSScriptRoot 'lib\Optimize.ps1'); [void](Set-PNOptUser); $o += '마우스·키보드 설정 되돌림' } catch { $o += '마우스·키보드는 못 되돌림' }
  Say ($o -join ' · '); Write-PNLog "도우미: 설정 초기화 $($o -join ' · ')" 'user'
})
$ui.Wifi.Add_Click({ Show-Picture 'wifi.png' '와이파이 안내가 아직 준비되지 않았어요. 문의하기를 눌러 주세요' })
$ui.Info.Add_Click({ Show-Picture 'guide.png' '이용 안내가 아직 준비되지 않았어요. 문의하기를 눌러 주세요' })
$ui.Ask.Add_Click({ Start-Process 'https://pf.kakao.com/_xoxhsuxj/chat'; Say '카카오톡 채널을 열었어요' })
$ui.Boot.Add_Click({
  $a = [Windows.MessageBox]::Show($w, "컴퓨터를 다시 시작할까요?`n열어 둔 게임과 프로그램은 모두 닫혀요.", 'Play N 도우미', 'YesNo', 'Question')
  if ($a -eq 'Yes') { Write-PNLog '도우미: 다시 시작' 'user'; & shutdown /r /t 5 /c 'Play N 도우미: 5초 뒤 다시 시작합니다' }
})

Show-Devices
if ($Shot) {
  $root = $w.Content; $w.Content = $null
  $root.Measure((New-Object Windows.Size 1040, 680)); $root.Arrange((New-Object Windows.Rect 0, 0, 1040, 680)); $root.UpdateLayout()
  $rt = New-Object Windows.Media.Imaging.RenderTargetBitmap 1040, 680, 96, 96, ([Windows.Media.PixelFormats]::Pbgra32); $rt.Render($root)
  $enc = New-Object Windows.Media.Imaging.PngBitmapEncoder; $enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($rt))
  $fs = [IO.File]::Create($Shot); $enc.Save($fs); $fs.Close(); return
}
[void]$w.ShowDialog()
