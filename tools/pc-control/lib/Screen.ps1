# Play N Control - 화면 한 장 찍기 · 소리 크기 (로그인한 사용자 화면에서 UserHelper 가 부른다)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
if (-not ('PlayN.Av' -as [type])) {
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
namespace PlayN {
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioEndpointVolume {
    int f(); int g(); int h(); int i();
    int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
    int j();
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int k(); int l(); int m(); int n();
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
    int GetMute(out bool pbMute);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { int Activate(ref Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
  public static class Av {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    static IAudioEndpointVolume Vol() {
      var en = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator; IMMDevice dev = null;
      Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out dev));
      IAudioEndpointVolume v = null; var id = typeof(IAudioEndpointVolume).GUID;
      Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, 0, out v)); return v;
    }
    public static int GetVolume() { float f; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out f)); return (int)Math.Round(f * 100); }
    public static void SetVolume(int pct) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, pct)) / 100f, Guid.Empty)); }
    public static bool GetMute() { bool b; Marshal.ThrowExceptionForHR(Vol().GetMute(out b)); return b; }
    public static void SetMute(bool on) { Marshal.ThrowExceptionForHR(Vol().SetMute(on, Guid.Empty)); }
  }
}
'@
}

# 모니터 전체를 한 장으로 찍어 줄여서 JPEG 로 저장한다. 돌려주는 값: 너비, 높이
function Save-PNScreenShot([string]$Path, [int]$MaxWidth = 1280, [int]$Quality = 55) {
  [void][PlayN.Av]::SetProcessDPIAware()
  $vs = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap($vs.Width, $vs.Height)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.CopyFromScreen($vs.Left, $vs.Top, 0, 0, $bmp.Size)
    $w = [math]::Min($MaxWidth, $vs.Width); $h = [int]($vs.Height * $w / $vs.Width)
    $small = New-Object System.Drawing.Bitmap($w, $h)
    $g2 = [System.Drawing.Graphics]::FromImage($small)
    try {
      $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
      $g2.DrawImage($bmp, 0, 0, $w, $h)
      $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
      $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
      $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$Quality)
      $small.Save($Path, $enc, $ep)
    } finally { $g2.Dispose(); $small.Dispose() }
    return "$w,$h"
  } finally { $g.Dispose(); $bmp.Dispose() }
}

# 바탕화면 그림 바꾸기 (현재 사용자)
function Set-PNWallpaper([string]$Path) {
  if (-not ('PlayN.Wp' -as [type])) { Add-Type -Namespace PlayN -Name Wp -MemberDefinition '[DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool SystemParametersInfo(int a, int b, string c, int d);' }
  [void][PlayN.Wp]::SystemParametersInfo(20, 0, $Path, 3)
}
