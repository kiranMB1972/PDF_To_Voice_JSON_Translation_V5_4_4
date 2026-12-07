# @mode background  @priority low
# After the start: RunAllJUNIT.bat runs by itself, only when a Java file changed since its last run. Result: logs\junit-summary.txt
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\Junit_Auto.ps1") -Root $env:WEBNINE_ROOT
