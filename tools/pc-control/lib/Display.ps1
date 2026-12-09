# Play N Control - 모니터 복원 모듈 (사용자 세션에서 실행)
# 저장: 지금 모니터 배치(해상도·주사율·위치·주 모니터)를 profile.json 에 기록
# 복원: (줄었을 때만 확장 모드) → 위치·주 모니터 한 번에 → 해상도·주사율 → 실제 값이 저장본과 같은지 확인. 저장본이 없으면 각 모니터를 지금 해상도의 최고 주사율로
$ErrorActionPreference = 'Stop'

if (-not ('PlayN.Disp' -as [type])) {
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
namespace PlayN {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
    public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields;
    public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput;
    public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
    public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight; public int dmDisplayFlags; public int dmDisplayFrequency;
    public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType; public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct DISPLAY_DEVICE {
    public int cb;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
    public int StateFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
  }
  public class Mon { public string Name; public string Adapter; public bool Primary; public int W; public int H; public int Hz; public int X; public int Y; public int MaxHz; }
  public static class Disp {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string dev, uint i, ref DISPLAY_DEVICE dd, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string dev, ref DEVMODE dm, IntPtr hwnd, uint flags, IntPtr lp);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string dev, IntPtr dm, IntPtr hwnd, uint flags, IntPtr lp);
    [DllImport("user32.dll")] static extern int SetDisplayConfig(uint np, IntPtr pa, uint nm, IntPtr ma, uint flags);
    const int ENUM_CURRENT = -1;
    const int DM_POSITION = 0x20, DM_PELSWIDTH = 0x80000, DM_PELSHEIGHT = 0x100000, DM_DISPLAYFREQUENCY = 0x400000;
    const uint CDS_UPDATEREGISTRY = 1, CDS_SET_PRIMARY = 0x10, CDS_NORESET = 0x10000000;

    static DEVMODE NewDm() { var d = new DEVMODE(); d.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); return d; }
    public static List<Mon> List() {
      var r = new List<Mon>();
      for (uint i = 0; ; i++) {
        var dd = new DISPLAY_DEVICE(); dd.cb = Marshal.SizeOf(dd);
        if (!EnumDisplayDevices(null, i, ref dd, 0)) break;
        if ((dd.StateFlags & 1) == 0) continue; // 바탕화면에 붙은 것만
        var dm = NewDm();
        if (!EnumDisplaySettings(dd.DeviceName, ENUM_CURRENT, ref dm)) continue;
        var m = new Mon { Name = dd.DeviceName, Adapter = dd.DeviceString, Primary = (dd.StateFlags & 4) != 0,
          W = dm.dmPelsWidth, H = dm.dmPelsHeight, Hz = dm.dmDisplayFrequency, X = dm.dmPositionX, Y = dm.dmPositionY };
        m.MaxHz = MaxHz(dd.DeviceName, m.W, m.H);
        r.Add(m);
      }
      return r;
    }
    public static int MaxHz(string dev, int w, int h) {
      int best = 0; var dm = NewDm();
      for (int k = 0; EnumDisplaySettings(dev, k, ref dm); k++) {
        if (dm.dmPelsWidth == w && dm.dmPelsHeight == h && dm.dmDisplayFrequency > best) best = dm.dmDisplayFrequency;
        dm = NewDm();
      }
      return best;
    }
    public static int Extend() { return SetDisplayConfig(0, IntPtr.Zero, 0, IntPtr.Zero, 0x80 | 0x4); } // SDC_APPLY | SDC_TOPOLOGY_EXTEND
    public static int Set(string dev, int w, int h, int hz, int x, int y, bool primary) {
      var dm = NewDm();
      if (!EnumDisplaySettings(dev, ENUM_CURRENT, ref dm)) return -99;
      dm.dmPelsWidth = w; dm.dmPelsHeight = h; dm.dmDisplayFrequency = hz; dm.dmPositionX = x; dm.dmPositionY = y;
      dm.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY | DM_POSITION;
      uint f = CDS_UPDATEREGISTRY | CDS_NORESET; if (primary) f |= CDS_SET_PRIMARY;
      return ChangeDisplaySettingsEx(dev, ref dm, IntPtr.Zero, f, IntPtr.Zero);
    }
    public static int Apply() { return ChangeDisplaySettingsEx(null, IntPtr.Zero, IntPtr.Zero, 0, IntPtr.Zero); }
    // 해상도·주사율만 바꾼다 (위치는 Place 가 맡는다). 저장이 막히면 이번 세션에만 적용
    public static int SetMode(string dev, int w, int h, int hz) {
      var dm = NewDm();
      if (!EnumDisplaySettings(dev, ENUM_CURRENT, ref dm)) return -99;
      dm.dmPelsWidth = w; dm.dmPelsHeight = h; dm.dmDisplayFrequency = hz;
      dm.dmFields = DM_PELSWIDTH | DM_PELSHEIGHT | DM_DISPLAYFREQUENCY;
      int r = ChangeDisplaySettingsEx(dev, ref dm, IntPtr.Zero, CDS_UPDATEREGISTRY, IntPtr.Zero);
      if (r != 0) r = ChangeDisplaySettingsEx(dev, ref dm, IntPtr.Zero, 0, IntPtr.Zero);
      return r;
    }
    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint np, out uint nm);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint np, IntPtr paths, ref uint nm, IntPtr modes, IntPtr topo);
    [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(IntPtr req);
    static string SrcName(long luid, int id) {
      IntPtr p = Marshal.AllocHGlobal(84);
      try {
        for (int i = 0; i < 84; i++) Marshal.WriteByte(p, i, 0);
        Marshal.WriteInt32(p, 0, 1); Marshal.WriteInt32(p, 4, 84); Marshal.WriteInt64(p, 8, luid); Marshal.WriteInt32(p, 16, id);
        if (DisplayConfigGetDeviceInfo(p) != 0) return "";
        return Marshal.PtrToStringUni(new IntPtr(p.ToInt64() + 20));
      } finally { Marshal.FreeHGlobal(p); }
    }
    // 모니터 위치·주 모니터를 한 번에 옮기고 윈도우 설정에 저장한다 (주 모니터 = 위치 0,0)
    // 예전 방식(ChangeDisplaySettingsEx 로 하나씩)은 주 모니터가 바뀌는 배치에서 실패했다
    public static int Place(string[] names, int[] xs, int[] ys) {
      const int PATH = 72, MODE = 64; uint np, nm;
      int rc = GetDisplayConfigBufferSizes(2, out np, out nm); if (rc != 0) return rc;
      IntPtr pp = Marshal.AllocHGlobal((int)np * PATH), pm = Marshal.AllocHGlobal((int)nm * MODE);
      try {
        rc = QueryDisplayConfig(2, ref np, pp, ref nm, pm, IntPtr.Zero); if (rc != 0) return rc;
        for (int i = 0; i < np; i++) {
          long b = pp.ToInt64() + i * PATH;
          int idx = Marshal.ReadInt32(new IntPtr(b + 12)); if (idx < 0 || idx >= nm) continue;
          long m = pm.ToInt64() + (long)idx * MODE; if (Marshal.ReadInt32(new IntPtr(m)) != 1) continue;
          int k = Array.IndexOf(names, SrcName(Marshal.ReadInt64(new IntPtr(b)), Marshal.ReadInt32(new IntPtr(b + 8)))); if (k < 0) continue;
          Marshal.WriteInt32(new IntPtr(m + 28), xs[k]); Marshal.WriteInt32(new IntPtr(m + 32), ys[k]);
        }
        return SetDisplayConfig(np, pp, nm, pm, 0x80 | 0x20 | 0x200 | 0x400); // APPLY | USE_SUPPLIED | SAVE_TO_DATABASE | ALLOW_CHANGES
      } finally { Marshal.FreeHGlobal(pp); Marshal.FreeHGlobal(pm); }
    }
  }
}
'@
}

function Get-PlayNMonitors { [PlayN.Disp]::List() }

function Save-PlayNDisplay([string]$Path) {
  $mons = @(Get-PlayNMonitors)
  if (-not $mons.Count) { throw '연결된 모니터를 못 찾았어요' }
  $mons | Select-Object Name, Adapter, Primary, W, H, Hz, X, Y, MaxHz | ConvertTo-Json -Depth 3 | Set-Content -Path $Path -Encoding UTF8
  "모니터 $($mons.Count)대 저장: " + (($mons | ForEach-Object { "$($_.W)x$($_.H)@$($_.Hz)Hz" }) -join ' / ')
}

function Restore-PlayNDisplay([string]$Path) {
  $log = @()
  $saved = $null
  if ($Path -and (Test-Path $Path)) { $j = Get-Content $Path -Raw -Encoding UTF8 | ConvertFrom-Json; $saved = @($j) }
  $now = @(Get-PlayNMonitors)
  # 이미 저장한 배치와 같으면 화면을 건드리지 않는다 (쓸데없는 신호 재연결로 모니터가 꺼지는 것 방지)
  if ($saved -and $saved.Count -eq $now.Count -and -not @($saved | Where-Object { $s = $_; -not ($now | Where-Object { $_.Name -eq $s.Name -and $_.W -eq $s.W -and $_.H -eq $s.H -and $_.Hz -eq $s.Hz -and $_.X -eq $s.X -and $_.Y -eq $s.Y -and $_.Primary -eq $s.Primary }) }).Count) {
    return '이미 저장한 배치와 같음 (바꾼 것 없음): ' + (($now | ForEach-Object { "$($_.W)x$($_.H)@$($_.Hz)Hz" + $(if ($_.Primary) { '(주)' } else { '' }) }) -join ' / ')
  }
  # 확장 모드 강제는 화면이 복제·꺼짐으로 줄었을 때만 (이미 확장인데 부르면 주사율이 기본값으로 떨어진다)
  if (-not $saved -or $now.Count -lt $saved.Count) {
    $rc = [PlayN.Disp]::Extend(); $log += "확장 모드 적용(코드 $rc)"
    Start-Sleep -Seconds 2
    $now = @(Get-PlayNMonitors)
  }
  if ($saved) {
    if ($saved.Count -ne $now.Count) { $log += "저장 $($saved.Count)대 / 지금 $($now.Count)대 (케이블 확인 필요)" }
    $have = @($saved | Where-Object { $n = $_.Name; $now | Where-Object { $_.Name -eq $n } })
    foreach ($s in $saved) { if ($have -notcontains $s) { $log += "$($s.Name) 연결 안 됨" } }
    if ($have.Count) {
      $names = [string[]]@($have | ForEach-Object { $_.Name }); $xs = [int[]]@($have | ForEach-Object { $_.X }); $ys = [int[]]@($have | ForEach-Object { $_.Y })
      $p = [PlayN.Disp]::Place($names, $xs, $ys); $log += "위치·주 모니터 → 코드 $p"
      Start-Sleep -Seconds 2
      $changed = $false
      foreach ($s in $have) {
        $c = @(Get-PlayNMonitors) | Where-Object { $_.Name -eq $s.Name }
        if ($c -and ($c.W -ne $s.W -or $c.H -ne $s.H -or $c.Hz -ne $s.Hz)) {
          $r = [PlayN.Disp]::SetMode($s.Name, [int]$s.W, [int]$s.H, [int]$s.Hz); $changed = $true
          $log += "$($s.Name) $($s.W)x$($s.H)@$($s.Hz)Hz → 코드 $r"
        }
      }
      # 해상도가 바뀌면 위치가 밀릴 수 있어 한 번 더 맞추고 저장한다
      if ($changed) { Start-Sleep -Seconds 2; $p = [PlayN.Disp]::Place($names, $xs, $ys); $log += "위치 다시 맞춤 → 코드 $p" }
    }
  } else {
    foreach ($m in $now) {
      if ($m.MaxHz -gt $m.Hz) {
        $r = [PlayN.Disp]::SetMode($m.Name, $m.W, $m.H, $m.MaxHz)
        $log += "$($m.Name) 최고 주사율 $($m.MaxHz)Hz → 코드 $r"
      }
    }
  }
  Start-Sleep -Seconds 2
  $after = @(Get-PlayNMonitors)
  $log += "지금: " + (($after | ForEach-Object { "$($_.W)x$($_.H)@$($_.Hz)Hz" + $(if ($_.Primary) { '(주)' } else { '' }) }) -join ' / ')
  if ($saved) {
    $miss = @($saved | Where-Object { $s = $_; -not ($after | Where-Object { $_.Name -eq $s.Name -and $_.W -eq $s.W -and $_.H -eq $s.H -and $_.Hz -eq $s.Hz -and $_.X -eq $s.X -and $_.Y -eq $s.Y -and $_.Primary -eq $s.Primary }) })
    if ($miss.Count) { throw (($log + "복원 실패: $(@($miss | ForEach-Object { $_.Name }) -join ', ') 가 저장한 배치와 달라요") -join "`n") }
    $log += '저장한 배치와 일치'
  }
  $log -join "`n"
}
