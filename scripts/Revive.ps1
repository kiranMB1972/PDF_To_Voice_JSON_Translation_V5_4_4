# V5.4.4 - NEW. REVIVE: "until the user says stop, the application (and the Camel services) must be on and listening" (owner, 7 Dec 2026, after a long rest
# the 8089 page was "localhost refused to connect"). The robot (DARCL) restarts a service that dies - but if the ROBOT itself is closed from outside (its black window,
# a Windows log-off, a crash) everything goes with it and nothing was left to bring it back. This script is that something. It is started every 3 minutes by a small
# task of the CURRENT USER (no administrator; registered by hooks\pre-run.d\30-register-revive.ps1) through scripts\Revive.vbs (no window), costs about 100 ms
# when everything is fine, writes NOTHING to any log then, and only acts when ALL of these are true:
#   1. the robot's "alive" marker exists  (edition\logs\darcl.alive - written with every beat, removed ONLY by a stop on purpose: a key in the Run_All window / robot.jar stop)
#   2. port 8089 does not answer
#   3. no robot is running - or its beat has been dead for 2 minutes (a frozen robot is replaced)
#   4. logs\revive.cmd exists (Run_All.bat writes it at every start: it replays the launch exactly)
# It starts the robot with ROBOT_NO_BROWSER=1 (no new Edge window - the page that is open reloads itself and puts the user's place back), at most 6 times an hour.
param([string]$Root = (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)))
$ErrorActionPreference = 'SilentlyContinue'
$Root = $Root.TrimEnd('\')
$ed = Join-Path $Root 'dist\PDF_Voice_general'
$alive = Join-Path $ed 'logs\darcl.alive'
$cmdFile = Join-Path $Root 'logs\revive.cmd'
if (-not (Test-Path $alive) -or -not (Test-Path $cmdFile)) { exit 0 }            # stopped on purpose (or never started): nothing to do

function Listening([int]$port) {
  try { $c = New-Object Net.Sockets.TcpClient; $a = $c.BeginConnect('127.0.0.1', $port, $null, $null); $ok = $a.AsyncWaitHandle.WaitOne(800) -and $c.Connected; $c.Close(); return $ok } catch { return $false }
}
if (Listening 8089) { exit 0 }

$mtx = New-Object Threading.Mutex($false, 'Global\WebNineRevive')
if (-not $mtx.WaitOne(0)) { exit 0 }
try {
  $appData = Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames'; if (-not (Test-Path $appData)) { New-Item -ItemType Directory -Force -Path $appData | Out-Null }
  $log = Join-Path $appData 'revive.log'
  function Log($m) { Add-Content -Path $log -Value ('{0}  {1}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'), $m) }

  # a robot that is still starting up (services take minutes on a slow PC) or beating is left alone
  $robot = Get-CimInstance Win32_Process -Filter "Name='java.exe' OR Name='javaw.exe'" | Where-Object { $_.CommandLine -like '*robot.jar*' -and $_.CommandLine -like ('*' + $ed + '*') } | Select-Object -First 1
  if ($robot) {
    $young = $robot.CreationDate -and ((Get-Date) - $robot.CreationDate).TotalMinutes -lt 10
    $hb = Join-Path $ed 'logs\darcl.heartbeat'
    $beating = (Test-Path $hb) -and ((Get-Date) - (Get-Item $hb).LastWriteTime).TotalSeconds -lt 120
    if ($young -or $beating) { exit 0 }
    Log ('the robot (pid ' + $robot.ProcessId + ') has not beaten for 2 minutes - replaced')
    & taskkill /F /T /PID $robot.ProcessId 2>&1 | Out-Null
    Start-Sleep -Seconds 2
  }

  # at most 6 revivals an hour: a build that cannot start must not be restarted in a loop
  $stamps = Join-Path $appData 'revive-times.txt'
  $recent = @(); if (Test-Path $stamps) { $recent = @(Get-Content $stamps | ForEach-Object { try { [datetime]$_ } catch { } } | Where-Object { $_ -gt (Get-Date).AddHours(-1) }) }
  if ($recent.Count -ge 6) { exit 0 }
  $recent += (Get-Date); $recent | ForEach-Object { $_.ToString('s') } | Set-Content -Path $stamps

  Log ('port 8089 does not answer and the application was not stopped on purpose - starting the robot again (' + $recent.Count + '. time this hour)')
  $env:ROBOT_NO_BROWSER = '1'
  Start-Process -FilePath 'cmd.exe' -ArgumentList ('/c "' + $cmdFile + '"') -WindowStyle Hidden
  $end = (Get-Date).AddSeconds(180); $up = $false
  while ((Get-Date) -lt $end) { Start-Sleep -Seconds 3; if (Listening 8089) { $up = $true; break } }
  if ($up) { Log 'the application answers again on port 8089' } else { Log 'the application did not answer within 3 minutes - the robot keeps trying; logs\robot.log has the reason' }
} finally { $mtx.ReleaseMutex(); $mtx.Dispose() }
exit 0
