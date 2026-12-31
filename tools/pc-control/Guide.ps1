# Play N Control - 손님 도우미 창. 바탕화면 "Play N 도우미" 아이콘을 누르면 뜬다 (로그인한 사용자 화면에서 실행)
#   소리(헤드셋·스피커 전환, 크기), 마우스 빠르기, 화면 원래대로, 전부 처음으로, 와이파이·이용 안내 그림, 문의하기, 다시 시작
#   -Shot <png> 를 주면 창을 띄우지 않고 그림으로만 저장한다 (확인용)
param([string]$Shot, [string]$GuideDir)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\Common.ps1')
. (Join-Path $PSScriptRoot 'lib\Sound.ps1')
. (Join-Path $PSScriptRoot 'lib\Desk.ps1')
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
if (-not ('PlayN.Mouse' -as [type])) {
  Add-Type -Namespace PlayN -Name Mouse -MemberDefinition @'
[DllImport("user32.dll", EntryPoint = "SystemParametersInfo")] static extern bool Get(uint a, uint b, ref int v, uint f);
[DllImport("user32.dll", EntryPoint = "SystemParametersInfo")] static extern bool Set(uint a, uint b, IntPtr v, uint f);
public static int Speed() { int v = 10; Get(0x0070, 0, ref v, 0); return v; }
public static void Speed(int v) { Set(0x0071, 0, (IntPtr)Math.Max(1, Math.Min(20, v)), 3); }
'@
}
$MOUSE_DEFAULT = 10   # 윈도우 기본 포인터 속도 (11칸 중 6번째)
if (-not $GuideDir) { $GuideDir = Join-Path $PN_ROOT 'guide' }

[xml]$x = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Play N 도우미" Width="1040" Height="720" WindowStyle="None" AllowsTransparency="True" Background="Transparent"
        WindowStartupLocation="CenterScreen" Topmost="True" ResizeMode="NoResize" FontFamily="Malgun Gothic" ShowInTaskbar="True">
  <Window.Resources>
    <SolidColorBrush x:Key="Ink" Color="#F3F1FF"/><SolidColorBrush x:Key="Mute" Color="#B3AFDF"/><SolidColorBrush x:Key="Lamp" Color="#FFB547"/>
    <Style x:Key="Ico" TargetType="TextBlock"><Setter Property="FontFamily" Value="Segoe MDL2 Assets"/><Setter Property="Foreground" Value="#FFB547"/><Setter Property="HorizontalAlignment" Value="Center"/></Style>
    <Style x:Key="Tile" TargetType="Button">
      <Setter Property="Foreground" Value="#F3F1FF"/><Setter Property="FontSize" Value="18"/><Setter Property="FontWeight" Value="Bold"/><Setter Property="Cursor" Value="Hand"/><Setter Property="Margin" Value="6"/>
      <Setter Property="Template"><Setter.Value><ControlTemplate TargetType="Button">
        <Border x:Name="b" Background="#241F63" BorderBrush="#473F9E" BorderThickness="1" CornerRadius="14" Padding="12,10">
          <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
        </Border>
        <ControlTemplate.Triggers>
          <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="b" Property="Background" Value="#2F2980"/><Setter TargetName="b" Property="BorderBrush" Value="#FFB547"/></Trigger>
          <Trigger Property="IsPressed" Value="True"><Setter TargetName="b" Property="Background" Value="#1C1850"/></Trigger>
          <Trigger Property="Tag" Value="on"><Setter TargetName="b" Property="BorderBrush" Value="#FFB547"/><Setter TargetName="b" Property="BorderThickness" Value="3"/><Setter TargetName="b" Property="Background" Value="#3A3296"/></Trigger>
          <Trigger Property="IsEnabled" Value="False"><Setter TargetName="b" Property="Opacity" Value="0.45"/></Trigger>
        </ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key="Box" TargetType="Border"><Setter Property="Background" Value="#1C1850"/><Setter Property="BorderBrush" Value="#352F7A"/><Setter Property="BorderThickness" Value="1"/><Setter Property="CornerRadius" Value="16"/><Setter Property="Padding" Value="16,12"/><Setter Property="Margin" Value="0,0,0,12"/></Style>
    <Style x:Key="Head" TargetType="TextBlock"><Setter Property="FontSize" Value="21"/><Setter Property="FontWeight" Value="Bold"/><Setter Property="Foreground" Value="#FFB547"/><Setter Property="VerticalAlignment" Value="Center"/></Style>
  </Window.Resources>
  <Border x:Name="Root" Background="#16133F" BorderBrush="#473F9E" BorderThickness="1" CornerRadius="20" Padding="26,18,26,14">
    <Grid>
      <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
      <Grid x:Name="Bar" Background="Transparent" Margin="0,0,0,12">
        <StackPanel Orientation="Horizontal" VerticalAlignment="Center">
          <TextBlock Text="Play N" FontSize="30" FontWeight="Black" Foreground="{StaticResource Ink}"/>
          <TextBlock Text=" 도우미" FontSize="30" FontWeight="Black" Foreground="{StaticResource Lamp}"/>
          <TextBlock Text="누르면 바로 바뀌어요" FontSize="17" Foreground="{StaticResource Mute}" VerticalAlignment="Bottom" Margin="16,0,0,5"/>
        </StackPanel>
        <Button x:Name="Close" Style="{StaticResource Tile}" HorizontalAlignment="Right" FontSize="16" Margin="0" Width="96" Height="44" Content="닫기"/>
      </Grid>
      <StackPanel Grid.Row="1">
        <Border Style="{StaticResource Box}"><Grid>
          <Grid.ColumnDefinitions><ColumnDefinition Width="150"/><ColumnDefinition Width="*"/><ColumnDefinition Width="*"/><ColumnDefinition Width="300"/></Grid.ColumnDefinitions>
          <StackPanel VerticalAlignment="Center"><TextBlock Text="&#xE767;" FontSize="34" Style="{StaticResource Ico}" HorizontalAlignment="Left"/><TextBlock Text="소리" Style="{StaticResource Head}" Margin="0,6,0,0"/><TextBlock Text="어디로 들을까요?" FontSize="14" Foreground="{StaticResource Mute}"/></StackPanel>
          <Button x:Name="Head" Grid.Column="1" Style="{StaticResource Tile}" Height="112"><StackPanel><TextBlock Text="&#xE7F6;" FontSize="34" Style="{StaticResource Ico}"/><TextBlock Text="헤드셋" FontSize="22" HorizontalAlignment="Center" Margin="0,6,0,0"/><TextBlock x:Name="HeadSub" FontSize="13" FontWeight="Normal" Foreground="#B3AFDF" HorizontalAlignment="Center" TextTrimming="CharacterEllipsis"/></StackPanel></Button>
          <Button x:Name="Spk" Grid.Column="2" Style="{StaticResource Tile}" Height="112"><StackPanel><TextBlock Text="&#xE7F5;" FontSize="34" Style="{StaticResource Ico}"/><TextBlock Text="스피커" FontSize="22" HorizontalAlignment="Center" Margin="0,6,0,0"/><TextBlock x:Name="SpkSub" FontSize="13" FontWeight="Normal" Foreground="#B3AFDF" HorizontalAlignment="Center" TextTrimming="CharacterEllipsis"/></StackPanel></Button>
          <StackPanel Grid.Column="3" VerticalAlignment="Center" Margin="14,0,0,0">
            <DockPanel><TextBlock Text="소리 크기" FontSize="16" Foreground="{StaticResource Ink}" FontWeight="Bold"/><TextBlock x:Name="VolTxt" FontSize="16" Foreground="{StaticResource Lamp}" FontWeight="Bold" HorizontalAlignment="Right"/></DockPanel>
            <Slider x:Name="Vol" Minimum="0" Maximum="100" SmallChange="2" LargeChange="10" Margin="0,8,0,8" IsMoveToPointEnabled="True"/>
            <Button x:Name="More" Style="{StaticResource Tile}" FontSize="14" FontWeight="Normal" Margin="0" Height="36" Content="마이크·다른 장치 고르기"/>
          </StackPanel>
        </Grid></Border>
        <Border Style="{StaticResource Box}"><Grid>
          <Grid.ColumnDefinitions><ColumnDefinition Width="150"/><ColumnDefinition Width="*"/><ColumnDefinition Width="150"/></Grid.ColumnDefinitions>
          <StackPanel VerticalAlignment="Center"><TextBlock Text="&#xE962;" FontSize="34" Style="{StaticResource Ico}" HorizontalAlignment="Left"/><TextBlock Text="마우스" Style="{StaticResource Head}" Margin="0,6,0,0"/><TextBlock Text="빠르기를 맞춰요" FontSize="14" Foreground="{StaticResource Mute}"/></StackPanel>
          <StackPanel Grid.Column="1" VerticalAlignment="Center" Margin="6,0,14,0">
            <DockPanel><TextBlock Text="느리게" FontSize="15" Foreground="{StaticResource Mute}"/><TextBlock Text="빠르게" FontSize="15" Foreground="{StaticResource Mute}" HorizontalAlignment="Right"/></DockPanel>
            <Slider x:Name="Mou" Minimum="1" Maximum="20" TickFrequency="1" IsSnapToTickEnabled="True" TickPlacement="BottomRight" Margin="0,6,0,2" IsMoveToPointEnabled="True"/>
            <TextBlock x:Name="MouTxt" FontSize="15" Foreground="{StaticResource Lamp}" FontWeight="Bold" HorizontalAlignment="Center"/>
          </StackPanel>
          <Button x:Name="MouDef" Grid.Column="2" Style="{StaticResource Tile}" Height="64" Content="기본으로"/>
        </Grid></Border>
        <Border Style="{StaticResource Box}" Margin="0"><Grid>
          <Grid.ColumnDefinitions><ColumnDefinition Width="150"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>
          <StackPanel VerticalAlignment="Center"><TextBlock Text="&#xE897;" FontSize="34" Style="{StaticResource Ico}" HorizontalAlignment="Left"/><TextBlock Text="도움" Style="{StaticResource Head}" Margin="0,6,0,0"/><TextBlock Text="안 될 때 눌러요" FontSize="14" Foreground="{StaticResource Mute}"/></StackPanel>
          <UniformGrid Grid.Column="1" Columns="3" Rows="2">
            <Button x:Name="Disp" Style="{StaticResource Tile}" Height="92"><StackPanel><TextBlock Text="&#xE7F4;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="화면이 이상해요" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Reset" Style="{StaticResource Tile}" Height="92"><StackPanel><TextBlock Text="&#xE72C;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="전부 처음으로" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Boot" Style="{StaticResource Tile}" Height="92"><StackPanel><TextBlock Text="&#xE7E8;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="컴퓨터 다시 시작" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Wifi" Style="{StaticResource Tile}" Height="92"><StackPanel><TextBlock Text="&#xE701;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="와이파이 연결" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Info" Style="{StaticResource Tile}" Height="92"><StackPanel><TextBlock Text="&#xE946;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="이용 안내 보기" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Ask" Style="{StaticResource Tile}" Height="92"><StackPanel><TextBlock Text="&#xE8BD;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="카카오톡으로 문의" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
          </UniformGrid>
        </Grid></Border>
      </StackPanel>
      <TextBlock x:Name="Msg" Grid.Row="2" FontSize="17" Foreground="{StaticResource Lamp}" Margin="8,10,0,0" Text="필요한 것을 눌러 주세요" TextTrimming="CharacterEllipsis"/>
      <Border x:Name="Pick" Grid.RowSpan="3" Background="#FA16133F" CornerRadius="14" Visibility="Collapsed" Padding="10">
        <DockPanel>
          <Button x:Name="PickClose" DockPanel.Dock="Bottom" Style="{StaticResource Tile}" Height="48" Width="200" Content="돌아가기"/>
          <ScrollViewer VerticalScrollBarVisibility="Auto"><StackPanel>
            <TextBlock Text="소리 나오는 곳" Style="{StaticResource Head}" Margin="8,4,0,6"/><StackPanel x:Name="Outs"/>
            <TextBlock Text="마이크" Style="{StaticResource Head}" Margin="8,16,0,6"/><StackPanel x:Name="Ins"/>
            <Button x:Name="SndSet" Style="{StaticResource Tile}" FontSize="15" FontWeight="Normal" Height="40" Margin="6,14,6,4" Content="윈도우 소리 설정 열기"/>
          </StackPanel></ScrollViewer>
        </DockPanel>
      </Border>
      <Border x:Name="View" Grid.RowSpan="3" Background="#F20E0C2C" CornerRadius="14" Visibility="Collapsed" Cursor="Hand">
        <Grid><Image x:Name="Pic" Stretch="Uniform" Margin="10"/><TextBlock Text="아무 곳이나 누르면 닫혀요" Foreground="#B3AFDF" FontSize="15" HorizontalAlignment="Center" VerticalAlignment="Bottom" Margin="0,0,0,6"/></Grid>
      </Border>
    </Grid>
  </Border>
</Window>
'@
$w = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $x))
$ui = @{}; 'Root','Bar','Close','Head','HeadSub','Spk','SpkSub','Vol','VolTxt','More','Mou','MouTxt','MouDef','Disp','Reset','Boot','Wifi','Info','Ask','Msg','Pick','PickClose','Outs','Ins','SndSet','View','Pic' | ForEach-Object { $ui[$_] = $w.FindName($_) }
$tile = $w.FindResource('Tile')
$script:busy = $false; $script:headDev = $null; $script:spkDev = $null; $script:headMic = $null
function Say([string]$t) { $ui.Msg.Text = $t }
function Short([string]$label) { ($label -replace '^[^·]+·\s*', '') }

# 장치 상태를 다시 읽어 큰 버튼과 목록을 맞춘다
function Sync-Sound {
  $outs = @(); $ins = @()
  try { $outs = @(Get-PNSoundDevices 0) } catch { }
  try { $ins = @(Get-PNSoundDevices 1) } catch { }
  $script:headDev = $outs | Where-Object { $_.kind -eq 1 } | Sort-Object { -[int]$_.current } | Select-Object -First 1
  $script:spkDev = $outs | Where-Object { $_.kind -eq 2 } | Sort-Object { -[int]$_.current } | Select-Object -First 1
  if (-not $script:spkDev) { $script:spkDev = $outs | Where-Object { $_.kind -ge 3 } | Sort-Object { -[int]$_.current } | Select-Object -First 1 }
  $script:headMic = $ins | Where-Object { $_.kind -eq 1 } | Select-Object -First 1
  $ui.Head.IsEnabled = [bool]$script:headDev; $ui.Spk.IsEnabled = [bool]$script:spkDev
  $ui.Head.Tag = $(if ($script:headDev -and $script:headDev.current) { 'on' } else { $null })
  $ui.Spk.Tag = $(if ($script:spkDev -and $script:spkDev.current) { 'on' } else { $null })
  $ui.HeadSub.Text = $(if (-not $script:headDev) { '연결된 헤드셋이 없어요' } elseif ($script:headDev.current) { '지금 사용 중' } else { Short $script:headDev.label })
  $ui.SpkSub.Text = $(if (-not $script:spkDev) { '연결된 스피커가 없어요' } elseif ($script:spkDev.current) { '지금 사용 중' } else { Short $script:spkDev.label })
  foreach ($pair in @(@{ list = $outs; box = $ui.Outs }, @{ list = $ins; box = $ui.Ins })) {
    $pair.box.Children.Clear()
    if (-not $pair.list.Count) { $t = New-Object Windows.Controls.TextBlock; $t.Text = '연결된 장치가 없어요'; $t.Foreground = '#B3AFDF'; $t.FontSize = 15; $t.Margin = '8,2,0,2'; [void]$pair.box.Children.Add($t); continue }
    foreach ($d in $pair.list) {
      $b = New-Object Windows.Controls.Button; $b.Style = $tile; $b.FontSize = 16; $b.Height = 46; $b.Margin = '6,4,6,4'
      $b.Content = $(if ($d.current) { "$($d.label)  (지금 사용 중)" } else { $d.label }); if ($d.current) { $b.Tag = 'on' }
      $b.DataContext = $d
      $b.Add_Click({ param($s, $e) Use-Device $s.DataContext })
      [void]$pair.box.Children.Add($b)
    }
  }
  $script:busy = $true
  try { $v = [PlayN.Av]::GetVolume(); $ui.Vol.Value = $v; $ui.VolTxt.Text = "$v%" } catch { $ui.VolTxt.Text = '' }
  $script:busy = $false
}
function Use-Device($dev, $mic) {
  if (-not $dev) { return }
  try {
    Set-PNSoundDevice $dev.id
    if ($mic) { try { Set-PNSoundDevice $mic.id } catch { } }
    Say "소리를 바꿨어요 → $($dev.label)"; Write-PNLog "도우미: 소리 장치 → $($dev.name)" 'user'
  } catch { Say "못 바꿨어요: $($_.Exception.Message)" }
  Sync-Sound
}
function Show-Mouse { $v = [PlayN.Mouse]::Speed(); $script:busy = $true; $ui.Mou.Value = $v; $script:busy = $false; $ui.MouTxt.Text = "지금 $v 칸$(if ($v -eq $MOUSE_DEFAULT) { ' (기본)' })" }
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
$w.Add_KeyDown({ param($s, $e) if ($e.Key -eq 'Escape') { if ($ui.View.Visibility -eq 'Visible') { $ui.View.Visibility = 'Collapsed' } elseif ($ui.Pick.Visibility -eq 'Visible') { $ui.Pick.Visibility = 'Collapsed' } else { $w.Close() } } })
$w.Add_Activated({ Sync-Sound; Show-Mouse })   # 헤드셋을 꽂았다 뺐을 때 창으로 돌아오면 다시 읽는다
$ui.View.Add_MouseLeftButtonDown({ $ui.View.Visibility = 'Collapsed' })
$ui.Head.Add_Click({ Use-Device $script:headDev $script:headMic })
$ui.Spk.Add_Click({ Use-Device $script:spkDev $null })
$ui.Vol.Add_ValueChanged({ if ($script:busy) { return }; $v = [int]$ui.Vol.Value; try { [PlayN.Av]::SetVolume($v); if ($v -gt 0) { [PlayN.Av]::SetMute($false) }; $ui.VolTxt.Text = "$v%" } catch { } })
$ui.More.Add_Click({ $ui.Pick.Visibility = 'Visible' })
$ui.PickClose.Add_Click({ $ui.Pick.Visibility = 'Collapsed' })
$ui.SndSet.Add_Click({ Start-Process 'ms-settings:sound'; Say '윈도우 소리 설정을 열었어요' })
$ui.Mou.Add_ValueChanged({ if ($script:busy) { return }; [PlayN.Mouse]::Speed([int]$ui.Mou.Value); Show-Mouse })
$ui.MouDef.Add_Click({ [PlayN.Mouse]::Speed($MOUSE_DEFAULT); Show-Mouse; Say '마우스 빠르기를 기본으로 돌렸어요' })
$ui.Disp.Add_Click({ try { $r = Restore-Display; Say "화면: $r"; Write-PNLog "도우미: 화면 복원 $r" 'user' } catch { Say "화면을 못 되돌렸어요: $($_.Exception.Message)" } })
$ui.Reset.Add_Click({
  $o = @()
  try { [void](Restore-Display); $o += '화면' } catch { }
  try { . (Join-Path $PSScriptRoot 'lib\Optimize.ps1'); [void](Set-PNOptUser); $o += '키보드·마우스 설정' } catch { }
  try { [PlayN.Mouse]::Speed($MOUSE_DEFAULT); Show-Mouse; $o += '마우스 빠르기' } catch { }
  Say $(if ($o.Count) { "처음 상태로 돌렸어요: $($o -join ', ')" } else { '돌리지 못했어요. 카카오톡으로 문의해 주세요' }); Write-PNLog "도우미: 전부 처음으로 ($($o -join ', '))" 'user'
})
$ui.Wifi.Add_Click({ Show-Picture 'wifi.png' '와이파이 안내가 아직 준비되지 않았어요. 카카오톡으로 문의해 주세요' })
$ui.Info.Add_Click({ Show-Picture 'guide.png' '이용 안내가 아직 준비되지 않았어요. 카카오톡으로 문의해 주세요' })
$ui.Ask.Add_Click({ Start-Process 'https://pf.kakao.com/_xoxhsuxj/chat'; Say '카카오톡 채널을 열었어요' })
$ui.Boot.Add_Click({
  $a = [Windows.MessageBox]::Show($w, "컴퓨터를 다시 시작할까요?`n열어 둔 게임과 프로그램은 모두 닫혀요.", 'Play N 도우미', 'YesNo', 'Question')
  if ($a -eq 'Yes') { Write-PNLog '도우미: 다시 시작' 'user'; & shutdown /r /t 5 /c 'Play N 도우미: 5초 뒤 다시 시작합니다' }
})

Sync-Sound; Show-Mouse
if ($Shot) {
  $root = $w.Content; $w.Content = $null
  $root.Measure((New-Object Windows.Size 1040, 720)); $root.Arrange((New-Object Windows.Rect 0, 0, 1040, 720)); $root.UpdateLayout()
  $rt = New-Object Windows.Media.Imaging.RenderTargetBitmap 1040, 720, 96, 96, ([Windows.Media.PixelFormats]::Pbgra32); $rt.Render($root)
  $enc = New-Object Windows.Media.Imaging.PngBitmapEncoder; $enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($rt))
  $fs = [IO.File]::Create($Shot); $enc.Save($fs); $fs.Close(); return
}
[void]$w.ShowDialog()
