$ErrorActionPreference = 'Continue'
Get-ChildItem two-versions -Recurse | Format-Table FullName, Length
$whose = Get-Content "$PSScriptRoot/../store/identity.json" -Raw | ConvertFrom-Json
$seal = New-SelfSignedCertificate -Type Custom -Subject $whose.publisher -KeyUsage DigitalSignature -FriendlyName 'test' -CertStoreLocation 'Cert:\CurrentUser\My' -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$file = Join-Path $env:RUNNER_TEMP 'seal.cer'
Export-Certificate -Cert $seal -FilePath $file | Out-Null
Import-Certificate -FilePath $file -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
$signtool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe' | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
$old, $new = 'older', 'newer' | ForEach-Object { (Get-Item "two-versions/$_/package.msix").FullName }
& $signtool.FullName sign /fd SHA256 /sha1 $seal.Thumbprint $old $new

'--- another person'
$name = "Zo$([char]0xEB) $([char]0x141)ukasz $([char]0x674E)"
$word = ConvertTo-SecureString "Aa1!$([guid]::NewGuid())" -AsPlainText -Force
New-LocalUser -Name $name -Password $word -PasswordNeverExpires | Out-Null
Add-LocalGroupMember -SID S-1-5-32-545 -Member $name
$who = [pscredential]::new("$env:COMPUTERNAME\$name", $word)
Copy-Item $old C:\Users\Public\package.msix
function As-Them([string]$say) {
  $out = 'C:\Users\Public\they.txt'
  $code = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes("& { $say } *> '$out'"))
  $p = Start-Process powershell -Credential $who -LoadUserProfile -WindowStyle Hidden -WorkingDirectory C:\Users\Public -ArgumentList '-NoProfile', '-EncodedCommand', $code -PassThru
  if (-not $p.WaitForExit(120000)) { 'it goes on after 2 minutes' }
  Get-Content $out
}
As-Them "Add-AppxPackage C:\Users\Public\package.msix; Get-AppxPackage $($whose.name) | Format-List PackageFullName, InstallLocation, Status; Get-Item -LiteralPath `$env:LOCALAPPDATA\Microsoft\WindowsApps\recherish.exe | Format-List FullName"
reg add HKLM\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments /v recherish.exe /t REG_SZ /d --remote-debugging-port=9333 /f
As-Them "& `$env:LOCALAPPDATA\Microsoft\WindowsApps\recherish.exe; Start-Sleep 15; Get-Process recherish | Format-Table Id, SessionId, MainWindowTitle, Path"
Get-Process recherish -IncludeUserName | Format-Table Id, UserName, MainWindowTitle, Path
curl.exe -s http://127.0.0.1:9333/json/version
curl.exe -s http://127.0.0.1:9333/json/list
Get-Process recherish | Stop-Process -Force
Get-WinEvent -LogName Microsoft-Windows-AppXDeploymentServer/Operational -MaxEvents 15 | Format-List TimeCreated, Id, Message

'--- newer over older, open'
Add-AppxPackage $old
Start-Process "$env:LOCALAPPDATA\Microsoft\WindowsApps\recherish.exe"
Start-Sleep 15
Get-Process recherish | Format-Table Id, MainWindowTitle, Path
'- as it is'
Add-AppxPackage $new
Get-AppxPackage $whose.name | Format-List PackageFullName
Get-Process recherish | Format-Table Id
'- later'
Add-AppxPackage $new -DeferRegistrationWhenPackagesAreInUse
Get-AppxPackage $whose.name | Format-List PackageFullName
Get-Process recherish | Format-Table Id
Get-Process recherish | Stop-Process -Force
Start-Sleep 10
Get-AppxPackage $whose.name | Format-List PackageFullName
Start-Process "$env:LOCALAPPDATA\Microsoft\WindowsApps\recherish.exe"
Start-Sleep 10
Get-AppxPackage $whose.name | Format-List PackageFullName
Get-Process recherish | Format-Table Id, MainWindowTitle, Path
exit 0
