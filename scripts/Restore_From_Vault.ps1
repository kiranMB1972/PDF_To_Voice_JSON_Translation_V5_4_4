# V5.3 - NEW. Puts the MS Edge translator models back from the vault ZIP (%USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP, newest one) - no new download.
# Called by Models_Home.bat on EVERY start before Edge opens (V5.3.3.3 - before: only when the whole models folder was deleted) and by Restore_Language_Models.bat. Only the EdgeTranslateKitLanguagePack part is unpacked;
# a file that is already there is never overwritten. Read-only on the vault. Exit 0 = restored, 2 = no vault found.
param([string]$ProfileDir = "", [string]$Zip = "")
$ErrorActionPreference = 'SilentlyContinue'
if (-not $ProfileDir) { if ($env:PDFVOICE_PROFILE_DIR) { $ProfileDir = $env:PDFVOICE_PROFILE_DIR } else { $ProfileDir = Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames\edge-profile' } }
if (-not $Zip) {
  $cand = @(Get-ChildItem -Path $env:USERPROFILE -Filter 'MS_Edge_VoiceModelsBackup*.ZIP' -File | Sort-Object LastWriteTime -Descending)
  if ($env:PDFVOICE_VAULT_ZIP -and (Test-Path $env:PDFVOICE_VAULT_ZIP)) { $cand = @(Get-Item $env:PDFVOICE_VAULT_ZIP) + $cand }
  # V5.3.3.3: a school PC has no ZIP in the user folder - the same models are the vault part "Edge-Models" in the main folder (.webnine-vault) and in the shared backup
  # (C:\Users\Public\WebNine\Vault). Same layout (EdgeTranslateKitLanguagePack\...), so they are read the same way. The user-folder ZIP stays first.
  $here = Split-Path -Parent $PSScriptRoot
  foreach ($d in @((Join-Path $here '.webnine-vault'), (Join-Path $env:PUBLIC 'WebNine\Vault'))) {
    if (Test-Path $d) { $cand += @(Get-ChildItem -Path $d -Filter 'WebNine_Vault_Edge-Models_*.zip' -File | Where-Object { $_.Name -notlike '*_prev.zip' } | Sort-Object LastWriteTime -Descending) }
  }
  if (-not $cand) { exit 2 }
  $Zip = $cand[0].FullName
}
if (-not (Test-Path $Zip)) { exit 2 }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead($Zip)
$n = 0
try {
  foreach ($e in $z.Entries) {
    $name = $e.FullName -replace '/', '\'
    if (-not $name.StartsWith('EdgeTranslateKitLanguagePack\') -or $name.EndsWith('\')) { continue }
    $dest = Join-Path $ProfileDir $name
    if (Test-Path $dest) { continue }
    $dir = Split-Path -Parent $dest
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $dest, $false); $n++
  }
} finally { $z.Dispose() }
Write-Host ("Restored {0} model file(s) from {1}" -f $n, $Zip)
exit 0
