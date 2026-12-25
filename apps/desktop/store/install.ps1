# Installs the package as the Store would, sealed for this one run. Only on GitHub's machine.
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot/seal.ps1" $Package

$whose = (Get-Content "$PSScriptRoot/identity.json" -Raw | ConvertFrom-Json)
Add-AppxPackage -Path $Package
$there = Get-AppxPackage -Name $whose.name
if (-not $there) { throw 'it is not installed' }
$there | Format-List Name, PackageFullName, InstallLocation, SignatureKind, Status | Out-Host

$alias = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\recherish.exe'
Get-Item -LiteralPath $alias | Format-List FullName, Attributes, Target | Out-Host
"RECHERISH_EXE=$alias" >> $env:GITHUB_ENV
"RECHERISH_FOLDER=$($there.InstallLocation)" >> $env:GITHUB_ENV
