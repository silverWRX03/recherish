# Goes through the setup file's pages as a person does: reads each, and presses the button that goes on. On the page that
# says an older version is there, it leaves the choice that stands ready, or takes the other. Writes down what each page
# says, with a picture. Only on GitHub's machine.
param([Parameter(Mandatory)][string]$Setup, [ValidateSet('ready', 'other')][string]$Choice, [Parameter(Mandatory)][string]$Pictures)
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'only on a machine that is thrown away afterwards' }
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class Pages
{
    delegate bool Each(IntPtr window, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr of, Each each, IntPtr more);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint of);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder into, int most);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr window, uint what, IntPtr how, StringBuilder into, uint wait, uint ms, out IntPtr answer);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr window, uint what, IntPtr how, IntPtr more, uint wait, uint ms, out IntPtr answer);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint what, IntPtr how, IntPtr more);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int what);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr window);
    [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr window, int item);

    static string Kind(IntPtr window) { var s = new StringBuilder(64); GetClassName(window, s, 64); return s.ToString(); }
    /** What it says, but for the sign that marks a letter for the keyboard. While it waits for another program it says nothing. */
    public static string Words(IntPtr window)
    {
        IntPtr answer; var s = new StringBuilder(2048);
        SendMessageTimeout(window, 0x0D, (IntPtr)2048, s, 2, 1000, out answer);
        return s.ToString().Replace("&", "").Trim();
    }

    /** The pages in sight that belong to one of these programs. */
    public static List<IntPtr> Of(uint[] programs)
    {
        var all = new List<IntPtr>();
        EnumWindows((window, more) =>
        {
            uint of; GetWindowThreadProcessId(window, out of);
            if (Array.IndexOf(programs, of) >= 0 && IsWindowVisible(window) && Kind(window) == "#32770") all.Add(window);
            return true;
        }, IntPtr.Zero);
        return all;
    }
    public static List<IntPtr> In(IntPtr page)
    {
        var all = new List<IntPtr>();
        EnumChildWindows(page, (window, more) => { if (IsWindowVisible(window)) all.Add(window); return true; }, IntPtr.Zero);
        return all;
    }
    /** What kind of button: 2 and 3 can be ticked, 4 and 9 are one of several. */
    public static int Button(IntPtr window) { return Kind(window) == "Button" ? GetWindowLong(window, -16) & 0xF : -1; }
    public static bool Ticked(IntPtr window)
    {
        IntPtr answer;
        return SendMessageTimeout(window, 0xF0, IntPtr.Zero, IntPtr.Zero, 2, 1000, out answer) != IntPtr.Zero && answer == (IntPtr)1;
    }
    public static void Press(IntPtr window) { PostMessage(window, 0xF5, IntPtr.Zero, IntPtr.Zero); }
    /** The page is told that its first button was pressed. The button itself doesn't take a press while another window is in front. */
    public static void GoOn(IntPtr page) { PostMessage(page, 0x111, (IntPtr)1, GetDlgItem(page, 1)); }
}
'@
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
New-Item $Pictures -ItemType Directory -Force | Out-Null
function Save-Screen([string]$As) {
  $whole = [Windows.Forms.SystemInformation]::VirtualScreen
  $all = [Drawing.Bitmap]::new($whole.Width, $whole.Height)
  [Drawing.Graphics]::FromImage($all).CopyFromScreen(0, 0, 0, 0, $all.Size)
  $all.Save((Join-Path $Pictures "$As.png"))
}

$it = Start-Process $Setup -PassThru
$until = (Get-Date).AddMinutes(5)
$pressed = ''
$n = 0
while (-not $it.HasExited) {
  if ((Get-Date) -gt $until) {
    Save-Screen 'it hangs'
    Get-Process setup, uninstall, Un_A, Un, recherish -ErrorAction Ignore | Format-Table Id, Name, MainWindowTitle, Responding | Out-Host
    Stop-Process $it -Force
    throw 'it is still there after five minutes'
  }
  Start-Sleep -Milliseconds 500
  # The one that takes the older version off is a program of its own.
  $theirs = @(Get-Process -Id $it.Id -ErrorAction Ignore) + @(Get-Process uninstall, Un_A, Un -ErrorAction Ignore)
  foreach ($page in [Pages]::Of([uint32[]]@($theirs.Id))) {
    $on = [Pages]::GetDlgItem($page, 1)
    if ($on -eq [IntPtr]::Zero -or -not [Pages]::IsWindowVisible($on) -or -not [Pages]::IsWindowEnabled($on)) { continue }
    $parts = [Pages]::In($page)
    $says = "$page " + (($parts | ForEach-Object { [Pages]::Words($_) } | Where-Object { $_ }) -join ' | ')
    if ($says -eq $pressed) { continue }
    $pressed = $says

    $choices = @($parts | Where-Object { [Pages]::Button($_) -in 4, 9 })
    if ($choices.Count -eq 2 -and $Choice -eq 'other') { [Pages]::Press($choices[1]); Start-Sleep -Milliseconds 500 }
    # The test opens the app itself.
    $parts | Where-Object { [Pages]::Button($_) -in 2, 3 -and [Pages]::Words($_) -like 'Run *' -and [Pages]::Ticked($_) } |
      ForEach-Object { [Pages]::Press($_); Start-Sleep -Milliseconds 300 }
    $n++
    $marks = $parts | Where-Object { [Pages]::Button($_) -in 2, 3, 4, 9 } |
      ForEach-Object { "$(if ([Pages]::Ticked($_)) { '(x)' } else { '( )' }) $([Pages]::Words($_))" }
    "$n. $($says -replace '^\d+ ', '')"
    if ($marks) { "      $($marks -join '   ')" }
    Save-Screen $n
    [Pages]::GoOn($page)
  }
}
"it ended with $($it.ExitCode)"
