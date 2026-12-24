# Presses the X of the window people see, wherever it is. While a video is being made there is another one, which
# nobody sees and no list shows, and `taskkill` would ask only one of the two to close.
#
# Or says to that one window what Windows says to all of them before it shuts down. Nothing shuts down by it: it is
# only a message to the app that is tested. "may" and "critical" ask, and write down its answer and its reason;
# "ends" says that it is so, to every window of that app.
param([int]$Of, [ValidateSet('x', 'may', 'critical', 'ends')][string]$Says = 'x')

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

    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr window, uint what, IntPtr w, IntPtr l, uint how, uint ms, out IntPtr answer);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool ShutdownBlockReasonQuery(IntPtr window, StringBuilder into, ref uint most);

    static void Say(IntPtr window, string says)
    {
        IntPtr answer;
        // WM_ENDSESSION. The app ends while it is told.
        if (says == "ends") { SendMessageTimeout(window, 0x16, (IntPtr)1, IntPtr.Zero, 2, 5000, out answer); return; }
        // WM_QUERYENDSESSION, ENDSESSION_CRITICAL
        var how = (IntPtr)(says == "critical" ? 0x40000000 : 0);
        if (SendMessageTimeout(window, 0x11, IntPtr.Zero, how, 2, 5000, out answer) == IntPtr.Zero) throw new Exception("no answer");
        var reason = new StringBuilder(256);
        var most = (uint)reason.Capacity;
        if (!ShutdownBlockReasonQuery(window, reason, ref most)) reason.Clear();
        Console.OutputEncoding = Encoding.UTF8;
        Console.WriteLine((answer == IntPtr.Zero ? "no" : "yes") + "|" + reason);
    }

    public static int Do(uint app, string says)
    {
        var done = 0;
        EnumWindows((window, more) =>
        {
            uint of;
            GetWindowThreadProcessId(window, out of);
            if (of != app) return true;
            // Like Windows, to every window of the app: it is one that nobody sees that ends it.
            if (says == "ends") { Say(window, says); done = 1; return true; }
            var title = new StringBuilder(64);
            GetWindowText(window, title, title.Capacity);
            // GWL_EXSTYLE, WS_EX_TOOLWINDOW
            var listed = (GetWindowLong(window, -20) & 0x80) == 0;
            if (title.ToString() != "Recherish" || !listed) return true;
            // WM_SYSCOMMAND, SC_CLOSE: what the X says.
            if (says != "x") { Say(window, says); done++; }
            else if (PostMessage(window, 0x0112, (IntPtr)0xF060, IntPtr.Zero)) done++;
            return true;
        }, IntPtr.Zero);
        return done;
    }
}
'@
$done = [Hand]::Do($Of, $Says)
if ($done -ne 1) { Write-Error "there were $done windows"; exit 1 }
