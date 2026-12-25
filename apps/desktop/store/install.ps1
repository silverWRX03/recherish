# Signs the package with a seal made for this one run, and installs it as the Store would. Only on GitHub's
# machine, which is thrown away afterwards: on a PC somebody uses, the seal would have to be trusted.
param([Parameter(Mandatory)][string]$Package)
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'only on a machine that is thrown away afterwards' }

$whose = (Get-Content "$PSScriptRoot/identity.json" -Raw | ConvertFrom-Json)
$seal = New-SelfSignedCertificate -Type Custom -Subject $whose.publisher -KeyUsage DigitalSignature `
  -FriendlyName 'Recherish test' -CertStoreLocation 'Cert:\CurrentUser\My' `
  -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$file = Join-Path $env:RUNNER_TEMP 'seal.cer'
Export-Certificate -Cert $seal -FilePath $file | Out-Null
Import-Certificate -FilePath $file -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null

$signtool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe' |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
& $signtool.FullName sign /fd SHA256 /sha1 $seal.Thumbprint $Package
if ($LASTEXITCODE) { throw 'the package could not be signed' }

Add-AppxPackage -Path $Package
$there = Get-AppxPackage -Name $whose.name
if (-not $there) { throw 'it is not installed' }
$there | Format-List Name, PackageFullName, InstallLocation, SignatureKind, Status | Out-Host

$alias = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\recherish.exe'
Get-Item -LiteralPath $alias | Format-List FullName, Attributes, Target | Out-Host
"RECHERISH_EXE=$alias" >> $env:GITHUB_ENV
"RECHERISH_FOLDER=$($there.InstallLocation)" >> $env:GITHUB_ENV
