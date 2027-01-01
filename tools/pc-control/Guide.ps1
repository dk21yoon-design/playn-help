# Play N Control - 손님 도우미 창. 바탕화면 "Play N 도우미" 아이콘을 누르면 뜬다 (로그인한 사용자 화면에서 실행)
#   소리(헤드셋·스피커 전환, 크기), 마우스 빠르기, 안 될 때 순서 안내(소리·화면·키보드 마우스), 전부 처음으로,
#   퇴실 시각·남은 시간, 와이파이 QR·비밀번호, 이용 안내, AI 상담·카카오톡 문의, 다시 시작
#   넣은 기준: playn.kr/help 상담 기록 170건에서 손님이 실제로 물은 것 (연장·시간 22, 컴퓨터 8, 소리 5, 모니터 5, 헤드셋 4, 와이파이 2)
#   -Shot <png> 를 주면 창을 띄우지 않고 그림으로만 저장한다 (확인용). -ShotView fix-sound|fix-display|fix-input|wifi 로 겹침 화면도 찍는다
param([string]$Shot, [string]$GuideDir, [string]$StateDir, [string]$ShotView)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\Common.ps1')
. (Join-Path $PSScriptRoot 'lib\Sound.ps1')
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
if (-not $StateDir) { $StateDir = $PN_STATE }
$KAKAO = 'https://pf.kakao.com/_xoxhsuxj/chat'
$SLUG = @{ '홍대루프탑점' = 'hongdae'; '연남루프탑점' = 'yeonnam'; '연트럴파크점' = 'yeontral' }
# 안 될 때 순서. 지점마다 다른 요령은 서버 안내(guide.json 의 tips)에 적으면 아래에 덧붙는다
$FIX = @{
  sound   = @{ title = '소리가 안 나요'; steps = @(
      '위쪽 헤드셋·스피커 버튼 중 듣고 싶은 쪽을 눌러 주세요. 주황 테두리가 지금 소리 나는 곳이에요',
      '헤드셋은 전원 스위치를 켜 주세요. 충전이 없으면 소리가 안 나요',
      '헤드셋과 같은 표시가 붙은 USB 수신기가 본체에 꽂혀 있는지 봐 주세요. 뺐다 꽂고 10초 기다리면 다시 잡혀요',
      '게임 안에서만 안 들리면 게임 소리 설정의 출력 장치를 기본 장치로 맞춰 주세요') }
  display = @{ title = '화면이 이상해요'; steps = @(
      '모니터가 까맣다면 마우스를 움직이고 모니터 전원 버튼을 눌러 주세요',
      '한쪽 모니터만 안 나오면 모니터 뒤 동그란 전원선을 뽑고 10초 뒤 다시 꽂아 주세요',
      '화면이 흐리거나 끊기면 게임 화면 설정에서 해상도와 주사율을 가장 높은 값으로 골라 주세요',
      '그래도 안 되면 아래 컴퓨터 다시 시작을 눌러 주세요') }
  input   = @{ title = '키보드·마우스가 안 돼요'; steps = @(
      '무선 제품은 바닥이나 옆의 전원 스위치를 켜 주세요',
      '제품과 같은 표시가 붙은 USB 수신기가 꽂혀 있는지 봐 주세요',
      '수신기를 다른 USB 구멍에 옮겨 꽂고 10초 기다려 주세요',
      '마우스가 너무 빠르거나 느리면 창을 닫고 마우스 빠르기에서 기본으로를 눌러 주세요') }
}

[xml]$x = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Play N 도우미" Width="1100" Height="660" WindowStyle="None" AllowsTransparency="True" Background="Transparent"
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
        <StackPanel Orientation="Horizontal" HorizontalAlignment="Right" VerticalAlignment="Center">
          <Border x:Name="TimeBox" Background="#241F63" BorderBrush="#473F9E" BorderThickness="1" CornerRadius="12" Padding="14,0" Height="44" Margin="0,0,10,0" Visibility="Collapsed">
            <StackPanel Orientation="Horizontal" VerticalAlignment="Center"><TextBlock Text="&#xE823;" FontSize="18" Style="{StaticResource Ico}" VerticalAlignment="Center" Margin="0,0,8,0"/><TextBlock x:Name="TimeTxt" FontSize="17" FontWeight="Bold" Foreground="{StaticResource Ink}" VerticalAlignment="Center"/></StackPanel>
          </Border>
          <Button x:Name="Ext" Style="{StaticResource Tile}" FontSize="15" Margin="0,0,10,0" Width="108" Height="44" Content="연장 문의" Visibility="Collapsed"/>
          <Button x:Name="Close" Style="{StaticResource Tile}" FontSize="16" Margin="0" Width="96" Height="44" Content="닫기"/>
        </StackPanel>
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
          <UniformGrid Grid.Column="1" Columns="4" Rows="2">
            <Button x:Name="Fsnd" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE74F;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="소리가 안 나요" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Disp" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE7F4;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="화면이 이상해요" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Finp" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE765;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="키보드·마우스 문제" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Reset" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE72C;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="전부 처음으로" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Wifi" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE701;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="와이파이 QR·비밀번호" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Info" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE946;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="이용 안내 보기" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Ai" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE82F;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="AI에게 물어보기" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
            <Button x:Name="Ask" Style="{StaticResource Tile}" Height="88" FontSize="16"><StackPanel><TextBlock Text="&#xE8BD;" FontSize="26" Style="{StaticResource Ico}"/><TextBlock Text="카카오톡으로 문의" HorizontalAlignment="Center" Margin="0,6,0,0"/></StackPanel></Button>
          </UniformGrid>
        </Grid></Border>
      </StackPanel>
      <Grid Grid.Row="2" Margin="8,10,0,0">
        <Grid.ColumnDefinitions><ColumnDefinition Width="*"/><ColumnDefinition Width="Auto"/><ColumnDefinition Width="Auto"/><ColumnDefinition Width="Auto"/></Grid.ColumnDefinitions>
        <TextBlock x:Name="Msg" FontSize="17" Foreground="{StaticResource Lamp}" Text="필요한 것을 눌러 주세요" TextTrimming="CharacterEllipsis" VerticalAlignment="Center"/>
        <TextBlock x:Name="Spec" Grid.Column="1" FontSize="14" Foreground="{StaticResource Mute}" VerticalAlignment="Center" Margin="12,0,12,0"/>
        <Button x:Name="Rep" Grid.Column="2" Style="{StaticResource Tile}" FontSize="14" Margin="0,0,8,0" Height="36" Width="120" Content="고장 신고"/>
        <Button x:Name="Boot" Grid.Column="3" Style="{StaticResource Tile}" FontSize="14" FontWeight="Normal" Margin="0" Height="36" Width="150" Content="컴퓨터 다시 시작"/>
      </Grid>
      <Border x:Name="Fix" Grid.RowSpan="3" Background="#FA16133F" CornerRadius="14" Visibility="Collapsed" Padding="26,14">
        <DockPanel>
          <StackPanel DockPanel.Dock="Bottom" Orientation="Horizontal" HorizontalAlignment="Center">
            <Button x:Name="FixOk" Style="{StaticResource Tile}" Height="52" Width="190" Content="됐어요"/>
            <Button x:Name="FixBoot" Style="{StaticResource Tile}" Height="52" Width="220" Content="컴퓨터 다시 시작"/>
            <Button x:Name="FixAsk" Style="{StaticResource Tile}" Height="52" Width="260" Content="아직 안 돼요 · 문의하기"/>
          </StackPanel>
          <StackPanel>
            <TextBlock x:Name="FixTitle" FontSize="28" FontWeight="Bold" Foreground="{StaticResource Lamp}"/>
            <TextBlock x:Name="FixDone" FontSize="17" Foreground="{StaticResource Ink}" Margin="0,8,0,8" TextWrapping="Wrap"/>
            <StackPanel x:Name="FixSteps"/>
          </StackPanel>
        </DockPanel>
      </Border>
      <Border x:Name="RepView" Grid.RowSpan="3" Background="#FA16133F" CornerRadius="14" Visibility="Collapsed" Padding="26,14">
        <DockPanel>
          <Button x:Name="RepClose" DockPanel.Dock="Bottom" Style="{StaticResource Tile}" Height="48" Width="200" Content="돌아가기"/>
          <StackPanel>
            <TextBlock Text="어떤 문제인가요?" FontSize="28" FontWeight="Bold" Foreground="{StaticResource Lamp}"/>
            <TextBlock Text="누르면 이 자리 이름과 함께 바로 전달돼요" FontSize="17" Foreground="{StaticResource Ink}" Margin="0,8,0,12"/>
            <UniformGrid x:Name="RepList" Columns="2"/>
          </StackPanel>
        </DockPanel>
      </Border>
      <Border x:Name="WifiView" Grid.RowSpan="3" Background="#FA16133F" CornerRadius="14" Visibility="Collapsed" Cursor="Hand">
        <Grid>
          <StackPanel Orientation="Horizontal" HorizontalAlignment="Center" VerticalAlignment="Center">
            <Border x:Name="QrBox" Background="White" CornerRadius="16" Padding="20"><Image x:Name="QrImg" Width="320" Height="320" RenderOptions.BitmapScalingMode="NearestNeighbor"/></Border>
            <StackPanel VerticalAlignment="Center" Margin="44,0,0,0" MaxWidth="520">
              <TextBlock Text="와이파이" FontSize="32" FontWeight="Bold" Foreground="{StaticResource Lamp}"/>
              <TextBlock x:Name="WfHow" Text="휴대폰 카메라로 QR을 비추면 바로 연결돼요" FontSize="17" Foreground="{StaticResource Mute}" Margin="0,6,0,0" TextWrapping="Wrap"/>
              <TextBlock Text="이름" FontSize="15" Foreground="{StaticResource Mute}" Margin="0,26,0,2"/>
              <TextBlock x:Name="WfName" FontSize="30" FontWeight="Bold" Foreground="{StaticResource Ink}" TextWrapping="Wrap"/>
              <TextBlock Text="비밀번호" FontSize="15" Foreground="{StaticResource Mute}" Margin="0,18,0,2"/>
              <TextBlock x:Name="WfPw" FontSize="34" FontWeight="Bold" Foreground="{StaticResource Ink}" FontFamily="Consolas" TextWrapping="Wrap"/>
            </StackPanel>
          </StackPanel>
          <TextBlock Text="아무 곳이나 누르면 닫혀요" Foreground="#B3AFDF" FontSize="15" HorizontalAlignment="Center" VerticalAlignment="Bottom" Margin="0,0,0,10"/>
        </Grid>
      </Border>
      <Border x:Name="Pick" Grid.RowSpan="3" Background="#FA16133F" CornerRadius="14" Visibility="Collapsed" Padding="10">
        <DockPanel>
          <Button x:Name="PickClose" DockPanel.Dock="Bottom" Style="{StaticResource Tile}" Height="48" Width="200" Content="돌아가기"/>
          <ScrollViewer VerticalScrollBarVisibility="Auto"><StackPanel>
            <TextBlock Text="소리 나오는 곳" Style="{StaticResource Head}" Margin="8,4,0,6"/><StackPanel x:Name="Outs"/>
            <TextBlock Text="마이크" Style="{StaticResource Head}" Margin="8,16,0,6"/><StackPanel x:Name="Ins"/>
            <Grid Margin="6,10,6,0">
              <Grid.ColumnDefinitions><ColumnDefinition Width="190"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>
              <Button x:Name="MicTest" Style="{StaticResource Tile}" FontSize="16" Height="46" Margin="0" Content="마이크 테스트"/>
              <StackPanel Grid.Column="1" VerticalAlignment="Center" Margin="16,0,6,0">
                <ProgressBar x:Name="MicBar" Height="16" Minimum="0" Maximum="100" Foreground="#FFB547" Background="#241F63" BorderBrush="#473F9E"/>
                <TextBlock x:Name="MicTxt" FontSize="14" Foreground="{StaticResource Mute}" Margin="0,6,0,0" Text="누르고 말해 보세요. 막대가 움직이면 마이크가 되는 거예요"/>
              </StackPanel>
            </Grid>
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
$ui = @{}; 'Root','Bar','Close','Head','HeadSub','Spk','SpkSub','Vol','VolTxt','More','Mou','MouTxt','MouDef','Disp','Reset','Boot','Wifi','Info','Ask','Msg','TimeBox','TimeTxt','Ext','Fsnd','Finp','Ai','Spec','Fix','FixOk','FixBoot','FixAsk','FixTitle','FixDone','FixSteps','Rep','RepView','RepClose','RepList','WifiView','QrBox','QrImg','WfHow','WfName','WfPw','MicTest','MicBar','MicTxt','Pick','PickClose','Outs','Ins','SndSet','View','Pic' | ForEach-Object { $ui[$_] = $w.FindName($_) }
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
  try { $v = [PlayN.Snd]::Volume(); $ui.Vol.Value = $v; $ui.VolTxt.Text = "$v%" } catch { $ui.VolTxt.Text = '' }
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
function Read-State([string]$name) { try { $f = Join-Path $StateDir $name; if (Test-Path $f) { return (Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json) } } catch { }; $null }
# 퇴실 시각과 남은 시간 (에이전트가 5분마다 받아 둔 예약 정보). 정보가 오래됐거나 예약이 없으면 숨긴다
function Show-Time {
  $show = $false; $r = Read-State 'room.json'
  if ($r) {
    $script:branch = "$($r.branch)"
    try {
      $fresh = ((Get-Date) - [datetimeoffset]::Parse("$($r.at)").LocalDateTime).TotalMinutes -lt 20
      if ($fresh -and $r.room.busy -and $r.room.busy_until) {
        $end = [datetimeoffset]::Parse("$($r.room.busy_until)").LocalDateTime.AddMinutes(-30)   # 서버는 퇴실 30분 뒤까지 사용 중으로 본다
        $left = [int][math]::Floor(($end - (Get-Date)).TotalMinutes)
        if ($left -gt 0) {
          $t = $(if ($left -ge 60) { "$([int][math]::Floor($left / 60))시간 $($left % 60)분" } else { "$left분" })
          $ui.TimeTxt.Text = "퇴실 $($end.ToString('HH:mm')) · $t 남음"; $ui.TimeTxt.Foreground = $(if ($left -le 20) { '#FFB547' } else { '#F3F1FF' }); $show = $true
        }
      }
    } catch { }
    try { $g = ("$($r.spec.gpu)" -replace 'NVIDIA GeForce |AMD Radeon ', ''); if ($g) { $ui.Spec.Text = "이 자리 · $g · 램 $($r.spec.ram_gb)GB" } } catch { }
  }
  $ui.TimeBox.Visibility = $(if ($show) { 'Visible' } else { 'Collapsed' }); $ui.Ext.Visibility = $ui.TimeBox.Visibility
}
function Show-Fix([string]$key, [string]$done) {
  $f = $FIX[$key]; $ui.FixTitle.Text = $f.title; $ui.FixDone.Text = $done; $ui.FixDone.Visibility = $(if ($done) { 'Visible' } else { 'Collapsed' })
  $steps = @($f.steps); try { $g = Read-State 'guide.json'; if ($g -and $g.tips -and $g.tips.$key) { $steps += @($g.tips.$key | ForEach-Object { "$_" }) } } catch { }
  $ui.FixSteps.Children.Clear(); $i = 0
  foreach ($s in $steps) {
    $i++; $b = New-Object Windows.Controls.Border; $b.Background = '#1C1850'; $b.BorderBrush = '#352F7A'; $b.BorderThickness = '1'; $b.CornerRadius = '12'; $b.Padding = '16,9'; $b.Margin = '0,4'
    $d = New-Object Windows.Controls.DockPanel
    $n = New-Object Windows.Controls.TextBlock; $n.Text = "$i"; $n.Width = 34; $n.FontSize = 22; $n.FontWeight = 'Bold'; $n.Foreground = '#FFB547'; $n.VerticalAlignment = 'Center'
    $t = New-Object Windows.Controls.TextBlock; $t.Text = $s; $t.FontSize = 18; $t.Foreground = '#F3F1FF'; $t.TextWrapping = 'Wrap'; $t.VerticalAlignment = 'Center'
    [void]$d.Children.Add($n); [void]$d.Children.Add($t); $b.Child = $d; [void]$ui.FixSteps.Children.Add($b)
  }
  $ui.Fix.Visibility = 'Visible'
}
# 와이파이: 서버가 보낸 이름·비밀번호와 QR 칸을 그린다. 없으면 예전 방식(guide 폴더의 wifi.png)
function Show-Wifi {
  $g = Read-State 'guide.json'
  if (-not ($g -and $g.wifi -and $g.wifi.ssid)) { Show-Picture 'wifi.png' '와이파이 안내가 아직 준비되지 않았어요. 카카오톡으로 문의해 주세요'; return }
  $ui.WfName.Text = "$($g.wifi.ssid)"; $ui.WfPw.Text = $(if ($g.wifi.pw) { "$($g.wifi.pw)" } else { '없음' })
  $rows = @($g.wifi.qr); $ok = $false
  if ($rows.Count -ge 21) {
    try {
      $q = 2; $n = $rows.Count + $q * 2; $px = New-Object byte[] ($n * $n); for ($i = 0; $i -lt $px.Length; $i++) { $px[$i] = 255 }
      for ($y = 0; $y -lt $rows.Count; $y++) { $line = "$($rows[$y])"; for ($x = 0; $x -lt $line.Length; $x++) { if ($line[$x] -eq '1') { $px[($y + $q) * $n + $x + $q] = 0 } } }
      $ui.QrImg.Source = [Windows.Media.Imaging.BitmapSource]::Create($n, $n, 96, 96, [Windows.Media.PixelFormats]::Gray8, $null, $px, $n); $ok = $true
    } catch { }
  }
  $ui.QrBox.Visibility = $(if ($ok) { 'Visible' } else { 'Collapsed' }); $ui.WfHow.Text = $(if ($ok) { '휴대폰 카메라로 QR을 비추면 바로 연결돼요' } else { '휴대폰 와이파이 목록에서 아래 이름을 골라 주세요' })
  $ui.WifiView.Visibility = 'Visible'
}
# 마이크 테스트: 15초 동안 들어오는 소리 크기만 막대로 보여 준다
$script:micLeft = 0; $script:micMax = 0
$micTimer = New-Object Windows.Threading.DispatcherTimer; $micTimer.Interval = [TimeSpan]::FromMilliseconds(80)
function Stop-Mic([string]$txt) {
  $micTimer.Stop(); try { [PlayN.Snd]::MicClose() } catch { }
  $ui.MicBar.Value = 0; $ui.MicTest.Content = '마이크 테스트'; $ui.MicTest.Tag = $null; if ($txt) { $ui.MicTxt.Text = $txt }
}
$micTimer.Add_Tick({
  $v = 0; try { $v = [PlayN.Snd]::MicPeak() } catch { }
  $ui.MicBar.Value = [math]::Min(100, $v * 2); if ($v -gt $script:micMax) { $script:micMax = $v }   # 말소리는 보통 절반 아래라 막대는 두 배로 보여 준다
  $script:micLeft--
  if ($script:micLeft -le 0) { Stop-Mic $(if ($script:micMax -ge 3) { '마이크가 잘 들어와요' } else { '소리가 안 들어왔어요. 위에서 다른 마이크를 고르거나 헤드셋 마이크 스위치를 확인해 주세요' }) }
})
function Start-Mic {
  if ($micTimer.IsEnabled) { Stop-Mic '누르고 말해 보세요. 막대가 움직이면 마이크가 되는 거예요'; return }
  try { [PlayN.Snd]::MicOpen() } catch { $ui.MicTxt.Text = '마이크를 열지 못했어요. 연결된 마이크가 있는지 확인해 주세요'; return }
  $script:micLeft = 190; $script:micMax = 0; $ui.MicTest.Content = '그만하기'; $ui.MicTest.Tag = 'on'; $ui.MicTxt.Text = '지금 말해 보세요 (15초)'; $micTimer.Start()
}
function Open-Kakao([string]$say) { Start-Process $KAKAO; Say $say }
function Ask-Boot {
  $a = [Windows.MessageBox]::Show($w, "컴퓨터를 다시 시작할까요?`n열어 둔 게임과 프로그램은 모두 닫혀요.", 'Play N 도우미', 'YesNo', 'Question')
  if ($a -eq 'Yes') { Write-PNLog '도우미: 다시 시작' 'user'; & shutdown /r /t 5 /c 'Play N 도우미: 5초 뒤 다시 시작합니다' }
}
function Restore-Display {
  . (Join-Path $PSScriptRoot 'lib\Display.ps1')
  (Restore-PlayNDisplay (Join-Path $PN_ROOT 'display-profile.json')) -replace "`n", ' / '
}

$ui.Bar.Add_MouseLeftButtonDown({ $w.DragMove() })
$ui.Close.Add_Click({ $w.Close() })
$w.Add_KeyDown({ param($s, $e) if ($e.Key -eq 'Escape') { if ($ui.RepView.Visibility -eq 'Visible') { $ui.RepView.Visibility = 'Collapsed' } elseif ($ui.View.Visibility -eq 'Visible') { $ui.View.Visibility = 'Collapsed' } elseif ($ui.WifiView.Visibility -eq 'Visible') { $ui.WifiView.Visibility = 'Collapsed' } elseif ($ui.Fix.Visibility -eq 'Visible') { $ui.Fix.Visibility = 'Collapsed' } elseif ($ui.Pick.Visibility -eq 'Visible') { Stop-Mic ''; $ui.Pick.Visibility = 'Collapsed' } else { $w.Close() } } })
$w.Add_Activated({ Sync-Sound; Show-Mouse; Show-Time })   # 헤드셋을 꽂았다 뺐을 때 창으로 돌아오면 다시 읽는다
$ui.View.Add_MouseLeftButtonDown({ $ui.View.Visibility = 'Collapsed' })
$ui.Head.Add_Click({ Use-Device $script:headDev $script:headMic })
$ui.Spk.Add_Click({ Use-Device $script:spkDev $null })
$ui.Vol.Add_ValueChanged({ if ($script:busy) { return }; $v = [int]$ui.Vol.Value; try { [PlayN.Snd]::Volume($v); $ui.VolTxt.Text = "$v%" } catch { } })
$ui.More.Add_Click({ $ui.Pick.Visibility = 'Visible' })
$ui.PickClose.Add_Click({ Stop-Mic ''; $ui.Pick.Visibility = 'Collapsed' })
$ui.MicTest.Add_Click({ Start-Mic })
$w.Add_Closed({ try { $micTimer.Stop(); [PlayN.Snd]::MicClose() } catch { } })
$ui.SndSet.Add_Click({ Start-Process 'ms-settings:sound'; Say '윈도우 소리 설정을 열었어요' })
$ui.Mou.Add_ValueChanged({ if ($script:busy) { return }; [PlayN.Mouse]::Speed([int]$ui.Mou.Value); Show-Mouse })
$ui.MouDef.Add_Click({ [PlayN.Mouse]::Speed($MOUSE_DEFAULT); Show-Mouse; Say '마우스 빠르기를 기본으로 돌렸어요' })
$ui.WifiView.Add_MouseLeftButtonDown({ $ui.WifiView.Visibility = 'Collapsed' })
$ui.FixOk.Add_Click({ $ui.Fix.Visibility = 'Collapsed'; Say '다행이에요. 또 안 되면 다시 눌러 주세요' })
$ui.FixAsk.Add_Click({ Open-Kakao '카카오톡 채널을 열었어요. 자리 번호와 증상을 알려 주세요' })
$ui.FixBoot.Add_Click({ Ask-Boot })
$ui.Fsnd.Add_Click({
  $done = ''
  try { $v = [PlayN.Snd]::Volume(); if ($v -lt 15) { [PlayN.Snd]::Volume(40); $done = '소리 크기가 너무 작아서 40%로 올리고 음소거를 풀었어요.' } else { [PlayN.Snd]::Volume($v); $done = "음소거는 풀어 두었어요. 지금 소리 크기는 $v% 예요." } } catch { }
  Sync-Sound; Write-PNLog '도우미: 소리가 안 나요' 'user'; Show-Fix 'sound' $done
})
$ui.Disp.Add_Click({
  $done = ''; try { $r = Restore-Display; $done = "모니터 배치를 처음 맞춰 둔 대로 돌렸어요. ($r)" } catch { }
  Write-PNLog "도우미: 화면이 이상해요 $done" 'user'; Show-Fix 'display' $done
})
$ui.Finp.Add_Click({ Write-PNLog '도우미: 키보드·마우스 문제' 'user'; Show-Fix 'input' '' })
$ui.Ext.Add_Click({ Open-Kakao '카카오톡 채널을 열었어요. 연장하고 싶은 시간을 보내 주세요' })
$ui.Ai.Add_Click({ $u = 'https://playn.kr/help/'; if ($SLUG[$script:branch]) { $u += "?b=$($SLUG[$script:branch])" }; Start-Process $u; Say 'AI 상담 창을 열었어요. 출입·연장·이용 방법을 물어보세요' })
$ui.Reset.Add_Click({
  $o = @()
  try { [void](Restore-Display); $o += '화면' } catch { }
  try { . (Join-Path $PSScriptRoot 'lib\Optimize.ps1'); [void](Set-PNOptUser); $o += '키보드·마우스 설정' } catch { }
  try { [PlayN.Mouse]::Speed($MOUSE_DEFAULT); Show-Mouse; $o += '마우스 빠르기' } catch { }
  Say $(if ($o.Count) { "처음 상태로 돌렸어요: $($o -join ', ')" } else { '돌리지 못했어요. 카카오톡으로 문의해 주세요' }); Write-PNLog "도우미: 전부 처음으로 ($($o -join ', '))" 'user'
})
$ui.Wifi.Add_Click({ Show-Wifi })
$ui.Info.Add_Click({
  if (Test-Path (Join-Path $GuideDir 'guide.png')) { Show-Picture 'guide.png' ''; return }
  $u = 'https://playn.kr/guide/'; if ($SLUG[$script:branch]) { $u += "?b=$($SLUG[$script:branch])" }; Start-Process $u; Say '이용 안내 페이지를 열었어요'
})
$ui.Ask.Add_Click({ Open-Kakao '카카오톡 채널을 열었어요' })
$ui.Boot.Add_Click({ Ask-Boot })
# 고장 신고: 고른 증상을 파일로 남기면 에이전트가 바로 서버로 보낸다. 같은 사람이 계속 누르지 않게 1분에 한 번만 받는다
$script:repAt = [datetime]::MinValue
foreach ($r in '컴퓨터가 느리거나 멈춰요', '게임이 안 켜져요', '소리·마이크가 안 돼요', '모니터가 안 나와요', '키보드·마우스가 안 돼요', '인터넷이 안 돼요', '자리로 와 주세요', '다른 문제예요') {
  $b = New-Object Windows.Controls.Button; $b.Style = $tile; $b.FontSize = 19; $b.Height = 82; $b.Margin = '6'; $b.Content = $r
  $b.Add_Click({
      $ui.RepView.Visibility = 'Collapsed'
      if (((Get-Date) - $script:repAt).TotalSeconds -lt 60) { Say '방금 신고를 보냈어요. 1분 뒤에 다시 보낼 수 있어요'; return }
      try { Write-PNEvt 'report' "$($this.Content)"; $script:repAt = Get-Date; Say '신고를 보냈어요. 급하면 카카오톡으로도 알려 주세요' } catch { Say '신고를 보내지 못했어요. 카카오톡으로 알려 주세요' }
    })
  [void]$ui.RepList.Children.Add($b)
}
$ui.Rep.Add_Click({ $ui.RepView.Visibility = 'Visible' })
$ui.RepClose.Add_Click({ $ui.RepView.Visibility = 'Collapsed' })

$script:branch = ''
Sync-Sound; Show-Mouse; Show-Time
if ($ShotView -eq 'report') { $ui.RepView.Visibility = 'Visible' }
if ($ShotView -eq 'pick') { $ui.Pick.Visibility = 'Visible' }
if ($ShotView -like 'fix-*') { Show-Fix ($ShotView -replace '^fix-', '') '' } elseif ($ShotView -eq 'wifi') { Show-Wifi }
if ($Shot) {
  $root = $w.Content; $w.Content = $null
  $root.Measure((New-Object Windows.Size 1100, 660)); $root.Arrange((New-Object Windows.Rect 0, 0, 1100, 660)); $root.UpdateLayout()
  $rt = New-Object Windows.Media.Imaging.RenderTargetBitmap 1100, 660, 96, 96, ([Windows.Media.PixelFormats]::Pbgra32); $rt.Render($root)
  $enc = New-Object Windows.Media.Imaging.PngBitmapEncoder; $enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($rt))
  $fs = [IO.File]::Create($Shot); $enc.Save($fs); $fs.Close(); return
}
$timer = New-Object Windows.Threading.DispatcherTimer; $timer.Interval = [TimeSpan]::FromSeconds(30); $timer.Add_Tick({ Show-Time }); $timer.Start()
[void]$w.ShowDialog()
