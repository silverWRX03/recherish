$ErrorActionPreference = 'Continue'
Get-CimInstance Win32_OperatingSystem | Format-List Caption, Version, BuildNumber
query session
Get-Process explorer, dwm -ErrorAction SilentlyContinue | Format-Table Name, Id, SessionId
"my session: $((Get-Process -Id $PID).SessionId)"
whoami
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Scr {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name;
    public short spec, driver, size, extra; public int fields; public int x, y, orient, fixedOut;
    public short color, duplex, yres, tt, collate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form;
    public short logpix; public int bpp, w, h, flags, hz, icm, icmi, media, dither, r1, r2, pw, ph; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dev, int n, ref DEVMODE m);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettings(ref DEVMODE m, int flags);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int n);
  [DllImport("user32.dll")] static extern uint GetDpiForSystem();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(long p, int f);
  [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int t, out uint x, out uint y);
  static DEVMODE New() { var m = new DEVMODE(); m.size = (short)Marshal.SizeOf(typeof(DEVMODE)); return m; }
  public static void Aware() { Console.WriteLine("aware " + SetProcessDpiAwarenessContext((IntPtr)(-4))); }
  public static string Modes() { var all = new SortedSet<string>(); var m = New(); for (int i = 0; EnumDisplaySettings(null, i, ref m); i++) all.Add(m.w.ToString("0000") + "x" + m.h.ToString("0000")); return string.Join(" ", all); }
  public static string Now() { uint x, y; GetDpiForMonitor(MonitorFromPoint(0, 1), 0, out x, out y); return GetSystemMetrics(0) + "x" + GetSystemMetrics(1) + " system dpi " + GetDpiForSystem() + " monitor dpi " + x; }
  public static int Set(int w, int h) { var m = New(); EnumDisplaySettings(null, -1, ref m); m.w = w; m.h = h; m.fields = 0x80000 | 0x100000; return ChangeDisplaySettings(ref m, 0); }

  [StructLayout(LayoutKind.Sequential)] struct LUID { public uint lo; public int hi; }
  [StructLayout(LayoutKind.Sequential)] struct PATH { public LUID sa; public uint sid, smode, sflags; public LUID ta; public uint tid, tmode, tech, rot, scal, num, den, scan; public int avail; public uint tflags, flags; }
  [StructLayout(LayoutKind.Sequential, Size = 64)] struct MODE { public uint type, id; public LUID a; }
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint f, out uint p, out uint m);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint f, ref uint np, [Out] PATH[] p, ref uint nm, [Out] MODE[] m, IntPtr t);
  [StructLayout(LayoutKind.Sequential)] struct GETS { public int type; public uint size; public LUID a; public uint id; public int min, cur, max; }
  [StructLayout(LayoutKind.Sequential)] struct SETS { public int type; public uint size; public LUID a; public uint id; public int rel; }
  [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(ref GETS g);
  [DllImport("user32.dll")] static extern int DisplayConfigSetDeviceInfo(ref SETS g);
  static PATH First() { uint np, nm; GetDisplayConfigBufferSizes(2, out np, out nm); var p = new PATH[np]; var m = new MODE[nm]; int r = QueryDisplayConfig(2, ref np, p, ref nm, m, IntPtr.Zero); if (r != 0 || np == 0) throw new Exception("QueryDisplayConfig " + r + " paths " + np); return p[0]; }
  static int[] All = { 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500 };
  public static string Scales() { var p = First(); var g = new GETS { type = -3, size = 32, a = p.sa, id = p.sid }; int r = DisplayConfigGetDeviceInfo(ref g); if (r != 0) return "error " + r; int rec = -g.min; return "now " + All[rec + g.cur] + " recommended " + All[rec] + " most " + All[rec + g.max]; }
  public static int Scale(int percent) { var p = First(); var g = new GETS { type = -3, size = 32, a = p.sa, id = p.sid }; DisplayConfigGetDeviceInfo(ref g); var s = new SETS { type = -4, size = 24, a = p.sa, id = p.sid, rel = Array.IndexOf(All, percent) + g.min }; return DisplayConfigSetDeviceInfo(ref s); }
}
'@
[Scr]::Aware()
[Scr]::Modes()
[Scr]::Now()
foreach ($size in @(1366,768), @(1920,1080), @(2560,1440), @(3840,2160)) {
  "--- $($size -join 'x'): $([Scr]::Set($size[0], $size[1]))"
  Start-Sleep 1
  [Scr]::Now()
  try { [Scr]::Scales() } catch { "$_" }
  foreach ($p in 125, 150, 175, 200) {
    try { "  $p : $([Scr]::Scale($p))  $([Scr]::Now())" } catch { "$_" }
    Start-Sleep 1
    "     $([Scr]::Now())"
  }
  try { "  back $([Scr]::Scale(100))" } catch { "$_" }
}
Get-VideoController 2>$null; Get-CimInstance Win32_VideoController | Format-List Name, CurrentHorizontalResolution, DriverVersion

'--- firewall'
Get-NetFirewallProfile | Format-Table Name, Enabled, DefaultInboundAction, DefaultOutboundAction
Get-Service mpssvc, BFE | Format-Table Name, Status
Copy-Item (Get-Command curl.exe).Source "$env:RUNNER_TEMP\try.exe"
& "$env:RUNNER_TEMP\try.exe" -sS -m 10 -o NUL -w '%{http_code}' https://example.com
Set-NetFirewallProfile -All -Enabled True -DefaultOutboundAction Allow
New-NetFirewallRule -DisplayName 'try' -Direction Outbound -Program "$env:RUNNER_TEMP\try.exe" -Action Block | Out-Null
"blocked:"
& "$env:RUNNER_TEMP\try.exe" -sS -m 10 -o NUL -w '%{http_code}' https://example.com
"others:"
& curl.exe -sS -m 10 -o NUL -w '%{http_code}' https://example.com

'--- another person'
$name = "Zo$([char]0xEB) $([char]0x141)ukasz $([char]0x674E)"
$word = ConvertTo-SecureString "Aa1!$([guid]::NewGuid())" -AsPlainText -Force
New-LocalUser -Name $name -Password $word -PasswordNeverExpires | Format-List Name, SID
Add-LocalGroupMember -SID S-1-5-32-545 -Member $name
$who = [pscredential]::new("$env:COMPUTERNAME\$name", $word)
$out = "C:\Users\Public\they.txt"
$say = "whoami; whoami /groups | Select-String S-1-5-32, S-1-16; `$env:USERPROFILE; `$env:LOCALAPPDATA; `$env:TEMP; (Get-Process -Id `$PID).SessionId; Test-Path '$PWD\package.json'; (Get-AppxPackage | Measure-Object).Count"
$code = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes("& { $say } *> '$out'"))
$p = Start-Process powershell -Credential $who -LoadUserProfile -WindowStyle Hidden -WorkingDirectory C:\Users\Public -ArgumentList '-NoProfile', '-EncodedCommand', $code -PassThru -Wait
"ended $($p.ExitCode)"
Get-Content $out
Get-ChildItem C:\Users | Select-Object Name
Get-AppxPackage Microsoft.WindowsStore | Format-List PackageFullName
Get-ChildItem 'C:\Program Files (x86)\Microsoft\EdgeWebView\Application' | Select-Object Name
exit 0
