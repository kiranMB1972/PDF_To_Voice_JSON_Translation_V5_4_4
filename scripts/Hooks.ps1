# V5.3.3.1 - NEW. LIFE-CYCLE HOOKS for Windows - the "run-parts" of Unix, with throttles. Build_all.bat and Run_All.bat call it at fixed moments:
#     pre-build   post-build   pre-run   post-run   pre-stop   post-stop   idle (Windows Task Scheduler, when the PC has been idle 15 minutes)
#   Every file in hooks\<phase>.d\ (*.bat, *.cmd, *.ps1) runs in NAME order (10-..., 20-...). A file ending in .off is skipped (switch a hook off by renaming it).
#   The first 20 lines of a hook may hold settings (after "rem" or "#"), all optional:
#     @mode      foreground | background          background = hidden window, the phase does not wait                      (default foreground)
#     @priority  low | normal                     low = "below normal" CPU priority (the application and typing stay fast)   (default low)
#     @when      always | online | offline        run only with / without internet                                         (default always)
#     @throttle  always | 30m | 6h | 24h | 7d     at most once in that time (remembered per hook)                         (default always)
#     @timeout   600                              seconds a FOREGROUND hook may take; it is stopped after that             (default 900)
#     @fail      ignore | stop                    stop = a failing hook stops the phase and the caller (build / run)     (default ignore)
#     @retry     0..3                             run again when it fails                                                 (default 0)
#   The hook gets WEBNINE_ROOT (main folder), WEBNINE_PHASE and WEBNINE_ONLINE (1/0) in its environment.
#   Log: %LOCALAPPDATA%\PdfVoiceAndGames\hooks.log    State (last runs): %LOCALAPPDATA%\PdfVoiceAndGames\hooks-state.json
#   -Install registers the "idle" phase once in the Task Scheduler (current user, only when idle, stops when the user comes back). -List shows the hooks.
param([string]$Phase = '', [string]$Root = (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)), [switch]$Install, [switch]$List)
$ErrorActionPreference = 'Continue'
$Root = (Resolve-Path $Root).Path
$appData = Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames'; if (-not (Test-Path $appData)) { New-Item -ItemType Directory -Force -Path $appData | Out-Null }
$log = Join-Path $appData 'hooks.log'; $stateFile = Join-Path $appData 'hooks-state.json'
function Log($m) { $l = ('{0}  [hooks:{1}] {2}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'), $Phase, $m); Add-Content -Path $log -Value $l; Write-Host $l }
function Online { try { $c = New-Object Net.Sockets.TcpClient; $a = $c.BeginConnect('www.msftconnecttest.com', 80, $null, $null); $ok = $a.AsyncWaitHandle.WaitOne(2500); $r = $ok -and $c.Connected; $c.Close(); return $r } catch { return $false } }
function LoadState { $h = @{}; if (Test-Path $stateFile) { try { (Get-Content $stateFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $h[$_.Name] = $_.Value } } catch { } }; return $h }
function SaveState($h) { try { ($h | ConvertTo-Json) | Set-Content -Path $stateFile -Encoding UTF8 } catch { } }
function Span($t) {
  if (-not $t -or $t -eq 'always') { return [timespan]::Zero }
  $m = [regex]::Match($t, '^(\d+)\s*([mhd])$'); if (-not $m.Success) { return [timespan]::Zero }
  $n = [int]$m.Groups[1].Value; switch ($m.Groups[2].Value) { 'm' { return [timespan]::FromMinutes($n) } 'h' { return [timespan]::FromHours($n) } default { return [timespan]::FromDays($n) } }
}
function Settings($file) {
  $s = @{ mode = 'foreground'; priority = 'low'; when = 'always'; throttle = 'always'; timeout = 900; fail = 'ignore'; retry = 0 }
  Get-Content -LiteralPath $file -TotalCount 20 | ForEach-Object {
    foreach ($m in [regex]::Matches($_, "@(mode|priority|when|throttle|timeout|fail|retry)\s+(\S+)")) { $s[$m.Groups[1].Value] = $m.Groups[2].Value.ToLower() }
  }
  $s.timeout = [int]$s.timeout; $s.retry = [Math]::Min(3, [Math]::Max(0, [int]$s.retry)); return $s
}
function Command($file) {
  if ($file -like '*.ps1') { return @('powershell', ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $file)) }
  return @('cmd.exe', ('/c ""{0}""' -f $file))
}

if ($Install) {
  # one scheduled task: the idle hooks, only when the PC is idle; it ends when the user comes back. No administrator rights needed (current user).
  $name = 'WebNine PDF Voice - idle hooks'
  $exists = (& schtasks /Query /TN $name 2>$null); if ($LASTEXITCODE -eq 0) { exit 0 }
  $cmd = '"' + (Join-Path $Root 'scripts\Hooks_Idle.cmd') + '"'                 # a short command (the Task Scheduler takes at most 261 characters)
  & schtasks /Create /TN $name /SC ONIDLE /I 15 /TR $cmd /F *> $null
  if ($LASTEXITCODE -eq 0) { $Phase = 'install'; Log 'idle hooks registered in the Task Scheduler (runs after 15 idle minutes)' }
  exit 0
}

$dir = Join-Path $Root ("hooks\{0}.d" -f $Phase)
if ($List) { Get-ChildItem -Path (Join-Path $Root 'hooks') -Directory | ForEach-Object { Write-Host $_.Name; Get-ChildItem $_.FullName -File | ForEach-Object { Write-Host ('   ' + $_.Name) } }; exit 0 }
if (-not $Phase -or -not (Test-Path $dir)) { exit 0 }
$hooks = @(Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Extension -in '.bat', '.cmd', '.ps1' } | Sort-Object Name)
if (-not $hooks.Count) { exit 0 }
$state = LoadState; $online = $null; $rc = 0
$env:WEBNINE_ROOT = $Root; $env:WEBNINE_PHASE = $Phase
foreach ($h in $hooks) {
  $s = Settings $h.FullName; $key = $Phase + '/' + $h.Name
  if ($s.when -ne 'always') { if ($null -eq $online) { $online = Online }; if (($s.when -eq 'online') -ne $online) { continue } }
  $env:WEBNINE_ONLINE = $(if ($online) { '1' } else { '0' })
  $span = Span $s.throttle
  if ($span -gt [timespan]::Zero -and $state.ContainsKey($key)) { try { if ((Get-Date) - [datetime]$state[$key] -lt $span) { continue } } catch { } }
  $c = Command $h.FullName
  if ($s.mode -eq 'background') {
    $p = Start-Process -FilePath $c[0] -ArgumentList $c[1] -WindowStyle Hidden -PassThru
    if ($s.priority -eq 'low') { try { $p.PriorityClass = 'BelowNormal' } catch { } }
    $state[$key] = (Get-Date).ToString('s'); Log ($h.Name + ' started in the background'); continue
  }
  $ok = $false
  for ($try = 0; $try -le $s.retry -and -not $ok; $try++) {
    $t0 = Get-Date
    $p = Start-Process -FilePath $c[0] -ArgumentList $c[1] -NoNewWindow -PassThru
    $null = $p.Handle                                                         # keeps the exit code readable after the process ends
    if ($s.priority -eq 'low') { try { $p.PriorityClass = 'BelowNormal' } catch { } }
    if (-not $p.WaitForExit($s.timeout * 1000)) { try { & taskkill /PID $p.Id /T /F *> $null } catch { }; Log ($h.Name + ' stopped after ' + $s.timeout + ' s (timeout)'); continue }
    $ok = ($p.ExitCode -eq 0)
    Log ($h.Name + $(if ($ok) { ' done' } else { ' FAILED (exit ' + $p.ExitCode + ')' }) + ' in ' + [int]((Get-Date) - $t0).TotalSeconds + ' s')
  }
  $state[$key] = (Get-Date).ToString('s')
  if (-not $ok -and $s.fail -eq 'stop') { $rc = 1; Log ('the phase stops here (@fail stop)'); break }
}
SaveState $state
exit $rc
