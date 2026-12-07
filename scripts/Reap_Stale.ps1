# Stops stale Java/Maven processes of THIS folder (left by closed consoles / crashed runs). Safe: only touches processes whose command line contains this folder or our service jars.
param([string]$Root = (Get-Location).Path)
$Root = $Root.TrimEnd('\')
$me = $PID
$n = 0
Get-CimInstance Win32_Process | Where-Object {
    $_.ProcessId -ne $me -and ($_.Name -ieq 'java.exe' -or $_.Name -ieq 'javaw.exe') -and $_.CommandLine -and
    $_.CommandLine.IndexOf($Root, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
    ($_.CommandLine -match 'spring-boot|classworlds|games-service|coastal-language-service|language-service|pdf-voice|PdfPlatformApplication')
} | ForEach-Object { & taskkill /F /T /PID $_.ProcessId 2>&1 | Out-Null; $n++ }
if ($n -gt 0) { Write-Host "Stopped $n stale process(es) from an earlier run."; Start-Sleep -Milliseconds 800 }
