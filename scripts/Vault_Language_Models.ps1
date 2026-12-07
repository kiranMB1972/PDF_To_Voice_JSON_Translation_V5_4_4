# V5.3 - NEW. THE LANGUAGE-MODEL VAULT: one ZIP, OUTSIDE every release folder, so an accidental delete never means slow re-downloads again.
#   Default file :  %USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP   (e.g. C:\Users\LENOVO\MS_Edge_VoiceModelsBackup_V5_3.ZIP)
#   Holds        :  1. MS Edge translator language models (EdgeTranslateKitLanguagePack) - kn ta te ml ur hi mr es fr ar fa
#                      (Sanskrit / Tulu / Konkani / Arebhashe have no Edge model anywhere: the hub or the Kannada model serves them, so these 11 cover all 15 chips)
#                   2. Windows offline voices for those languages (non-Edge: Speech_OneCore / Speech voice files + their registry entries, as a safety copy)
#                   3. manifest.txt (every file, size, date) + README.txt
#   Called by Run_All.bat after every successful build (and when it stops), in the background at LOW priority - it never delays the application.
#   V5.3 round 2: ALSO after the application is closed - Vault_Language_Models.bat (called by Stop_Application.bat / Stop_Edition.bat once Edge is shut), so the models
#   Edge downloaded or UPDATED during the session (its component updater replaces a pack's version folder with a newer one) go into the vault.
#   SMART: rebuilt only when a model really changed (manifest compared, about 1 s when nothing changed); written to a temp file first and swapped in at the end,
#   and NEVER replaced by a vault with fewer model files (a fresh PC with no models yet can not wipe a good vault). Never deletes or changes a model.
#   NOT in it (cannot be): the HD "Natural" voices (Sapna, Pallavi, Swara ...) - Microsoft online voices that Edge streams; no file for them exists on any PC.
#   Log: %LOCALAPPDATA%\PdfVoiceAndGames\vault.log
param([string]$Version = "V5_3", [string]$ProfileDir = "", [string]$Out = "")
$ErrorActionPreference = 'SilentlyContinue'
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch { }
$appData = Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames'
if (-not (Test-Path $appData)) { New-Item -ItemType Directory -Path $appData -Force | Out-Null }
$log = Join-Path $appData 'vault.log'
function Log($m) { $l = ('{0}  {1}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'), $m); Add-Content -Path $log -Value $l; Write-Host $l }
if (-not $Out) { if ($env:PDFVOICE_VAULT_ZIP) { $Out = $env:PDFVOICE_VAULT_ZIP } else { $Out = Join-Path $env:USERPROFILE ("MS_Edge_VoiceModelsBackup_{0}.ZIP" -f $Version) } }
if (-not $ProfileDir) { if ($env:PDFVOICE_PROFILE_DIR) { $ProfileDir = $env:PDFVOICE_PROFILE_DIR } else { $ProfileDir = Join-Path $appData 'edge-profile' } }

# ---- 1. the Edge translator models: the app's profile first, then its hidden backup ----
$packs = $null
foreach ($p in @((Join-Path $ProfileDir 'EdgeTranslateKitLanguagePack'), (Join-Path $env:ProgramData 'PdfVoiceAndGames\edge-profile-backup\EdgeTranslateKitLanguagePack'))) {
  if (Test-Path $p) { $n = @(Get-ChildItem $p -Recurse -File -Force).Count; if ($n -gt 0) { $packs = $p; break } }
}

# ---- 2. Windows offline voices of the 15 chips' voice languages (+ Indian English) ----
$cultures = 'hi-IN','ta-IN','te-IN','kn-IN','ml-IN','mr-IN','ur-IN','ur-PK','en-IN','es-ES','fr-FR','ar-SA','ar-EG','fa-IR'
$voiceDirs = @(); $tokens = @()
foreach ($root in 'HKLM:\SOFTWARE\Microsoft\Speech_OneCore\Voices\Tokens', 'HKLM:\SOFTWARE\Microsoft\Speech\Voices\Tokens', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Speech\Voices\Tokens') {
  foreach ($t in @(Get-ChildItem $root)) {
    $vp = [Environment]::ExpandEnvironmentVariables([string](Get-ItemProperty $t.PSPath).VoicePath)
    $hit = $cultures | Where-Object { $t.PSChildName -match ($_ -replace '-', '') -or $vp -match ('\\' + $_ + '\\') }
    if ($hit) {
      $tokens += $t.Name
      $d = Split-Path -Parent $vp
      if ($d -and (Test-Path $d) -and ($voiceDirs -notcontains $d)) { $voiceDirs += $d }
    }
  }
}

# ---- 3. manifest: what is on this PC now ----
$lines = New-Object System.Collections.Generic.List[string]
$modelFiles = 0; $pairs = 0
if ($packs) { $pairs = @(Get-ChildItem $packs -Directory -Force).Count }          # language pairs (en-kn, en-ta ...) - an UPDATE keeps the pairs, only their version folders change
if ($packs) { foreach ($f in @(Get-ChildItem $packs -Recurse -File -Force | Where-Object { $_.Name -notmatch '^(LOCK|lockfile)$|\.tmp$' } | Sort-Object FullName)) { $modelFiles++; $lines.Add(('edge|{0}|{1}|{2:yyyyMMddHHmmss}' -f $f.FullName.Substring($packs.Length), $f.Length, $f.LastWriteTimeUtc)) } }
foreach ($d in $voiceDirs) { foreach ($f in @(Get-ChildItem $d -Recurse -File -Force | Sort-Object FullName)) { $lines.Add(('win|{0}|{1}|{2:yyyyMMddHHmmss}' -f $f.FullName, $f.Length, $f.LastWriteTimeUtc)) } }
$manifest = ($lines -join "`r`n")
$sha = [BitConverter]::ToString((New-Object Security.Cryptography.SHA256Managed).ComputeHash([Text.Encoding]::UTF8.GetBytes($manifest))).Replace('-', '')
$state = Join-Path $appData ('vault-' + $Version + '.state')        # "<sha>|<model file count>" of the ZIP that is in place
if ($modelFiles -eq 0 -and $voiceDirs.Count -eq 0) { Log "Vault: nothing to save yet (no Edge models downloaded on this PC) - $Out left as it is."; exit 0 }
# V5.3.3.3 SIZE FIX: a new release used to write a whole new ZIP (hundreds of MB) even when no model had changed, and every older one stayed.
#   Now the newest older ZIP whose fingerprint equals this PC's models is RENAMED to the new version (no new copy), and after a save only the newest two remain.
if (-not (Test-Path $Out) -and -not $env:PDFVOICE_VAULT_ZIP) {
  foreach ($st in @(Get-ChildItem -Path $appData -Filter 'vault-*.state' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)) {
    $v = $st.BaseName.Substring(6); $z = Join-Path $env:USERPROFILE ("MS_Edge_VoiceModelsBackup_{0}.ZIP" -f $v)
    if ($v -ne $Version -and (Test-Path $z) -and ((Get-Content $st.FullName -Raw).Trim().Split('|')[0] -eq $sha)) {
      Move-Item -LiteralPath $z -Destination $Out -Force; Move-Item -LiteralPath $st.FullName -Destination $state -Force
      Log ("Vault renamed from {0} to {1} - the models did not change, no second copy" -f $v, $Version); break
    }
  }
}
function Prune-Old {
  @(Get-ChildItem -Path $env:USERPROFILE -Filter 'MS_Edge_VoiceModelsBackup_*.ZIP' -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -ne $Out } | Sort-Object LastWriteTime -Descending) |
    Select-Object -Skip 1 | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue; Log ('older vault removed (the newest two are kept): ' + $_.Name) }
}
if ((Test-Path $Out) -and (Test-Path $state)) {
  $old = (Get-Content $state -Raw).Trim().Split('|')
  if ($old[0] -eq $sha) { Log "Vault up to date - nothing changed ($modelFiles model files): $Out"; Prune-Old; exit 0 }
  # V5.3 round 2: the guard counts LANGUAGE PAIRS, not files - an updated (newer) pack may have fewer files and must still replace the old one.
  # OLD V5.3: if ([int]$old[1] -gt $modelFiles) { ... FEWER model files ... exit 0 }
  $oldPairs = if ($old.Count -ge 3) { [int]$old[2] } else { 0 }
  if ($oldPairs -gt $pairs) { Log ("Vault kept: this PC has FEWER languages ({0}) than the vault ({1}) - a good vault is never replaced by a smaller one. Restore with Restore_Language_Models.bat." -f $pairs, $oldPairs); exit 0 }
}

# ---- 4. build in a temp folder, zip to a temp file, swap in at the end ----
$tmp = Join-Path $env:TEMP ('pvg_vault_' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
try {
  if ($packs) { robocopy $packs (Join-Path $tmp 'EdgeTranslateKitLanguagePack') /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP /XF LOCK lockfile *.tmp | Out-Null }
  $wv = Join-Path $tmp 'windows-offline-voices'
  foreach ($d in $voiceDirs) {
    $rel = ($d -replace '^[A-Za-z]:\\', '') ; robocopy $d (Join-Path $wv $rel) /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  }
  $i = 0
  foreach ($t in $tokens) { $i++; if (-not (Test-Path $wv)) { New-Item -ItemType Directory -Path $wv -Force | Out-Null }; & reg.exe export $t (Join-Path $wv ("voice-token-{0}.reg" -f $i)) /y | Out-Null }
  Set-Content -Path (Join-Path $tmp 'manifest.txt') -Value ("Vault " + $Version + "  " + (Get-Date -Format 'dd/MM/yyyy HH:mm:ss') + "  PC " + $env:COMPUTERNAME + "`r`nEdge models from: " + $packs + "`r`n" + $manifest) -Encoding UTF8
  Set-Content -Path (Join-Path $tmp 'README.txt') -Encoding UTF8 -Value @(
    'PDF/JSON to Voice Translator - language-model vault (' + $Version + ')',
    'EdgeTranslateKitLanguagePack  = MS Edge translator models. Restore: Restore_Language_Models.bat (main folder) - it finds this ZIP by itself. Models_Home.bat also restores it by itself when the models were deleted.',
    'windows-offline-voices        = safety copy of the Windows offline voices (+ registry .reg). Normal reinstall: Windows Settings > Time & Language > Speech > Manage voices > Add voices.',
    'HD Natural voices (Sapna, Pallavi, Swara ...) are Microsoft ONLINE voices streamed by Edge - no file exists for them, so they can not be in any ZIP. They need internet.')
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $part = $Out + '.part'
  if (Test-Path $part) { Remove-Item $part -Force }
  [System.IO.Compression.ZipFile]::CreateFromDirectory($tmp, $part, 'Fastest', $false)
  if (-not (Test-Path $part)) { Log "Vault NOT written (no space or no permission?) - the old vault stays: $Out"; exit 1 }
  Move-Item -LiteralPath $part -Destination $Out -Force
  Set-Content -Path $state -Value ($sha + '|' + $modelFiles + '|' + $pairs)
  Prune-Old                                                              # V5.3.3.3: only this one + the newest older one stay
  Log ("Vault saved: {0}  ({1:N1} MB, {2} language pair(s), {3} Edge model files, {4} Windows voice folder(s))" -f $Out, ((Get-Item $Out).Length / 1MB), $pairs, $modelFiles, $voiceDirs.Count)
} finally {
  Remove-Item $tmp -Recurse -Force
}
exit 0
