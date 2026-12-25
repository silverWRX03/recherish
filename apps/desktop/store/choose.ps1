# Answers Windows' own window for choosing a folder, as a person would: writes the folder in, and presses its button.
param([Parameter(Mandatory)][int]$App, [Parameter(Mandatory)][string]$Folder)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace Ours -Name Win -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)]
public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string kind, string title);
[DllImport("user32.dll")]
public static extern uint GetWindowThreadProcessId(IntPtr window, out uint program);
[DllImport("user32.dll")]
public static extern bool IsWindowVisible(IntPtr window);
[DllImport("user32.dll")]
public static extern bool IsWindow(IntPtr window);
[DllImport("user32.dll")]
public static extern IntPtr GetDlgItem(IntPtr window, int item);
[DllImport("user32.dll", CharSet = CharSet.Unicode)]
public static extern IntPtr SendMessage(IntPtr window, uint what, IntPtr how, string text);
[DllImport("user32.dll")]
public static extern bool PostMessage(IntPtr window, uint what, IntPtr how, IntPtr more);
'@
$none = [IntPtr]::Zero
function Wait-Until([scriptblock]$Ready, [string]$Otherwise) {
  $until = (Get-Date).AddSeconds(40)
  while (-not (& $Ready)) {
    if ((Get-Date) -gt $until) { throw $Otherwise }
    Start-Sleep -Milliseconds 250
  }
}

$script:dialog = $none
Wait-Until {
  $window = $none
  while (($window = [Ours.Win]::FindWindowEx($none, $window, '#32770', [NullString]::Value)) -ne $none) {
    $program = [uint32]0
    [void][Ours.Win]::GetWindowThreadProcessId($window, [ref]$program)
    if ($program -eq $App -and [Ours.Win]::IsWindowVisible($window)) { $script:dialog = $window; return $true }
  }
  $false
} 'no window for choosing a folder came'

# The line "Folder:" and the button "Select Folder" have had these numbers since Windows Vista.
$edit = [Ours.Win]::GetDlgItem($dialog, 1152)
$press = [Ours.Win]::GetDlgItem($dialog, 1)
if ($edit -eq $none -or $press -eq $none) { throw 'it looks different from what was expected' }
Start-Sleep -Milliseconds 500
[void][Ours.Win]::SendMessage($edit, 0x000C, $none, $Folder) # WM_SETTEXT
[void][Ours.Win]::PostMessage($press, 0x00F5, $none, $none) # BM_CLICK
Wait-Until { -not [Ours.Win]::IsWindow($dialog) } 'the window for choosing a folder stayed open'
