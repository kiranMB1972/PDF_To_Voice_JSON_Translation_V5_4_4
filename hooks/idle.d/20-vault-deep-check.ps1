# @mode foreground  @priority low  @throttle 7d  @timeout 1800
# Once a week, while the PC is idle: every vault file is checked against its SHA-256 (a damaged copy is taken from the other place).
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\WebNine_Vault.ps1") -Root $env:WEBNINE_ROOT -Mode Check -Deep
exit 0
