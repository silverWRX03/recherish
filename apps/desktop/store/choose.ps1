# Answers Windows' own window for choosing a folder, as a person would: writes the folder in, and presses its button.
param([Parameter(Mandatory)][int]$App, [Parameter(Mandatory)][string]$Folder)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$ui = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]
function Both($a, $b) { New-Object System.Windows.Automation.AndCondition($a, $b) }
function Is($what, $value) { New-Object System.Windows.Automation.PropertyCondition($what, $value) }

$ours = Is $ui::ProcessIdProperty $App
$dialog = Both $ours (Is $ui::ClassNameProperty '#32770')
$until = (Get-Date).AddSeconds(40)
do {
  if ((Get-Date) -gt $until) { throw 'no window for choosing a folder came' }
  Start-Sleep -Milliseconds 300
  $there = $null
  foreach ($window in $ui::RootElement.FindAll($scope::Children, $ours)) {
    $there = if ($window.Current.ClassName -eq '#32770') { $window } else { $window.FindFirst($scope::Children, $dialog) }
    if ($there) { break }
  }
} until ($there)

$edit = $there.FindFirst($scope::Descendants, (Both (Is $ui::AutomationIdProperty '1152') (Is $ui::ClassNameProperty 'Edit')))
$press = $there.FindFirst($scope::Children, (Is $ui::AutomationIdProperty '1'))
if (-not $edit -or -not $press) { throw 'it looks different from what was expected' }
$edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($Folder)
$press.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
