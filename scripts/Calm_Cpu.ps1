# V5.2.1 - NEW. Keeps a slow PC responsive: the helper services (Games, Language, Coastal, the Camel JSON services) run at BELOW-NORMAL priority,
# so Microsoft Edge and the main application (8089) always get the CPU first. Nothing is stopped or changed in them. Runs quietly for about 4 minutes
# (services start one after another), never shows an error, and does nothing when it is not allowed to.
param([int]$Minutes = 4)
$ErrorActionPreference = 'SilentlyContinue'
$helpers = 'games-service','coastal-language-service','language-service','camel-json-'
$end = (Get-Date).AddMinutes($Minutes)
while ((Get-Date) -lt $end) {
  Get-CimInstance Win32_Process -Filter "Name='java.exe'" | ForEach-Object {
    $cl = [string]$_.CommandLine
    if (-not $cl) { return }
    foreach ($h in $helpers) {
      if ($cl.Contains($h)) { $p = Get-Process -Id $_.ProcessId; if ($p -and $p.PriorityClass -ne 'BelowNormal') { $p.PriorityClass = 'BelowNormal' }; break }
    }
  }
  Start-Sleep -Seconds 8
}
