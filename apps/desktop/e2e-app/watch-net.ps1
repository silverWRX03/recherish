# What Windows itself sees of the internet, program by program: every name looked up, every connection begun and
# everything sent without one. The other way round is what Edge says of itself (net-notes.ts): this one also sees what
# Edge doesn't write down. It needs an administrator, so it only runs on GitHub's machine.
#   begin   before the app is started
#   end     afterwards: writes what was seen to <Folder>/seen.json
param(
  [Parameter(Mandatory)][ValidateSet('begin', 'end')][string]$What,
  [Parameter(Mandatory)][string]$Folder
)
$ErrorActionPreference = 'Stop'
if (-not $env:CI) { throw 'only on a machine that is thrown away afterwards' }
$name = 'recherish-net'
$trace = Join-Path $Folder 'seen.etl'

if ($What -eq 'begin') {
  $from = Join-Path $Folder 'from.txt'
  @(
    '"Microsoft-Windows-DNS-Client" 0xffffffffffffffff 5'
    '"Microsoft-Windows-Kernel-Network" 0xffffffffffffffff 5'
    # Which program has started which.
    '"Microsoft-Windows-Kernel-Process" 0x10 5'
  ) | Set-Content $from -Encoding ascii
  logman stop $name -ets 2>$null | Out-Null
  logman start $name -pf $from -o $trace -bs 512 -nb 64 256 -ets | Out-Host
  if ($LASTEXITCODE) { throw 'Windows could not be watched' }
  Get-Date -Format o | Set-Content (Join-Path $Folder 'began.txt')
  exit 0
}

logman stop $name -ets | Out-Host
if ($LASTEXITCODE) { throw 'Windows was not watched' }

function Read-Trace([string]$Provider, [int[]]$Ids) {
  $which = ($Ids | ForEach-Object { "EventID=$_" }) -join ' or '
  $path = "*[System[Provider[@Name='$Provider'] and ($which)]]"
  Get-WinEvent -Path $trace -Oldest -FilterXPath $path -ErrorAction SilentlyContinue | ForEach-Object {
    $all = @{}
    foreach ($d in ([xml]$_.ToXml()).Event.EventData.Data) { $all[$d.Name] = $d.'#text' }
    [pscustomobject]@{ Id = $_.Id; Time = $_.TimeCreated; By = $_.ProcessId; Data = $all }
  }
}

# Every program that was started meanwhile. Numbers are used again, so the time counts too.
$started = @{}
Read-Trace 'Microsoft-Windows-Kernel-Process' 1 | ForEach-Object {
  $id = [int]$_.Data.ProcessID
  if (-not $started[$id]) { $started[$id] = [System.Collections.Generic.List[object]]::new() }
  $exe = ($_.Data.ImageName -split '\\')[-1]
  $started[$id].Add([pscustomobject]@{ Exe = $exe; Parent = [int]$_.Data.ParentProcessID; Time = $_.Time })
}
$before = @{}
Get-Process | ForEach-Object { $before[$_.Id] = $_.ProcessName }

function Find-Program([int]$Id, [datetime]$Time) {
  if ($started[$Id]) { $started[$Id] | Where-Object { $_.Time -le $Time.AddSeconds(1) } | Select-Object -Last 1 }
}
# Ours is the app, and whatever it or one of those has started.
function Test-Ours([int]$Id, [datetime]$Time) {
  for ($n = 0; $n -lt 12; $n++) {
    $it = Find-Program $Id $Time
    if (-not $it) { return $false }
    if ($it.Exe -in 'recherish.exe', 'msedgewebview2.exe') { return $true }
    $Id = $it.Parent; $Time = $it.Time
  }
  $false
}
# Windows gives an address as a number, or for the newer kind as 32 letters, and turns a port's two bytes round.
function Format-Address([string]$Raw) {
  $bytes = if ($Raw.Length -eq 32) { [Convert]::FromHexString($Raw) } else { [BitConverter]::GetBytes([uint32]$Raw) }
  [System.Net.IPAddress]::new($bytes).ToString()
}
function Format-Port([int]$Raw) { (($Raw -band 255) -shl 8) -bor ($Raw -shr 8) }

$seen = [System.Collections.Generic.List[object]]::new()
function Add-Seen([int]$Id, [datetime]$Time, [string]$How, [string]$To) {
  $it = Find-Program $Id $Time
  $exe = if ($it) { $it.Exe } elseif ($before[$Id]) { "$($before[$Id]).exe" } else { "number $Id" }
  $at = [math]::Round(($Time - [datetime](Get-Content (Join-Path $Folder 'began.txt'))).TotalSeconds, 1)
  $seen.Add([pscustomobject]@{ at = $at; who = $exe; ours = (Test-Ours $Id $Time); how = $How; to = $To })
}
Read-Trace 'Microsoft-Windows-DNS-Client' 3006 | ForEach-Object {
  Add-Seen $_.By $_.Time 'looks up' $_.Data.QueryName
}
# 12 and 28: a connection is begun. 42 and 58: something is sent without one.
Read-Trace 'Microsoft-Windows-Kernel-Network' 12, 28, 42, 58 | ForEach-Object {
  $to = Format-Address $_.Data.daddr
  # This PC itself.
  if ($to -match '^127\.|^::1$') { return }
  $how = if ($_.Id -in 12, 28) { 'connects' } else { 'sends' }
  Add-Seen ([int]$_.Data.PID) $_.Time $how "$to port $(Format-Port $_.Data.dport)"
}
# Downloads that Windows does for a program, in a program of its own. 3: somebody asks for one. 59: it begins, and says
# from where, but not for whom.
$began = [datetime](Get-Content (Join-Path $Folder 'began.txt'))
$bits = @{ LogName = 'Microsoft-Windows-Bits-Client/Operational'; Id = 3, 59; StartTime = $began }
$asked = @{}
Get-WinEvent -FilterHashtable $bits -Oldest -ErrorAction SilentlyContinue | ForEach-Object {
  $all = @{}
  foreach ($d in ([xml]$_.ToXml()).Event.EventData.Data) { $all[$d.Name] = $d.'#text' }
  if ($_.Id -eq 3) { $asked[$all.jobId] = ($all.processPath -split '\\')[-1] }
  $by = $asked["$($all.jobId)$($all.Id)"]
  $to = if ($_.Id -eq 3) { 'something' } else { ($all.url -split '\?')[0] }
  $at = [math]::Round(($_.TimeCreated - $began).TotalSeconds, 1)
  $ours = $by -in 'recherish.exe', 'msedgewebview2.exe'
  $seen.Add([pscustomobject]@{ at = $at; who = "Windows for $by"; ours = $ours; how = 'downloads'; to = $to })
}
$programs = $started.Values | ForEach-Object { $_.Exe } | Sort-Object -Unique
ConvertTo-Json @{ seen = @($seen); programs = @($programs) } -Depth 4 | Set-Content (Join-Path $Folder 'seen.json') -Encoding utf8
Remove-Item $trace
