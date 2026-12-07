# Stops PDF Voice And Games completely. Called by Stop_Application.bat:  Stop_Application.ps1 -Root <project folder>
#
# Why a script instead of window titles: Maven and Spring Boot CHANGE the title of the console windows while they run (they showed up as
# "[games-service]" and "[pdf-voice-and-games] ..."), so "close the window called ..." never matched. And stopping the Java process by
# port only ends the Java children - the "cmd /k" window that started them stays open. So here the windows are found by what they run
# (a console running "spring-boot:run" from THIS project folder) and killed together with everything below them.
param([Parameter(Mandatory = $true)][string]$Root)
$ErrorActionPreference = 'SilentlyContinue'
$Root = $Root.TrimEnd('\')

function Has([string]$text, [string]$part) {
    return (-not [string]::IsNullOrEmpty($text)) -and ($text.IndexOf($part, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
}

# 1) the Edge window this app opened (own profile folder "PdfVoiceAndGames"); other Edge windows stay open
Write-Host 'Closing the PDF Voice And Games browser window ...'
Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { Has $_.CommandLine 'PdfVoiceAndGames' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

# 2) never kill ourselves: this script and all its parents (the window that runs Stop_Application.bat)
$keep = New-Object 'System.Collections.Generic.HashSet[int]'
$cur = $PID
while ($cur -and $keep.Add([int]$cur)) {
    $cur = (Get-CimInstance Win32_Process -Filter "ProcessId=$cur").ParentProcessId
}

# 3) the console windows (cmd /k ... mvn spring-boot:run) and the Java processes of THIS project only
Write-Host 'Closing the application and games console windows ...'
$targets = Get-CimInstance Win32_Process | Where-Object {
    (-not $keep.Contains([int]$_.ProcessId)) -and (Has $_.CommandLine $Root) -and (
        ($_.Name -ieq 'cmd.exe' -and (Has $_.CommandLine 'spring-boot:run')) -or
        (($_.Name -ieq 'java.exe' -or $_.Name -ieq 'javaw.exe') -and
            ((Has $_.CommandLine 'spring-boot:run') -or (Has $_.CommandLine 'PdfPlatformApplication') -or (Has $_.CommandLine 'GamesServiceApplication') -or (Has $_.CommandLine 'CoastalServiceApplication') -or (Has $_.CommandLine 'LanguageServiceApplication')))
    )
}
# consoles first: killing a console with /T also ends Maven and the Java application below it
$targets | Sort-Object @{ Expression = { if ($_.Name -ieq 'cmd.exe') { 0 } else { 1 } } } |
    ForEach-Object { & taskkill /F /T /PID $_.ProcessId 2>&1 | Out-Null }

# 4) safety net: whatever still listens on the two ports (for example an app started from IntelliJ)
foreach ($port in 8089, 8095, 8096, 8097) {
    Get-NetTCPConnection -LocalPort $port -State Listen | ForEach-Object { & taskkill /F /T /PID $_.OwningProcess 2>&1 | Out-Null }
}

Start-Sleep -Milliseconds 800
$left = @(Get-NetTCPConnection -LocalPort 8089, 8095, 8096, 8097 -State Listen).Count
if ($left -gt 0) { Write-Host "Warning: $left port(s) still in use - close the remaining window by hand." } else { Write-Host 'Ports 8089, 8095, 8096 and 8097 are free.' }
