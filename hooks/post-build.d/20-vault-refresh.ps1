# @mode background  @priority low
# After a build (Run_All starts the application right after it): waits 5 minutes, then the light vault check - never beside a starting application.
Start-Sleep -Seconds 300
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\WebNine_Vault.ps1") -Root $env:WEBNINE_ROOT -Mode Auto
