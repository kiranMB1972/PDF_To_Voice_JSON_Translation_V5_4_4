# @mode foreground  @priority low  @when online  @throttle 24h  @timeout 7200
# The PC is idle and online: the full daily vault refresh (Java, Maven libraries, Edge installer, OCR, Edge models, Google Drive) - never while someone works.
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\WebNine_Vault.ps1") -Root $env:WEBNINE_ROOT -Mode Idle
exit 0
