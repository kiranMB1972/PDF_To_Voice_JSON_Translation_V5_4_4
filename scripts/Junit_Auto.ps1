# V5.3.3.1 - NEW. Run_All.bat starts this by itself, hidden and at LOW priority, AFTER the application is running: it runs RunAllJUNIT.bat
#   (every JUnit test of every Java part) - but only when a Java source or test file changed since the last run, so an ordinary start costs nothing.
#   The result goes to logs\junit-last.log (full output) and logs\junit-summary.txt (one line per part); the application is never stopped or slowed down:
#   the tests run with "below normal" priority and Maven compiles into each part's target folder, not into the running edition (dist\...).
param([string]$Root = (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)), [switch]$Force)
$ErrorActionPreference = 'SilentlyContinue'
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch { }
$appData = Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames'; if (-not (Test-Path $appData)) { New-Item -ItemType Directory -Force -Path $appData | Out-Null }
$stamp = Join-Path $appData 'junit-last-run.txt'
$logs = Join-Path $Root 'logs'; if (-not (Test-Path $logs)) { New-Item -ItemType Directory -Force -Path $logs | Out-Null }
$mtx = New-Object Threading.Mutex($false, 'Global\WebNineJunitAuto')
if (-not $mtx.WaitOne(0)) { exit 0 }
try {
  $last = $(if (Test-Path $stamp) { (Get-Item $stamp).LastWriteTime } else { [datetime]::MinValue })
  $changed = Get-ChildItem -Path $Root -Recurse -File -Include *.java, pom.xml -ErrorAction SilentlyContinue |
             Where-Object { $_.FullName -notmatch '\\(target|node_modules|dist|offline-bundle|\.webnine-vault)\\' -and $_.LastWriteTime -gt $last } | Select-Object -First 1
  if (-not $changed -and -not $Force) { exit 0 }
  # V5.3.3.2 fix: never beside a starting application - wait 10 minutes, then until the PC is calm (CPU under 40 % three times in a row, at most 60 minutes)
  if (-not $Force) {
    Start-Sleep -Seconds 600
    $calm = 0; $until = (Get-Date).AddMinutes(60)
    while ($calm -lt 3 -and (Get-Date) -lt $until) {
      $cpu = 100; try { $cpu = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average } catch { $cpu = 0 }
      if ($cpu -lt 40) { $calm++ } else { $calm = 0 }
      Start-Sleep -Seconds 20
    }
    if ($calm -lt 3) { exit 0 }                                                    # the PC stayed busy: try again at the next start
  }
  $out = Join-Path $logs 'junit-last.log'
  $started = Get-Date
  & cmd /c "set NOPAUSE=1&& call `"$Root\RunAllJUNIT.bat`"" *> $out
  $code = $LASTEXITCODE
  $summary = @(('JUnit run ' + $started.ToString('dd/MM/yyyy HH:mm') + ' (' + [int]((Get-Date) - $started).TotalMinutes + ' min) - ' + $(if ($code -eq 0) { 'ALL PASSED' } else { 'SOME PARTS FAILED' })))
  $summary += @(Select-String -Path $out -Pattern '^\s+(passed|FAILED)\s' | ForEach-Object { $_.Line.Trim() })
  $summary | Set-Content -Path (Join-Path $logs 'junit-summary.txt') -Encoding UTF8
  Set-Content -Path $stamp -Value $started.ToString('s')
  Add-Content -Path (Join-Path $appData 'vault.log') -Value ('{0}  [junit-auto] {1}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'), $summary[0])
} finally { $mtx.ReleaseMutex(); $mtx.Dispose() }
exit 0
