# V5.3.3.1 - NEW. THE WEBNINE VAULT: everything the application needs to keep working OFFLINE, anywhere - split like microservices into PARTS (one ZIP per
#   part, balanced sizes, clear names) and kept in TWO places that repair each other:
#     1. the main folder        <main folder>\.webnine-vault\            (hidden)
#     2. the shared PC folder   C:\Users\Public\WebNine\Vault\          (hidden, shared by every Windows user of a school-lab PC)
#
#   PARTS (WebNine_Vault_<part>_<version>.zip, listed with SHA-256 in WebNine_Vault_Index_<version>.json):
#     Lang-OCR-Indic     OCR data kan tam tel mal hin mar san ori (fast + full)        <- ships with the project
#     Lang-OCR-World     OCR data urd ara fas spa fra eng osd (fast + full)            <- ships with the project
#     Lang-Fonts         Noto fonts of every script of the 15 chips                     <- ships with the project
#     Notes              engineering notes, bug traceability, roadmap                   <- ships with the project
#     Edge-Models        MS Edge translator models + Windows offline voices (V5.3 Vault_Language_Models.ps1)
#     Edge-Installer     Microsoft Edge Stable offline installers (MSI x64 + x86) for PCs that cannot update online
#     Java-Runtime       Java 21 JRE (x64, and x86 when it exists)    Java-JDK   Java 21 JDK (to build)
#     Build-Tools        Maven + Node.js                              Npm-Cache  every npm package of the build
#     Maven-Libs-NN      every Maven library of every module, cut into parts of about 250 MB
#     OCR-Installer      the Tesseract OCR program
#   When a part is replaced by a newer one the old one is kept as "...._prev.zip" (one older generation, for old machines / rollback).
#   A part is NEVER replaced by one with fewer files; copies go through a temp file and are swapped at the end.
#
#   Modes:   Check    (seconds) both places complete and readable? a missing / damaged / smaller copy is restored from the other one
#            Auto     what the build and Run_All call by themselves: ONLINE -> refresh (Edge models every time, the rest at most once a day),
#                     OFFLINE -> restore what is missing; always Check; never two at once; low priority, hidden
#            Fill     (with internet) refresh every part now
#            Restore  (no internet) put OCR data, fonts, Edge models and the offline build bundle back where the application looks
#   Existing scripts are only CALLED, never changed. Log: %LOCALAPPDATA%\PdfVoiceAndGames\vault.log
param([ValidateSet('Check', 'Auto', 'Idle', 'Fill', 'Restore', 'Bundle', 'DriveSignIn', 'DrivePull', 'DrivePush')][string]$Mode = 'Check',
      [string]$Root = (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)),
      [string]$Version = 'V5_3', [switch]$Verify, [switch]$Deep, [int]$PartMB = 95)   # V5.3.3.1: under 100 MB - Google Drive downloads bigger files only after a virus-scan warning page
$ErrorActionPreference = 'Continue'
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch { }
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$Root = (Resolve-Path $Root).Path

$appData = Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames'
if (-not (Test-Path $appData)) { New-Item -ItemType Directory -Path $appData -Force | Out-Null }
$log = Join-Path $appData 'vault.log'
function Log($m) { $l = ('{0}  [webnine-vault] {1}' -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss'), $m); Add-Content -Path $log -Value $l; Write-Host $l }

$public = $env:PUBLIC; if (-not $public) { $public = 'C:\Users\Public' }
$places = @((Join-Path $Root '.webnine-vault'), (Join-Path $public 'WebNine\Vault'))
# V5.3.3.1: a THIRD, online copy when Google Drive for desktop is installed on this PC - its synced "My Drive" folder gets WebNine\Vault; Drive uploads it by itself
# (and downloads it on every other PC signed in to the same Google account). Found automatically: any drive letter's "My Drive", or the older "Google Drive" folder.
$gd = @(Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.Root 'My Drive' }) + @((Join-Path $env:USERPROFILE 'Google Drive\My Drive'), (Join-Path $env:USERPROFILE 'Google Drive'))
if ($env:WEBNINE_GDRIVE) { $gd = @($env:WEBNINE_GDRIVE) + $gd }
$drive = $gd | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
# the owner's Drive folder name comes from config\vault-drive.properties (folder id / link kept there for the V5.4 encrypted uploader)
$driveCfg = @{}; $dcf = Join-Path $Root 'config\vault-drive.properties'
if (Test-Path $dcf) { Get-Content $dcf | Where-Object { $_ -match '^\s*([\w.]+)\s*=\s*(.*)$' } | ForEach-Object { $null = $_ -match '^\s*([\w.]+)\s*=\s*(.*)$'; $driveCfg[$Matches[1]] = $Matches[2].Trim() } }
$driveFolder = $(if ($driveCfg['drive.folder.name']) { $driveCfg['drive.folder.name'] } else { 'PDF_To_Voice_JSON_Translation_VX_X' })
$driveSub = $(if ($driveCfg['drive.vault.subfolder']) { $driveCfg['drive.vault.subfolder'] } else { 'Vault' })
# the owner's own project folder in Drive is used when it is there (My Drive\PDF_To_Voice_JSON_Translation_VX_X\Vault), else My Drive\WebNine\Vault
$gplace = $null
if ($drive) { $own = Join-Path $drive $driveFolder; $gplace = $(if (Test-Path $own) { Join-Path $own $driveSub } else { Join-Path $drive 'WebNine\Vault' }); $places += $gplace }
# Drive holds EVERY part (owner's decision, 3 Dec 2026: "size is my problem"). WEBNINE_GDRIVE_RUNONLY=1 keeps the build-only parts off Drive if space ever runs out.
function SkipOn($place, $name) { return ($gplace -and $place -eq $gplace -and $env:WEBNINE_GDRIVE_RUNONLY -eq '1' -and $name -match '_(Maven-Libs-\d+|Java-JDK|Build-Tools|Npm-Cache)_') }
foreach ($p in $places) {
  if (-not (Test-Path $p)) { New-Item -ItemType Directory -Path $p -Force | Out-Null }
  if ($p -ne $gplace) { try { $i = Get-Item $p -Force; $i.Attributes = $i.Attributes -bor [IO.FileAttributes]::Hidden } catch { } }   # the Drive copy stays visible
}
$main = $places[0]
# V5.3.3.3 SIZE FIX (owner, 3 Dec 2026: "the project has crossed more than a GB"). Before, every big part (Maven libraries, JDK, build tools, npm cache,
#   Edge models / installer) lived in the project folder TWICE (raw offline-bundle\ + zipped parts) plus a _prev generation - over 1 GB beside 60 MB of code.
#   Now: ONE copy per PC of each big part, in the shared store C:\Users\Public\WebNine\Vault ($store, also used by every later version); the project
#   folder keeps only the small language parts it needs to run (OCR data, fonts, notes); _prev generations live only in the store; the raw offline-bundle\
#   that the daily refresh made is removed after packing. Old copies in the project folder are moved out once (only when the store holds an equal copy).
$store = $places[1]
function IsBig($name) { return $name -match '^WebNine_Vault_(Maven-Libs-\d+|Java-Runtime|Java-JDK|Build-Tools|Npm-Cache|Edge-Models|Edge-Installer|OCR-Installer)_' -or $name -like '*_prev.zip' }
function SkipMain($place, $name) { return ($place -eq $main -and (IsBig $name)) }
function PartName($part) { "WebNine_Vault_{0}_{1}.zip" -f $part, $Version }

# ---------------------------------------------------------------- helpers
function ZipCount($f) { try { $z = [IO.Compression.ZipFile]::OpenRead($f); try { return $z.Entries.Count } finally { $z.Dispose() } } catch { return -1 } }
function Sha256($f) { $h = [Security.Cryptography.SHA256]::Create(); $s = [IO.File]::OpenRead($f); try { ([BitConverter]::ToString($h.ComputeHash($s)) -replace '-', '').ToLower() } finally { $s.Close() } }
function SafeCopy($from, $to) {
  $tmp = $to + '.part'
  try { Copy-Item -LiteralPath $from -Destination $tmp -Force; Move-Item -LiteralPath $tmp -Destination $to -Force; return $true }
  catch { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue; Log ('copy failed: ' + $_.Exception.Message); return $false }
}
function Online { try { $c = New-Object Net.Sockets.TcpClient; $a = $c.BeginConnect('www.msftconnecttest.com', 80, $null, $null); $ok = $a.AsyncWaitHandle.WaitOne(3000); $r = $ok -and $c.Connected; $c.Close(); return $r } catch { return $false } }
# put a freshly made ZIP in place as a vault part: never fewer files than the part it replaces, the replaced one is kept as _prev
function InstallPart($newZip, $part) {
  $dest = Join-Path $(if (IsBig (PartName $part)) { $store } else { $main }) (PartName $part)     # V5.3.3.3: big parts only in the shared store
  $n = ZipCount $newZip
  if ($n -le 0) { Remove-Item $newZip -Force -ErrorAction SilentlyContinue; Log ("$part : the new ZIP is empty or damaged - kept the old one"); return }
  $old = $(if (Test-Path $dest) { ZipCount $dest } else { -2 })
  if ($old -gt $n) { Remove-Item $newZip -Force; Log ("$part : the new ZIP has FEWER files ($n < $old) - kept the old one"); return }
  if ((Test-Path $dest) -and ((Get-Item $newZip).Length -eq (Get-Item $dest).Length) -and ((Sha256 $newZip) -eq (Sha256 $dest))) { Remove-Item $newZip -Force; return }   # nothing changed
  if (Test-Path $dest) { Move-Item $dest ($dest -replace '\.zip$', '_prev.zip') -Force }
  Move-Item $newZip $dest -Force
  Log ("$part : vault part updated ($n files)")
}
# zip a folder (or a list of files) into a temp ZIP, then InstallPart
function PackFolder($folder, $part, $baseName) {
  if (-not (Test-Path $folder)) { return }
  $tmp = Join-Path $store ((PartName $part) + '.new')
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
  $z = [IO.Compression.ZipFile]::Open($tmp, 'Create')
  try {
    $base = (Resolve-Path $folder).Path.TrimEnd('\')
    Get-ChildItem -LiteralPath $base -Recurse -File -Force | ForEach-Object {
      $rel = $baseName + '/' + ($_.FullName.Substring($base.Length + 1) -replace '\\', '/')
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $_.FullName, $rel, 'Optimal') | Out-Null
    }
  } finally { $z.Dispose() }
  InstallPart $tmp $part
}
function PackFiles($files, $part, $prefix) {
  $files = @($files | Where-Object { $_ -and (Test-Path $_) }); if (-not $files.Count) { return }
  $tmp = Join-Path $store ((PartName $part) + '.new')
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
  $z = [IO.Compression.ZipFile]::Open($tmp, 'Create')
  try { foreach ($f in $files) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $f, ($prefix + '/' + (Split-Path $f -Leaf)), 'Optimal') | Out-Null } } finally { $z.Dispose() }
  InstallPart $tmp $part
}

# V5.3.3.3: big parts and _prev generations leave the project folder - each one only after the store holds a copy at least as complete (never lost)
function Slim-Main {
  Slim-Bundle     # V5.3.3.3 FIX: also on days the build bundle is not rebuilt (Fill-Build returns early then)
  foreach ($f in @(Get-ChildItem -LiteralPath $main -File -Force -ErrorAction SilentlyContinue | Where-Object { IsBig $_.Name })) {
    $s = Join-Path $store $f.Name
    if (-not (Test-Path $s) -or (ZipCount $s) -lt (ZipCount $f.FullName)) { if (-not (SafeCopy $f.FullName $s)) { continue } }
    Remove-Item -LiteralPath $f.FullName -Force -ErrorAction SilentlyContinue
    Log ($f.Name + ' : moved out of the project folder (kept once, in ' + $store + ')')
  }
  Get-ChildItem -LiteralPath $main -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '\.(new|part)$' -and $_.LastWriteTime -lt (Get-Date).AddHours(-6) } | Remove-Item -Force -ErrorAction SilentlyContinue
}
# ---------------------------------------------------------------- CHECK: the two places keep each other alive, then the index
function Check-Vault {
  $names = @{}
  foreach ($p in $places) { Get-ChildItem -LiteralPath $p -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -notmatch '\.(part|new)$' } | ForEach-Object { $names[$_.Name] = $true } }
  if ($names.Count -eq 0) { Log 'no vault part in any place yet'; return }
  Slim-Main
  foreach ($n in @($names.Keys)) {
    $isZip = $n -match '\.zip$'
    # the best copy = most files (ZIP) / biggest, then the newest; every other place that is missing, damaged, smaller or older gets it
    $cands = @(foreach ($p in $places) { $f = Join-Path $p $n; if (Test-Path $f) { $c = $(if ($isZip) { ZipCount $f } else { (Get-Item $f).Length }); [pscustomobject]@{ f = $f; c = $c; t = (Get-Item $f).LastWriteTime } } })
    $best = $cands | Where-Object { $_.c -ge 0 } | Sort-Object @{ e = 'c'; Descending = $true }, @{ e = 't'; Descending = $true } | Select-Object -First 1
    if (-not $best) { Log ("$n is damaged in every place - it is fetched again when the PC is online"); continue }
    foreach ($p in $places) {
      $f = Join-Path $p $n; if ($f -eq $best.f -or (SkipOn $p $n) -or (SkipMain $p $n)) { continue }     # V5.3.3.3: + SkipMain
      $cur = $cands | Where-Object { $_.f -eq $f } | Select-Object -First 1
      if (-not $cur -or $cur.c -lt $best.c -or $best.t -gt $cur.t.AddMinutes(1)) { if (SafeCopy $best.f $f) { Log ("$n : copy refreshed in " + $p) } }
    }
  }
  Write-Index
  if ($Deep) { Deep-Check }
}
function Write-Index {
  $parts = @(@($main, $store) | ForEach-Object { Get-ChildItem -LiteralPath $_ -File -Force -Filter 'WebNine_Vault_*.zip' -ErrorAction SilentlyContinue } | Where-Object { $_.Name -notlike '*_prev.zip' } | Sort-Object Name -Unique | ForEach-Object {
    [pscustomobject]@{ part = $_.Name; bytes = $_.Length; files = (ZipCount $_.FullName); written = $_.LastWriteTime.ToString('s') } })
  $idx = [pscustomobject]@{ vault = 'WebNine'; version = $Version; checked = (Get-Date).ToString('s'); places = $places; parts = $parts }
  $f = Join-Path $main ("WebNine_Vault_Index_{0}.json" -f $Version)
  $idx | ConvertTo-Json -Depth 4 | Set-Content -Path $f -Encoding UTF8
  foreach ($p in $places[1..($places.Count - 1)]) { SafeCopy $f (Join-Path $p (Split-Path $f -Leaf)) | Out-Null }
}
# every ZIP part that carries a manifest.json is checked file by file against its SHA-256
function Deep-Check {
  $sha = [Security.Cryptography.SHA256]::Create()
  foreach ($zf in @(@($main, $store) | ForEach-Object { Get-ChildItem -LiteralPath $_ -File -Force -Filter 'WebNine_Vault_*.zip' -ErrorAction SilentlyContinue } | Sort-Object Name -Unique)) {
    if ($zf.Name -like '*_prev.zip') { continue }
    $z = [IO.Compression.ZipFile]::OpenRead($zf.FullName); $bad = 0; $ok = 0
    try {
      $me = $z.Entries | Where-Object { $_.Name -eq 'manifest.json' } | Select-Object -First 1
      if (-not $me) { continue }
      $sr = New-Object IO.StreamReader($me.Open()); $man = $sr.ReadToEnd() | ConvertFrom-Json; $sr.Close()
      $prefix = $me.FullName.Substring(0, $me.FullName.Length - 'manifest.json'.Length)
      foreach ($f in $man.files) {
        $e = $z.GetEntry($prefix + $f.file); if (-not $e) { $bad++; Log ($zf.Name + ': missing ' + $f.file); continue }
        $s = $e.Open(); try { $h = ([BitConverter]::ToString($sha.ComputeHash($s)) -replace '-', '').ToLower() } finally { $s.Close() }
        if ($h -ne $f.sha256) { $bad++; Log ($zf.Name + ': checksum differs ' + $f.file) } else { $ok++ }
      }
    } finally { $z.Dispose() }
    Log ($zf.Name + (": $ok file(s) OK, $bad problem(s)"))
  }
}

# ---------------------------------------------------------------- FILL (internet): every part
function Fill-Edge-Models {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root 'scripts\Vault_Language_Models.ps1') -Version $Version
  $edge = Join-Path $env:USERPROFILE ("MS_Edge_VoiceModelsBackup_{0}.ZIP" -f $Version)
  if (Test-Path $edge) { $tmp = Join-Path $store ((PartName 'Edge-Models') + '.new'); Copy-Item $edge $tmp -Force; InstallPart $tmp 'Edge-Models' }
}
function Fill-Edge-Installer {
  # Microsoft's own list of Edge releases (the same one the Edge for Business download page uses); the Stable MSI for x64 and x86
  try {
    $wc = New-Object Net.WebClient; $json = $wc.DownloadString('https://edgeupdates.microsoft.com/api/products?view=enterprise') | ConvertFrom-Json
    $stable = $json | Where-Object { $_.Product -eq 'Stable' } | Select-Object -First 1
    $dl = Join-Path $appData 'vault-work\edge'; New-Item -ItemType Directory -Force -Path $dl | Out-Null
    $files = @()
    foreach ($arch in 'x64', 'x86') {
      $rel = $stable.Releases | Where-Object { $_.Platform -eq 'Windows' -and $_.Architecture -eq $arch } | Sort-Object { [version]$_.ProductVersion } -Descending | Select-Object -First 1
      $art = $rel.Artifacts | Where-Object { $_.ArtifactName -eq 'msi' } | Select-Object -First 1
      if (-not $art) { continue }
      $f = Join-Path $dl ("MicrosoftEdgeEnterprise_{0}_{1}.msi" -f $rel.ProductVersion, $arch)
      if (-not (Test-Path $f)) { $wc.DownloadFile($art.Location, $f) }
      if ($art.Hash -and ((Sha256 $f) -ne $art.Hash.ToLower())) { Remove-Item $f -Force; Log ("Edge $arch installer: checksum differs - not kept"); continue }
      $files += $f
    }
    $wc.Dispose()
    PackFiles $files 'Edge-Installer' 'edge-installer'
  } catch { Log ('Edge installer not refreshed: ' + $_.Exception.Message) }
}
function Fill-Java-x86 {
  # old 32-bit school PCs: a 32-bit Java 21 runtime, when Adoptium publishes one (kept beside the x64 runtime of the bundle)
  try {
    $wc = New-Object Net.WebClient
    $j = $wc.DownloadString('https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x32&image_type=jre&os=windows')
    $m = [regex]::Match($j, '"checksum"\s*:\s*"([0-9a-fA-F]{64})"[^{}]*?"link"\s*:\s*"([^"]+\.zip)"')
    if ($m.Success) {
      $f = Join-Path $Root 'offline-bundle\runtimes\temurin-21-jre-windows-x86.zip'
      if (-not (Test-Path $f)) { $wc.DownloadFile($m.Groups[2].Value, $f) }
      if ((Sha256 $f) -ne $m.Groups[1].Value.ToLower()) { Remove-Item $f -Force; Log 'Java x86: checksum differs - not kept' } else { Log 'Java 21 x86 runtime kept for 32-bit PCs' }
    } else { Log 'Java 21 has no 32-bit Windows build at Adoptium - 32-bit PCs need a 64-bit Windows for this application' }
    $wc.Dispose()
  } catch { Log ('Java x86 check skipped: ' + $_.Exception.Message) }
}
function Fill-Build {
  $bundle = Join-Path $Root 'offline-bundle'
  # V5.3.3.3: the libraries change only when a pom.xml / package-lock.json changes - the bundle is rebuilt then (or once a week), not every day
  $sig = (@(Get-ChildItem -LiteralPath $Root -Recurse -Depth 3 -File -Include 'pom.xml', 'package-lock.json' -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\(node_modules|target|dist|offline-bundle)\\' } | Sort-Object FullName |
          ForEach-Object { $_.FullName.Substring($Root.Length) + '=' + (Sha256 $_.FullName) }) -join ';')
  $sigFile = Join-Path $appData 'vault-build-signature.txt'
  $old = $(if (Test-Path $sigFile) { Get-Content $sigFile -Raw } else { '' })
  $haveParts = @(Get-ChildItem -LiteralPath $store -File -Filter 'WebNine_Vault_Maven-Libs-*' -ErrorAction SilentlyContinue).Count -gt 0
  if ($haveParts -and $old -and $old.Trim() -eq $sig -and (Get-Item $sigFile).LastWriteTime -gt (Get-Date).AddDays(-7)) { Log 'build bundle: no pom / package-lock change - not rebuilt'; return }
  $hadBundle = (Test-Path $bundle) -and -not (Test-Path (Join-Path $bundle '.made-by-vault'))   # a bundle made by hand (Make_Offline_Bundle.bat) has no marker
  Log 'Java, Maven, Node.js, Maven libraries, npm cache (Make_Offline_Bundle.ps1) ...'
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Root 'scripts\Make_Offline_Bundle.ps1'), '-Root', $Root); if ($Verify) { $a += '-Verify' }
  & powershell @a
  if (-not $hadBundle -and (Test-Path $bundle)) { Set-Content -Path (Join-Path $bundle '.made-by-vault') -Value (Get-Date).ToString('s') }
  # the modules Make_Offline_Bundle does not cover yet
  $tools = Join-Path $bundle 'tools'; $work = Join-Path $appData 'vault-work\mvn'
  $jdkZip = Get-ChildItem -Path $tools -Filter 'temurin-*-jdk-*.zip' -ErrorAction SilentlyContinue | Select-Object -First 1
  $mvnZip = Get-ChildItem -Path $tools -Filter 'apache-maven-*-bin.zip' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($jdkZip -and $mvnZip) {
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force -Path $work | Out-Null
    [IO.Compression.ZipFile]::ExtractToDirectory($jdkZip.FullName, (Join-Path $work 'jdk')); [IO.Compression.ZipFile]::ExtractToDirectory($mvnZip.FullName, (Join-Path $work 'maven'))
    $env:JAVA_HOME = (Get-ChildItem -Directory (Join-Path $work 'jdk') | Select-Object -First 1).FullName
    $mvn = Join-Path (Get-ChildItem -Directory (Join-Path $work 'maven') | Select-Object -First 1).FullName 'bin\mvn.cmd'
    foreach ($mod in 'camel-json-services', 'cosmos-service') {
      $pf = Join-Path $Root (Join-Path $mod 'pom.xml'); if (-not (Test-Path $pf)) { continue }
      & $mvn -B -q -f $pf "-Dmaven.repo.local=$(Join-Path $bundle 'm2-repo')" dependency:go-offline
      if ($LASTEXITCODE -ne 0) { Log ("WARNING: $mod libraries could not all be fetched") }
    }
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
  }
  Fill-Java-x86
  # parts: runtimes, JDK, tools, npm cache, Maven libraries in balanced slices
  PackFiles @(Get-ChildItem (Join-Path $bundle 'runtimes') -File -ErrorAction SilentlyContinue | ForEach-Object FullName) 'Java-Runtime' 'offline-bundle/runtimes'
  PackFiles @(Get-ChildItem $tools -File -Filter 'temurin-*-jdk-*.zip' -ErrorAction SilentlyContinue | ForEach-Object FullName) 'Java-JDK' 'offline-bundle/tools'
  PackFiles @(Get-ChildItem $tools -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike 'temurin-*' } | ForEach-Object FullName) 'Build-Tools' 'offline-bundle/tools'
  PackFolder (Join-Path $bundle 'npm-cache') 'Npm-Cache' 'offline-bundle/npm-cache'
  Pack-MavenLibs (Join-Path $bundle 'm2-repo')
  Set-Content -Path $sigFile -Value $sig
  # V5.3.3.3: the raw folder this refresh made is a second copy of the parts just packed - removed (one the owner made by hand with Make_Offline_Bundle.bat stays)
  # V5.3.2.x-V5.3.3.2 daily refreshes left their raw folder behind without a marker: the packed Maven parts prove it is a copy -> removed as well
  $packed = @(Get-ChildItem -LiteralPath $store -File -Filter 'WebNine_Vault_Maven-Libs-*' -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt (Get-Date).AddHours(-2) -or (ZipCount $_.FullName) -gt 0 }).Count -gt 0
  # V5.3.3.3 FIX (re-check 3 Dec 2026): the line below kept every raw folder WITHOUT the marker - but the V5.3.2.x-V5.3.3.2 leftovers never had one, so the
  # 600+ MB folder on the owner's PC was never removed, and on a day with no pom change this function returned before reaching it. Now Slim-Bundle (also
  # called from Slim-Main on every check) removes it whenever the store provably holds all of its Maven libraries. OLD:
  # if ($packed -and (Test-Path $bundle) -and (-not $hadBundle -or (Test-Path (Join-Path $appData 'vault-full-refresh.txt')))) { Remove-Item -LiteralPath $bundle -Recurse -Force -ErrorAction SilentlyContinue; Log 'build bundle packed into the store; the raw offline-bundle folder was removed (no second copy)' }
  if ($packed) { Slim-Bundle }
}
# V5.3.3.3: the raw offline-bundle\ leaves the project folder once the shared store holds the same Maven libraries (counted file by file, newest vault version).
# Never lost: Make_Edition ... offline / WebNine_Vault.ps1 -Mode Bundle unpack it again on request. A file "offline-bundle\.keep" keeps it where it is.
function Slim-Bundle {
  $bundle = Join-Path $Root 'offline-bundle'
  if (-not (Test-Path $bundle)) { return }
  if (Test-Path (Join-Path $bundle '.keep')) { Log 'offline-bundle has a .keep file - left in the project folder'; return }
  $repo = Join-Path $bundle 'm2-repo'
  $need = $(if (Test-Path $repo) { @(Get-ChildItem -LiteralPath $repo -Recurse -File -Force -ErrorAction SilentlyContinue).Count } else { 0 })
  $byVer = @{}
  foreach ($p in @(Get-ChildItem -LiteralPath $store -File -Filter 'WebNine_Vault_Maven-Libs-*.zip' -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike '*_prev.zip' })) {
    $v = ($p.BaseName -replace '^WebNine_Vault_Maven-Libs-\d+_', ''); $c = ZipCount $p.FullName
    if ($c -gt 0) { $byVer[$v] = [int64]$byVer[$v] + $c }
  }
  $have = $(if ($byVer.Count) { ($byVer.Values | Measure-Object -Maximum).Maximum } else { 0 })
  if ($have -le 0 -or $have -lt $need) { Log ("offline-bundle kept in the project folder: the store holds $have of its $need Maven files - removed after the next full pack"); return }
  Remove-Item -LiteralPath $bundle -Recurse -Force -ErrorAction SilentlyContinue
  if (Test-Path $bundle) { Log 'offline-bundle could not be removed completely (a file in use) - tried again at the next check' }
  else { Log ("the raw offline-bundle folder was removed from the project folder - the store holds all $need Maven files (no second copy)") }
}
# the Maven repository is cut into slices of about $PartMB by its top folders (org/springframework, org/apache/camel ...): libraries of one group stay together
function Pack-MavenLibs($repo) {
  if (-not (Test-Path $repo)) { Log 'no Maven repository to pack yet'; return }
  $limit = [int64]$PartMB * 1MB
  $groups = @()
  foreach ($d1 in Get-ChildItem -LiteralPath $repo -Directory) {
    foreach ($d2 in @(Get-ChildItem -LiteralPath $d1.FullName -Directory) + @($d1 | Where-Object { -not (Get-ChildItem -LiteralPath $_.FullName -Directory) })) {
      $size = (Get-ChildItem -LiteralPath $d2.FullName -Recurse -File -Force | Measure-Object Length -Sum).Sum
      $groups += [pscustomobject]@{ path = $d2.FullName; size = [int64]$size }
    }
    Get-ChildItem -LiteralPath $d1.FullName -File -Force | ForEach-Object { $groups += [pscustomobject]@{ path = $_.FullName; size = $_.Length } }
  }
  $slices = @(); $cur = @(); $sum = 0
  foreach ($g in ($groups | Sort-Object path)) {
    if ($sum -gt 0 -and $sum + $g.size -gt $limit) { $slices += , $cur; $cur = @(); $sum = 0 }
    $cur += $g.path; $sum += $g.size
  }
  if ($cur.Count) { $slices += , $cur }
  $base = (Resolve-Path $repo).Path.TrimEnd('\')
  for ($i = 0; $i -lt $slices.Count; $i++) {
    $part = 'Maven-Libs-{0:D2}' -f ($i + 1)
    $tmp = Join-Path $store ((PartName $part) + '.new'); Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    $z = [IO.Compression.ZipFile]::Open($tmp, 'Create')
    try {
      foreach ($p in $slices[$i]) {
        $items = $(if ((Get-Item -LiteralPath $p).PSIsContainer) { Get-ChildItem -LiteralPath $p -Recurse -File -Force } else { Get-Item -LiteralPath $p })
        foreach ($f in $items) { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $f.FullName, ('offline-bundle/m2-repo/' + ($f.FullName.Substring($base.Length + 1) -replace '\\', '/')), 'Optimal') | Out-Null }
      }
    } finally { $z.Dispose() }
    InstallPart $tmp $part
  }
  Log ("Maven libraries: " + $slices.Count + " part(s) of about $PartMB MB")
}
function Fill-OCR-Installer {
  $cfgFile = Join-Path $Root 'config\prerequisites.properties'; $url = ''
  if (Test-Path $cfgFile) { $l = Select-String -Path $cfgFile -Pattern '^ocr\.installer\.url=(.+)$' | Select-Object -First 1; if ($l) { $url = $l.Matches[0].Groups[1].Value.Trim() } }
  if (-not $url) { return }
  $dl = Join-Path $appData 'vault-work\ocr'; New-Item -ItemType Directory -Force -Path $dl | Out-Null
  $f = Join-Path $dl (Split-Path $url -Leaf)
  try { if (-not (Test-Path $f)) { $wc = New-Object Net.WebClient; $wc.DownloadFile($url, $f); $wc.Dispose() }; PackFiles @($f) 'OCR-Installer' 'ocr-installer' }
  catch { Log ('OCR installer not refreshed: ' + $_.Exception.Message) }
}
function Fill-All { Fill-Edge-Models; Fill-Edge-Installer; Fill-OCR-Installer; Fill-Build; Check-Vault; Restore-Vault -Quiet }

# ---------------------------------------------------------------- RESTORE (offline): put everything back where the application looks (never overwrites)
function Extract-Matching($zip, $map) {
  $n = 0; $z = [IO.Compression.ZipFile]::OpenRead($zip)
  try {
    foreach ($e in $z.Entries) {
      $name = $e.FullName -replace '/', '\'; if ($name.EndsWith('\')) { continue }
      $dest = & $map $name; if (-not $dest -or (Test-Path $dest)) { continue }
      $dir = Split-Path -Parent $dest; if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
      [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $dest, $false); $n++
    }
  } finally { $z.Dispose() }
  return $n
}
function Find-Part($part) { foreach ($p in $places) { $f = Join-Path $p (PartName $part); if ((Test-Path $f) -and (ZipCount $f) -gt 0) { return $f } }; return $null }
function Restore-Vault([switch]$Quiet) {
  if (-not $Quiet) { Check-Vault }
  $rt = Join-Path $appData 'runtime'
  $n = 0
  foreach ($part in 'Lang-OCR-Indic', 'Lang-OCR-World') {
    $z = Find-Part $part; if (-not $z) { continue }
    $n += Extract-Matching $z { param($name) if ($name -match '\\tessdata_best_int\\([^\\]+\.traineddata)$') { Join-Path $rt ('tessdata\' + $Matches[1]) } }
  }
  $z = Find-Part 'Lang-Fonts'; if ($z) { $n += Extract-Matching $z { param($name) if ($name -match '\\fonts\\(.+\.(ttf|txt))$') { Join-Path $rt ('fonts\' + $Matches[1]) } } }
  if ($n) { Log ("$n OCR / font file(s) put back into $rt") }
  # V5.3.3.2 fix: the Edge models are NOT written here any more - Run_All's own V5.3 step (Restore_From_Vault) does that before Edge starts; writing them while
  # Edge runs could disturb its profile. OLD: if ($z) { & powershell ... Restore_From_Vault.ps1 -Zip $z }
  # V5.3.3.3 SIZE FIX: the raw offline-bundle\ is no longer unpacked into the project folder by itself (it came back as 600+ MB after every clean-up).
  #   NO internet: the Maven libraries go straight from the store into this PC's own Maven repository (only what is missing - nothing is overwritten),
  #   so Build_all.bat works offline without a second copy in the project. The whole raw folder only on request: -Mode Bundle (Make_Edition ... offline).
  #   OLD: extracted every build part into offline-bundle\ when it was missing, then robocopy offline-bundle\m2-repo -> .m2\repository
  $buildParts = @(@($main, $store) | ForEach-Object { Get-ChildItem -LiteralPath $_ -File -Force -Filter ("WebNine_Vault_*_{0}.zip" -f $Version) -ErrorAction SilentlyContinue } | Where-Object { $_.Name -match '_(Maven-Libs-\d+|Java-Runtime|Java-JDK|Build-Tools|Npm-Cache)_' })
  if ($script:WantBundle -and -not (Test-Path (Join-Path $Root 'offline-bundle\m2-repo'))) {
    $m = 0
    foreach ($zf in $buildParts) { $m += Extract-Matching $zf.FullName { param($name) if ($name.StartsWith('offline-bundle\')) { Join-Path $Root $name } } }
    if ($m) { Log ("offline build bundle put back on request: $m file(s) in offline-bundle\") }
  } elseif (-not (Online)) {
    $m2 = Join-Path $env:USERPROFILE '.m2\repository'; $m = 0
    foreach ($zf in @($buildParts | Where-Object { $_.Name -match '_Maven-Libs-\d+_' })) { $m += Extract-Matching $zf.FullName { param($name) if ($name.StartsWith('offline-bundle\m2-repo\')) { Join-Path $m2 $name.Substring('offline-bundle\m2-repo\'.Length) } } }
    if ($m) { Log ("offline: $m missing Maven librar(ies) put into the PC's Maven repository from the vault") }
  }
}


# ================================================================ V5.3.3.2: the owner's Google Drive folder (config\vault-drive.properties)
#   PULL  (any PC, online): newer vault parts are downloaded from the shared folder (read-only). With a Google API key (config\vault-remote.properties,
#         gdrive.apikey=...) through the Drive API with MD5 check; without a key through Google's public folder view - nothing to set up.
#   PUSH  (the owner's PC only, online): changed parts are uploaded into <folder>\Vault. Needs the owner's one-time Google sign-in; the sign-in token is
#         sealed with Windows DPAPI (only this Windows user on this PC can open it) - never in a client edition. A PC without the token never uploads.
function Read-Props($f) { $h = @{}; if (Test-Path $f) { Get-Content $f | ForEach-Object { if ($_ -match '^\s*([\w.]+)\s*=\s*(.*)$') { $h[$Matches[1]] = $Matches[2].Trim() } } }; return $h }
function Md5($f) { $h = [Security.Cryptography.MD5]::Create(); $s = [IO.File]::OpenRead($f); try { ([BitConverter]::ToString($h.ComputeHash($s)) -replace '-', '').ToLower() } finally { $s.Close() } }
function Drive-Get($url, $token) { $hd = @{}; if ($token) { $hd['Authorization'] = 'Bearer ' + $token }; return Invoke-RestMethod -Uri $url -Headers $hd -TimeoutSec 60 }
function Drive-List($folderId, $key, $token) {
  $items = @(); $page = ''
  do {
    $q = [uri]::EscapeDataString("'$folderId' in parents and trashed = false")
    $u = "https://www.googleapis.com/drive/v3/files?q=$q&fields=nextPageToken,files(id,name,md5Checksum,size,mimeType)&pageSize=1000" + $(if ($key) { "&key=$key" } else { '' }) + $(if ($page) { "&pageToken=$page" } else { '' })
    $r = Drive-Get $u $token; $items += @($r.files); $page = $r.nextPageToken
  } while ($page)
  return $items
}
# no API key: Google's public view of a shared folder lists names + file ids
function Drive-ListPublic($folderId) {
  # tolerant reading of Google's public folder view: every entry block holds a link (file/d/<id> or drive/folders/<id>) and a title
  $html = (Invoke-WebRequest -Uri "https://drive.google.com/embeddedfolderview?id=$folderId#list" -UseBasicParsing -TimeoutSec 60).Content
  $out = @()
  foreach ($blk in ($html -split 'class="flip-entry"') | Select-Object -Skip 1) {
    $l = [regex]::Match($blk, '/(file/d|drive/folders)/([\w-]{10,})'); if (-not $l.Success) { continue }
    $t = [regex]::Match($blk, 'flip-entry-title"?>\s*([^<]+)<'); if (-not $t.Success) { continue }
    $out += [pscustomobject]@{ id = $l.Groups[2].Value; name = [Net.WebUtility]::HtmlDecode($t.Groups[1].Value).Trim(); md5Checksum = ''
                               mimeType = $(if ($l.Groups[1].Value -eq 'drive/folders') { 'application/vnd.google-apps.folder' } else { '' }) }
  }
  if (-not $out.Count) { Log 'Drive: the public folder view gave no entries (Google may have changed it) - put a Google API key in config\vault-remote.properties' }
  return $out
}
function Drive-Pull {
  $cfg = Read-Props (Join-Path $Root 'config\vault-drive.properties'); $fid = $cfg['drive.folder.id']; if (-not $fid) { return }
  $key = (Read-Props (Join-Path $Root 'config\vault-remote.properties'))['gdrive.apikey']
  try {
    $top = $(if ($key) { Drive-List $fid $key $null } else { Drive-ListPublic $fid })
    $vf = $top | Where-Object { $_.name -eq $driveSub -and $_.mimeType -eq 'application/vnd.google-apps.folder' } | Select-Object -First 1
    if (-not $vf) { Log 'Drive: no Vault folder in the shared folder yet'; return }
    $files = $(if ($key) { Drive-List $vf.id $key $null } else { Drive-ListPublic $vf.id }) | Where-Object { $_.name -match '^WebNine_Vault_.*_' + $Version + '\.zip$' }
    $n = 0
    foreach ($f in $files) {
      $local = Join-Path $main $f.name
      if ((Test-Path $local) -and $f.md5Checksum -and ((Md5 $local) -eq $f.md5Checksum)) { continue }      # the same file
      if ((Test-Path $local) -and -not $f.md5Checksum) { continue }                                         # public view has no checksum: only missing parts are fetched
      $tmp = $local + '.new'
      $u = $(if ($key) { "https://www.googleapis.com/drive/v3/files/$($f.id)?alt=media&key=$key" } else { "https://drive.usercontent.google.com/download?id=$($f.id)&export=download&confirm=t" })
      try { Invoke-WebRequest -Uri $u -OutFile $tmp -UseBasicParsing -TimeoutSec 1800 } catch { Remove-Item $tmp -Force -ErrorAction SilentlyContinue; Log ('Drive: ' + $f.name + ' not downloaded'); continue }
      if ($f.md5Checksum -and ((Md5 $tmp) -ne $f.md5Checksum)) { Remove-Item $tmp -Force; Log ('Drive: ' + $f.name + ' checksum differs - not used'); continue }
      $part = ($f.name -replace '^WebNine_Vault_', '') -replace ('_' + $Version + '\.zip$'), ''
      InstallPart $tmp $part; $n++
    }
    if ($n) { Log "Drive: $n part(s) taken from the owner's Google Drive" }
  } catch { Log ('Drive pull skipped: ' + $_.Exception.Message) }
}

# ---- PUSH: the owner's sign-in, sealed with DPAPI ----
$tokenFile = Join-Path $appData 'gdrive-token.dpapi'
function Seal($text) { Add-Type -AssemblyName System.Security; [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($text), $null, 'CurrentUser')) }
function Unseal($b64) { Add-Type -AssemblyName System.Security; [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($b64), $null, 'CurrentUser')) }
function OAuth-Client { $f = Join-Path $Root 'config\vault-drive-oauth.json'; if (-not (Test-Path $f)) { return $null }; $c = Get-Content $f -Raw | ConvertFrom-Json; if (-not $c.client_id) { return $null }; return $c }
# one time, on the owner's PC: Edge opens Google's own sign-in page; the answer comes back to this PC only (127.0.0.1)
function Drive-SignIn {
  $c = OAuth-Client; if (-not $c) { Log 'Drive sign-in: config\vault-drive-oauth.json has no client_id yet (see docs\Drive_Vault_Setup.md)'; return }
  $port = Get-Random -Minimum 49200 -Maximum 49900; $redir = "http://127.0.0.1:$port/"
  $l = New-Object Net.HttpListener; $l.Prefixes.Add($redir); $l.Start()
  $scope = $(if ($c.scope) { $c.scope } else { 'https://www.googleapis.com/auth/drive' })
  $auth = 'https://accounts.google.com/o/oauth2/v2/auth?response_type=code&access_type=offline&prompt=consent&client_id=' + [uri]::EscapeDataString($c.client_id) + '&redirect_uri=' + [uri]::EscapeDataString($redir) + '&scope=' + [uri]::EscapeDataString($scope)
  Start-Process 'msedge' $auth
  $ctx = $null; $task = $l.GetContextAsync(); if ($task.Wait(300000)) { $ctx = $task.Result }
  if (-not $ctx) { $l.Stop(); Log 'Drive sign-in: no answer within 5 minutes'; return }
  $code = $ctx.Request.QueryString['code']
  $b = [Text.Encoding]::UTF8.GetBytes('<html><body style="font-family:sans-serif">WebNine Vault: Google Drive is connected. You can close this tab.</body></html>'); $ctx.Response.OutputStream.Write($b, 0, $b.Length); $ctx.Response.Close(); $l.Stop()
  if (-not $code) { Log 'Drive sign-in: cancelled'; return }
  $r = Invoke-RestMethod -Method Post -Uri 'https://oauth2.googleapis.com/token' -Body @{ code = $code; client_id = $c.client_id; client_secret = $c.client_secret; redirect_uri = $redir; grant_type = 'authorization_code' }
  if ($r.refresh_token) { Set-Content -Path $tokenFile -Value (Seal $r.refresh_token); Log 'Drive sign-in: done - the sign-in is sealed with Windows DPAPI on this PC' }
}
function Drive-AccessToken {
  if (-not (Test-Path $tokenFile)) { return $null }; $c = OAuth-Client; if (-not $c) { return $null }
  try { $rt = Unseal (Get-Content $tokenFile -Raw).Trim() } catch { Log 'Drive: the sealed sign-in belongs to another Windows user / PC - sign in again'; return $null }
  try { return (Invoke-RestMethod -Method Post -Uri 'https://oauth2.googleapis.com/token' -Body @{ refresh_token = $rt; client_id = $c.client_id; client_secret = $c.client_secret; grant_type = 'refresh_token' }).access_token }
  catch { Log 'Drive: the sign-in was refused (revoked or expired) - run the sign-in again'; return $null }
}
function Drive-Push {
  if ($gplace) { return }                                                         # Google Drive for desktop already syncs the folder - nothing to upload here
  $tok = Drive-AccessToken; if (-not $tok) { return }
  $cfg = Read-Props (Join-Path $Root 'config\vault-drive.properties'); $fid = $cfg['drive.folder.id']; if (-not $fid) { return }
  try {
    $vf = Drive-List $fid $null $tok | Where-Object { $_.name -eq $driveSub -and $_.mimeType -eq 'application/vnd.google-apps.folder' } | Select-Object -First 1
    if (-not $vf) {
      $vf = Invoke-RestMethod -Method Post -Uri 'https://www.googleapis.com/drive/v3/files?fields=id,name' -Headers @{ Authorization = "Bearer $tok" } -ContentType 'application/json' -Body (@{ name = $driveSub; mimeType = 'application/vnd.google-apps.folder'; parents = @($fid) } | ConvertTo-Json)
    }
    $there = @{}; Drive-List $vf.id $null $tok | ForEach-Object { $there[$_.name] = $_ }
    $n = 0
    foreach ($zf in Get-ChildItem -LiteralPath $main -File -Force | Where-Object { $_.Name -match '^WebNine_Vault_.*\.(zip|json)$' -and $_.Name -notlike '*_prev.zip' }) {
      $remote = $there[$zf.Name]
      if ($remote -and $remote.md5Checksum -eq (Md5 $zf.FullName)) { continue }
      $meta = $(if ($remote) { '{}' } else { (@{ name = $zf.Name; parents = @($vf.id) } | ConvertTo-Json) })
      $start = $(if ($remote) { "https://www.googleapis.com/upload/drive/v3/files/$($remote.id)?uploadType=resumable" } else { 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable' })
      $init = Invoke-WebRequest -Method $(if ($remote) { 'Patch' } else { 'Post' }) -Uri $start -Headers @{ Authorization = "Bearer $tok"; 'X-Upload-Content-Length' = "$($zf.Length)" } -ContentType 'application/json; charset=UTF-8' -Body $meta -UseBasicParsing
      $session = $init.Headers['Location']; if ($session -is [array]) { $session = $session[0] }
      Invoke-WebRequest -Method Put -Uri $session -InFile $zf.FullName -ContentType 'application/octet-stream' -UseBasicParsing -TimeoutSec 3600 | Out-Null
      $n++
    }
    if ($n) { Log "Drive: $n changed part(s) uploaded to the owner's Google Drive" }
  } catch { Log ('Drive upload stopped: ' + $_.Exception.Message) }
}

# ---------------------------------------------------------------- AUTO: what the build / Run_All / stop call by themselves
# V5.3.3.2 fix (owner, 3 Dec 2026 evening: "working code is not firing up"): the start and the build only do the CHEAP part - copies kept in step and OCR data /
#   fonts put back. Everything heavy (downloads, Maven, Edge models, Google Drive) runs ONLY when the PC is idle (Idle mode, Task Scheduler) - never beside a
#   starting application. The Edge models are left to the original V5.3 scripts (Vault_Language_Models / Restore_From_Vault), never touched twice at once.
function Auto-Vault {
  $mtx = New-Object Threading.Mutex($false, 'Global\WebNineVaultAuto')
  if (-not $mtx.WaitOne(0)) { return }
  try { Check-Vault; Restore-Vault -Quiet } finally { $mtx.ReleaseMutex(); $mtx.Dispose() }
}
function Idle-Vault {
  $mtx = New-Object Threading.Mutex($false, 'Global\WebNineVaultAuto')
  if (-not $mtx.WaitOne(0)) { Log 'another vault run is busy - this one ends'; return }
  try {
    Check-Vault
    if (Online) {
      Fill-Edge-Models                                                    # cheap when nothing changed (about 1 s) - every time
      $stamp = Join-Path $appData 'vault-full-refresh.txt'
      $last = $(if (Test-Path $stamp) { (Get-Item $stamp).LastWriteTime } else { [datetime]::MinValue })
      if ((Get-Date) -gt $last.AddHours(24)) {
        Log 'online: daily refresh of every vault part ...'
        Fill-Edge-Installer; Fill-OCR-Installer; Fill-Build
        Set-Content -Path $stamp -Value (Get-Date).ToString('s')
      }
      # V5.3.3.2: the owner's PC, first time: the OAuth client is set up but nobody signed in yet -> Google's sign-in page opens once a day until done
      if ((OAuth-Client) -and -not (Test-Path $tokenFile) -and -not $gplace) {
        $ask = Join-Path $appData 'gdrive-signin-asked.txt'
        if (-not (Test-Path $ask) -or (Get-Item $ask).LastWriteTime -lt (Get-Date).AddHours(-24)) { Set-Content $ask (Get-Date).ToString('s'); Drive-SignIn }
      }
      Drive-Pull                                                          # V5.3.3.2: newer parts from the owner's shared Drive folder
      Check-Vault
      Drive-Push                                                          # V5.3.3.2: the owner's PC only (sealed sign-in): changed parts up to Drive
    } else { Log 'offline: nothing to download - restoring what is missing from the vault' }
    Restore-Vault -Quiet
  } finally { $mtx.ReleaseMutex(); $mtx.Dispose() }
}

switch ($Mode) {
  'Fill'    { Fill-All }
  'Restore' { Restore-Vault }
  'Bundle'  { $script:WantBundle = $true; Restore-Vault -Quiet }      # V5.3.3.3: Make_Edition.bat <name> offline - the raw offline-bundle\ is unpacked from the store on demand
  'Auto'    { Auto-Vault }
  'Idle'    { Idle-Vault }
  'DriveSignIn' { Drive-SignIn }
  'DrivePull' { Drive-Pull; Check-Vault }
  'DrivePush' { Drive-Push }
  default   { Check-Vault }
}
exit 0
