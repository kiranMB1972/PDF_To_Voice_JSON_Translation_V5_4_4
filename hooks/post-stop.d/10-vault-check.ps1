# @mode background  @priority low
# After everything stopped: the two vault copies are checked (seconds); a deleted copy is put back.
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\WebNine_Vault.ps1") -Root $env:WEBNINE_ROOT -Mode Check
