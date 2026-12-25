# Sets the size of the screen and how much larger Windows shows everything on it, as its own settings do. Windows says
# itself how much it offers for a size. Only on GitHub's machine. With -Picture it takes one of the whole screen instead.
param([int]$Width, [int]$Height, [int]$Percent = 100, [string]$Picture)
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'only on a machine that is thrown away afterwards' }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class Screen
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct Mode
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name;
        public short spec, driver, size, extra; public int fields, x, y, turned, fixedOut;
        public short color, duplex, yres, tt, collate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form;
        public short pixels; public int bits, width, height, flags, hertz, a, b, c, d, e, f, g, h;
    }
    [StructLayout(LayoutKind.Sequential)] struct Card { public uint low; public int high; }
    [StructLayout(LayoutKind.Sequential)] struct Path { public Card card; public uint source; [MarshalAs(UnmanagedType.ByValArray, SizeConst = 15)] public uint[] rest; }
    [StructLayout(LayoutKind.Sequential, Size = 64)] struct Any { public uint kind; }
    [StructLayout(LayoutKind.Sequential)] struct Offer { public int kind; public uint size; public Card card; public uint source; public int least, now, most; }
    [StructLayout(LayoutKind.Sequential)] struct Wish { public int kind; public uint size; public Card card; public uint source; public int steps; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string of, int which, ref Mode mode);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettings(ref Mode mode, int how);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr how);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int what);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(long at, int how);
    [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr of, int what, out uint x, out uint y);
    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint which, out uint paths, out uint modes);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint which, ref uint paths, [Out] Path[] path, ref uint modes, [Out] Any[] mode, IntPtr none);
    [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(ref Offer offer);
    [DllImport("user32.dll")] static extern int DisplayConfigSetDeviceInfo(ref Wish wish);

    static readonly int[] All = { 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500 };

    public static void Aware() { SetProcessDpiAwarenessContext((IntPtr)(-4)); }

    public static int[] Now()
    {
        uint x, y;
        GetDpiForMonitor(MonitorFromPoint(0, 1), 0, out x, out y);
        return new[] { GetSystemMetrics(0), GetSystemMetrics(1), (int)x * 100 / 96 };
    }

    public static int Size(int width, int height)
    {
        var mode = new Mode(); mode.size = (short)Marshal.SizeOf(typeof(Mode));
        EnumDisplaySettings(null, -1, ref mode);
        mode.width = width; mode.height = height; mode.fields = 0x80000 | 0x100000;
        return ChangeDisplaySettings(ref mode, 0);
    }

    static Offer Offered()
    {
        uint paths, modes;
        GetDisplayConfigBufferSizes(2, out paths, out modes);
        var path = new Path[paths]; var mode = new Any[modes];
        var no = QueryDisplayConfig(2, ref paths, path, ref modes, mode, IntPtr.Zero);
        if (no != 0 || paths == 0) throw new Exception("no screen: " + no);
        var offer = new Offer { kind = -3, size = 32, card = path[0].card, source = path[0].source };
        no = DisplayConfigGetDeviceInfo(ref offer);
        if (no != 0) throw new Exception("Windows doesn't say what it offers: " + no);
        return offer;
    }

    public static int Most() { var offer = Offered(); return All[offer.most - offer.least]; }

    public static void Larger(int percent)
    {
        var offer = Offered();
        var wish = new Wish { kind = -4, size = 24, card = offer.card, source = offer.source, steps = Array.IndexOf(All, percent) + offer.least };
        var no = DisplayConfigSetDeviceInfo(ref wish);
        if (no != 0) throw new Exception("Windows doesn't show it so: " + no);
    }
}
'@
[Screen]::Aware()
if ($Picture) {
  Add-Type -AssemblyName System.Drawing
  $now = [Screen]::Now()
  $all = [Drawing.Bitmap]::new($now[0], $now[1])
  [Drawing.Graphics]::FromImage($all).CopyFromScreen(0, 0, 0, 0, $all.Size)
  $all.Save($Picture)
  exit
}
[Screen]::Larger(100)
$no = [Screen]::Size($Width, $Height)
if ($no) { throw "no screen of $Width by ${Height}: $no" }
Start-Sleep 1
$most = [Screen]::Most()
[Screen]::Larger($Percent)
Start-Sleep 2
$now = [Screen]::Now() -join ' '
"$now, and Windows offers up to $most"
if ($now -ne "$Width $Height $Percent") { throw 'that is not what was asked for' }
