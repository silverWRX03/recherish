# Presses the X of the window people see, wherever it is. While a video is being made there is another one, which
# nobody sees and no list shows, and `taskkill` would ask only one of the two to close.
param([int]$Of)

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class Hand
{
    delegate bool Each(IntPtr window, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr more);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint of);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int what);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder into, int most);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint what, IntPtr w, IntPtr l);

    public static int PressX(uint app)
    {
        var pressed = 0;
        EnumWindows((window, more) =>
        {
            uint of;
            GetWindowThreadProcessId(window, out of);
            if (of != app) return true;
            var title = new StringBuilder(64);
            GetWindowText(window, title, title.Capacity);
            // GWL_EXSTYLE, WS_EX_TOOLWINDOW
            var listed = (GetWindowLong(window, -20) & 0x80) == 0;
            if (title.ToString() != "Recherish" || !listed) return true;
            // WM_SYSCOMMAND, SC_CLOSE: what the X says.
            if (PostMessage(window, 0x0112, (IntPtr)0xF060, IntPtr.Zero)) pressed++;
            return true;
        }, IntPtr.Zero);
        return pressed;
    }
}
'@
$pressed = [Hand]::PressX($Of)
if ($pressed -ne 1) { Write-Error "there were $pressed windows"; exit 1 }
