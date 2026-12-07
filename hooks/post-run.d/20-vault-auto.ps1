# @mode background  @priority low  @throttle 30m
# After the start (V5.3.3.2 fix: never during the start): waits 3 minutes, then keeps the vault copies in step and puts OCR data / fonts back (light work only).
Start-Sleep -Seconds 180
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $env:WEBNINE_ROOT "scripts\WebNine_Vault.ps1") -Root $env:WEBNINE_ROOT -Mode Auto
