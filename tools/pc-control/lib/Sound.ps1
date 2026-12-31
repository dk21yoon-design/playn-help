# Play N Control - 소리 나오는 곳·마이크 목록 보기와 바꾸기 (손님 도우미 창이 부른다)
if (-not ('PlayN.Snd' -as [type])) {
  Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
namespace PlayN {
  [StructLayout(LayoutKind.Sequential)] public struct PKey { public Guid fmtid; public int pid; }
  [StructLayout(LayoutKind.Explicit)] public struct PVar { [FieldOffset(0)] public short vt; [FieldOffset(8)] public IntPtr p; }
  [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPropStore { int GetCount(out int c); int GetAt(int i, out PKey k); int GetValue(ref PKey k, out PVar v); int SetValue(ref PKey k, ref PVar v); int Commit(); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDev { int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); int OpenPropertyStore(int access, out IPropStore s); int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); int GetState(out int st); }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDevCol { int GetCount(out int c); int Item(int i, out IDev d); }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDevEnum { int EnumAudioEndpoints(int flow, int mask, out IDevCol c); int GetDefaultAudioEndpoint(int flow, int role, out IDev d); }
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DevEnumObj { }
  [Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IPolicy {
    int GetMixFormat(); int GetDeviceFormat(); int ResetDeviceFormat(); int SetDeviceFormat(); int GetProcessingPeriod(); int SetProcessingPeriod();
    int GetShareMode(); int SetShareMode(); int GetPropertyValue(); int SetPropertyValue();
    int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role); int SetEndpointVisibility();
  }
  [ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")] class PolicyObj { }
  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IEpVol {
    int f(); int g(); int h(); int i();
    int SetScalar(float level, Guid ctx);
    int j();
    int GetScalar(out float level);
    int k(); int l(); int m(); int n();
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, Guid ctx);
    int GetMute(out bool mute);
  }
  // 마이크 테스트용: 마이크를 잠깐 열어 "지금 들어오는 소리 크기"만 읽는다 (소리 내용은 읽지도 저장하지도 않는다)
  [Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudCli {
    int Initialize(int share, int flags, long dur, long period, IntPtr fmt, IntPtr session);
    int GetBufferSize(out int n); int GetStreamLatency(out long l); int GetCurrentPadding(out int n); int IsFormatSupported(int share, IntPtr fmt, out IntPtr closest);
    int GetMixFormat(out IntPtr fmt); int GetDevicePeriod(out long d, out long m); int Start(); int Stop(); int Reset();
  }
  [Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMeter { int GetPeakValue(out float peak); }
  public static class Snd {
    static IAudCli micCli; static IMeter micMeter;
    public static void MicOpen() {
      MicClose();
      var en = (IDevEnum)(new DevEnumObj()); IDev d; Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(1, 1, out d));
      var iid = typeof(IAudCli).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref iid, 23, IntPtr.Zero, out o)); var c = (IAudCli)o;
      IntPtr fmt; Marshal.ThrowExceptionForHR(c.GetMixFormat(out fmt));
      try { Marshal.ThrowExceptionForHR(c.Initialize(0, 0, 2000000, 0, fmt, IntPtr.Zero)); } finally { Marshal.FreeCoTaskMem(fmt); }
      Marshal.ThrowExceptionForHR(c.Start());
      var mid = typeof(IMeter).GUID; object m; Marshal.ThrowExceptionForHR(d.Activate(ref mid, 23, IntPtr.Zero, out m));
      micCli = c; micMeter = (IMeter)m;
    }
    public static int MicPeak() { if (micMeter == null) return 0; float f; if (micMeter.GetPeakValue(out f) != 0) return 0; return (int)Math.Round(Math.Min(1f, f) * 100); }
    public static void MicClose() {
      try { if (micCli != null) { micCli.Stop(); Marshal.ReleaseComObject(micCli); } } catch { }
      try { if (micMeter != null) Marshal.ReleaseComObject(micMeter); } catch { }
      micCli = null; micMeter = null;
    }
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref PVar v);
    // flow: 0 = 소리 나오는 곳, 1 = 마이크. 돌려주는 값: "id|이름|기본이면 1"
    public static string[] List(int flow) {
      var r = new List<string>(); var en = (IDevEnum)(new DevEnumObj());
      string def = ""; IDev dd; if (en.GetDefaultAudioEndpoint(flow, 1, out dd) == 0 && dd != null) dd.GetId(out def);
      IDevCol col; if (en.EnumAudioEndpoints(flow, 1, out col) != 0) return r.ToArray();
      int n; col.GetCount(out n);
      for (int i = 0; i < n; i++) {
        IDev d; col.Item(i, out d); string id; d.GetId(out id); string name = id;
        IPropStore ps; if (d.OpenPropertyStore(0, out ps) == 0) {
          var k = new PKey { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 }; PVar v;
          if (ps.GetValue(ref k, out v) == 0) { if (v.vt == 31 && v.p != IntPtr.Zero) name = Marshal.PtrToStringUni(v.p); PropVariantClear(ref v); }
        }
        r.Add(id + "|" + name + "|" + (id == def ? "1" : "0"));
      }
      return r.ToArray();
    }
    // 지금 소리 나오는 장치의 크기 (0~100). 같은 창에서 장치 목록과 함께 쓰려고 여기 따로 둔다
    static IEpVol Ep() {
      var en = (IDevEnum)(new DevEnumObj()); IDev d; Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out d));
      var iid = typeof(IEpVol).GUID; object o; Marshal.ThrowExceptionForHR(d.Activate(ref iid, 23, IntPtr.Zero, out o)); return (IEpVol)o;
    }
    public static int Volume() { float f; Marshal.ThrowExceptionForHR(Ep().GetScalar(out f)); return (int)Math.Round(f * 100); }
    public static void Volume(int pct) { var e = Ep(); Marshal.ThrowExceptionForHR(e.SetScalar(Math.Max(0, Math.Min(100, pct)) / 100f, Guid.Empty)); if (pct > 0) e.SetMute(false, Guid.Empty); }
    public static void SetDefault(string id) { var p = (IPolicy)(new PolicyObj()); for (int role = 0; role < 3; role++) { int hr = p.SetDefaultEndpoint(id, role); if (hr != 0) Marshal.ThrowExceptionForHR(hr); } }
  }
}
'@
}

# 손님이 알아보기 쉬운 이름으로 바꾼다. kind: 1 헤드셋, 2 스피커, 3 모니터 소리, 4 그 밖
function Get-PNSoundLabel([string]$Name, [int]$Flow) {
  $inner = $Name; if ($Name -match '\((.+)\)\s*$') { $inner = $Matches[1] }
  $front = ($Name -replace '\s*\(.*$', '').Trim()
  if ($Name -match 'NVIDIA High Definition|AMD High Definition|Intel.*Display Audio|HDMI|DisplayPort') { return @{ kind = 3; label = "모니터 소리 · $front" } }
  if ($Name -match 'Headset|헤드셋|Headphone|헤드폰|이어폰|Barracuda|Arctis|HyperX|Cloud|Kraken|BlackShark|Hands-Free|Buds|AirPods|G\d{3}\b|PRO X|Virtuoso|VOID') { return @{ kind = 1; label = "$(if ($Flow -eq 1) { '헤드셋 마이크' } else { '헤드셋' }) · $inner" } }
  if ($Flow -eq 1) { return @{ kind = 2; label = "마이크 · $inner" } }
  if ($Name -match 'Realtek|스피커|Speaker') { return @{ kind = 2; label = "스피커 · $inner" } }
  return @{ kind = 4; label = $Name }
}

function Get-PNSoundDevices([int]$Flow = 0) {
  $all = @([PlayN.Snd]::List($Flow) | ForEach-Object { $p = $_ -split '\|', 3; $l = Get-PNSoundLabel $p[1] $Flow; [pscustomobject]@{ id = $p[0]; name = $p[1]; label = $l.label; kind = $l.kind; current = ($p[2] -eq '1') } })
  $all | Sort-Object kind, label   # 받는 쪽에서 @( ) 로 감싼다 (하나뿐이어도 목록으로 다루게)
}
function Set-PNSoundDevice([string]$Id) { [PlayN.Snd]::SetDefault($Id) }
