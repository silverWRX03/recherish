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
`$own = [Environment]
`$env:USERPROFILE = `$own::GetFolderPath('UserProfile')
`$env:USERNAME = '$name'
`$env:HOMEPATH = `$env:USERPROFILE.Substring(2)
`$env:APPDATA = `$own::GetFolderPath('ApplicationData')
`$env:LOCALAPPDATA = `$own::GetFolderPath('LocalApplicationData')
`$env:TEMP = `$env:TMP = Join-Path `$env:LOCALAPPDATA 'Temp'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location '$here'
& { whoami; whoami /groups | Select-String 'S-1-5-32-54'; `$env:USERPROFILE
  node node_modules/@playwright/test/cli.js test -c playwright.pcs.config.ts $Tests } *> 'C:\Users\Public\said.txt'
exit `$LASTEXITCODE
"@
$code = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($do))
$who = [pscredential]::new("$env:COMPUTERNAME\$name", $word)
$it = Start-Process pwsh -Credential $who -LoadUserProfile -WindowStyle Hidden -WorkingDirectory C:\Users\Public -PassThru `
  -ArgumentList '-NoProfile', '-EncodedCommand', $code
$null = $it.Handle
$it.WaitForExit()
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Get-Content C:\Users\Public\said.txt -Encoding utf8
if ($it.ExitCode) { throw "it ended with $($it.ExitCode)" }
