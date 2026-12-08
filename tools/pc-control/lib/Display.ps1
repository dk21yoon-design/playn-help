# Play N Control - 모니터 복원 모듈 (사용자 세션에서 실행)
# 저장: 지금 모니터 배치(해상도·주사율·위치·주 모니터)를 profile.json 에 기록
# 복원: 확장 모드 강제 → 저장한 배치 적용. 저장본이 없으면 각 모니터를 지금 해상도의 최고 주사율로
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
  $rc = [PlayN.Disp]::Extend(); $log += "확장 모드 적용(코드 $rc)"
  Start-Sleep -Seconds 2
  $now = @(Get-PlayNMonitors)
  $saved = $null
  if ($Path -and (Test-Path $Path)) { $j = Get-Content $Path -Raw -Encoding UTF8 | ConvertFrom-Json; $saved = @($j) }
  if ($saved) {
    if ($saved.Count -ne $now.Count) { $log += "저장 $($saved.Count)대 / 지금 $($now.Count)대 (케이블 확인 필요)" }
    foreach ($s in $saved) {
      if (-not ($now | Where-Object { $_.Name -eq $s.Name })) { $log += "$($s.Name) 연결 안 됨"; continue }
      $r = [PlayN.Disp]::Set($s.Name, [int]$s.W, [int]$s.H, [int]$s.Hz, [int]$s.X, [int]$s.Y, [bool]$s.Primary)
      $log += "$($s.Name) $($s.W)x$($s.H)@$($s.Hz)Hz → 코드 $r"
    }
  } else {
    foreach ($m in $now) {
      if ($m.MaxHz -gt $m.Hz) {
        $r = [PlayN.Disp]::Set($m.Name, $m.W, $m.H, $m.MaxHz, $m.X, $m.Y, $m.Primary)
        $log += "$($m.Name) 최고 주사율 $($m.MaxHz)Hz → 코드 $r"
      }
    }
  }
  $a = [PlayN.Disp]::Apply(); $log += "적용(코드 $a, 0이면 정상)"
  Start-Sleep -Seconds 2
  $after = @(Get-PlayNMonitors)
  $log += "지금: " + (($after | ForEach-Object { "$($_.W)x$($_.H)@$($_.Hz)Hz" + $(if ($_.Primary) { '(주)' } else { '' }) }) -join ' / ')
  $log -join "`n"
}
