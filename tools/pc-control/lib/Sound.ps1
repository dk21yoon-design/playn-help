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
  public static class Snd {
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
    public static void SetDefault(string id) { var p = (IPolicy)(new PolicyObj()); for (int role = 0; role < 3; role++) { int hr = p.SetDefaultEndpoint(id, role); if (hr != 0) Marshal.ThrowExceptionForHR(hr); } }
  }
}
'@
}

function Get-PNSoundDevices([int]$Flow = 0) {
  @([PlayN.Snd]::List($Flow) | ForEach-Object { $p = $_ -split '\|', 3; [pscustomobject]@{ id = $p[0]; name = $p[1]; current = ($p[2] -eq '1') } })
}
function Set-PNSoundDevice([string]$Id) { [PlayN.Snd]::SetDefault($Id) }
