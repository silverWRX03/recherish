# Runs tests as another person on this PC, whose name has a space, accents and a letter of another writing, and who isn't an
# administrator. Only on GitHub's machine, where that person is made for it.
param([Parameter(Mandatory)][string]$Tests)
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'only on a machine that is thrown away afterwards' }

$name = "Zo$([char]0xEB) $([char]0x141)ukasz $([char]0x674E)"
$word = ConvertTo-SecureString "Aa1!$([guid]::NewGuid())" -AsPlainText -Force
New-LocalUser -Name $name -Password $word -PasswordNeverExpires | Out-Null
Add-LocalGroupMember -SID S-1-5-32-545 -Member $name
$here = (Get-Location).Path
icacls $here /grant "${name}:(OI)(CI)M" /Q | Select-Object -Last 1

# Started from here it gets the places of whoever starts it. After signing in they would be its own.
$do = @"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
& {
  whoami
  whoami /groups | Select-String 'S-1-5-32-54'
  foreach (`$it in 'UserProfile', 'ApplicationData', 'LocalApplicationData') {
    "`$it is '`$([Environment]::GetFolderPath(`$it))', or should be '`$([Environment]::GetFolderPath(`$it, 'DoNotVerify'))'"
  }
  `$env:USERPROFILE = [Environment]::GetFolderPath('UserProfile')
  `$env:USERNAME = '$name'
  `$env:HOMEPATH = `$env:USERPROFILE.Substring(2)
  `$env:APPDATA = "`$env:USERPROFILE\AppData\Roaming"
  `$env:LOCALAPPDATA = "`$env:USERPROFILE\AppData\Local"
  `$env:TEMP = `$env:TMP = "`$env:LOCALAPPDATA\Temp"
  New-Item `$env:TEMP -ItemType Directory -Force | Out-Null
  Set-Location '$here'
  node node_modules/@playwright/test/cli.js test -c playwright.pcs.config.ts $Tests
} *> 'C:\Users\Public\said.txt'
exit `$LASTEXITCODE
"@
Set-Content C:\Users\Public\do.ps1 $do -Encoding utf8BOM
$who = [pscredential]::new("$env:COMPUTERNAME\$name", $word)
$it = Start-Process pwsh -Credential $who -LoadUserProfile -WindowStyle Hidden -WorkingDirectory C:\Users\Public -PassThru `
  -ArgumentList '-NoProfile', '-File', 'C:\Users\Public\do.ps1'
$null = $it.Handle
$it.WaitForExit()
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Get-Content C:\Users\Public\said.txt -Encoding utf8
if ($it.ExitCode) { throw "it ended with $($it.ExitCode)" }
