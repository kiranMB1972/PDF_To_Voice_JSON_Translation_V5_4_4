# @mode foreground  @priority low  @timeout 600  @fail ignore
# Before a build: a library / tool that is missing on this PC but kept in the WebNine Vault is put back, so the build also works with NO internet.
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\WebNine_Vault.ps1") -Root $env:WEBNINE_ROOT -Mode Restore
exit 0
