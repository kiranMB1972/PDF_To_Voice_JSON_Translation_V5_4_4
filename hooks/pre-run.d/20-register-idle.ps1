# @mode foreground  @priority low  @timeout 30  @throttle 7d
# Registers the "idle" hooks once in the Windows Task Scheduler (current user, runs only when the PC has been idle 15 minutes).
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\Hooks.ps1") -Root $env:WEBNINE_ROOT -Install
exit 0
