# Gets GitHub's machine ready for the tests here: seals the packages, and has Windows let the tests into the app's window.
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'only on a machine that is thrown away afterwards' }
& "$PSScriptRoot/../store/seal.ps1" (Get-ChildItem two-versions -Recurse -Filter *.msix).FullName
$policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
New-Item $policy -Force | Out-Null
Set-ItemProperty $policy 'recherish.exe' '--remote-debugging-port=9333'
