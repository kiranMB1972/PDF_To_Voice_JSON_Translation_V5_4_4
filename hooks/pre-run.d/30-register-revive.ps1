# @mode foreground  @priority low  @timeout 30  @throttle always
# V5.4.4 - registers the small REVIVE task (current user, NO administrator): every 3 minutes scripts\Revive.vbs -> scripts\Revive.ps1 checks that the application is still
# there and starts the robot again if it was killed from outside (see scripts\Revive.ps1). Safe to run at every start: the task is replaced, not duplicated.
$root = $env:WEBNINE_ROOT.TrimEnd('\')
$vbs = Join-Path $root 'scripts\Revive.vbs'
if (-not (Test-Path $vbs)) { exit 0 }
$name = 'WebNine PDF Voice - revive'
$arg = '//B //Nologo "{0}" "{1}"' -f $vbs, $root
try {
  $a = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument $arg
  $t = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 3) -RepetitionDuration (New-TimeSpan -Days 3650)
  $s = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $name -Action $a -Trigger $t -Settings $s -Description 'Starts the PDF Voice application again if it was closed from outside (never after a stop on purpose).' -Force -ErrorAction Stop | Out-Null
  Write-Host 'revive task registered (every 3 minutes, current user)'
} catch {
  Write-Host ('revive task could not be registered: ' + $_.Exception.Message)    # the robot still restarts every service; only the "robot killed from outside" case stays open
}
exit 0
