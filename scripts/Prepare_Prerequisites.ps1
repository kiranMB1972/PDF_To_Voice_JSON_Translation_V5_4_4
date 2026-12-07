# V4.4.4.4.2 - Windows: makes sure Java 21 (and, if asked, Node.js + Maven) are present, updates Edge on a best-effort basis.
# Portable installs into %LOCALAPPDATA%\PdfVoiceAndGames\runtime (no administrator). Writes runtime\env.cmd for Application_run.bat. Never throws: a problem is logged and the launcher decides.
param([string]$Root = (Split-Path -Parent $MyInvocation.MyCommand.Path), [switch]$BuildTools, [switch]$Machine, [switch]$Docker)
$ErrorActionPreference = 'Continue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$base = $(if ($Machine) { Join-Path $env:ProgramData 'PdfVoiceAndGames' } else { Join-Path $env:LOCALAPPDATA 'PdfVoiceAndGames' })
$rt = Join-Path $base 'runtime'
New-Item -ItemType Directory -Force -Path $rt | Out-Null
$log = Join-Path $base 'prereq.log'
function Log($m) { $l = (Get-Date -Format 's') + ' ' + $m; Add-Content -Path $log -Value $l; Write-Host $m }

# ---- settings ----
$cfg = @{ 'java.required' = '21'; 'install.build-tools' = 'false'; 'node.version' = '20.18.0'; 'maven.version' = '3.9.9'; 'update.edge' = 'true' }
$pf = Join-Path $Root 'config\prerequisites.properties'
if (Test-Path $pf) { foreach ($line in Get-Content $pf) { if ($line -match '^\s*([^#=\s][^=]*?)\s*=\s*(.*?)\s*$') { $cfg[$Matches[1]] = $Matches[2] } } }
$cfg['install.docker'] = 'false'; $cfg['persist.path'] = 'true'
if (Test-Path $pf) { foreach ($line in Get-Content $pf) { if ($line -match '^\s*(install\.docker|persist\.path)\s*=\s*(.*?)\s*$') { $cfg[$Matches[1]] = $Matches[2] } } }
# ADMIN SETUP (Setup_Build_Environment.bat): everything the pom.xml needs, machine-wide. The pom.xml is the single source of the versions.
if ($BuildTools) { $cfg['install.build-tools'] = 'true' }
if ($Docker) { $cfg['install.docker'] = 'true' }
$pomf = Join-Path $Root 'pom.xml'
if (Test-Path $pomf) {
  $pt = Get-Content $pomf -Raw
  $x = [regex]::Match($pt, '<java.version>\s*(\d+)\s*</java.version>'); if ($x.Success) { $cfg['java.required'] = $x.Groups[1].Value }
  $x = [regex]::Match($pt, '<node.version>\s*v?([\d.]+)\s*</node.version>'); if ($x.Success) { $cfg['node.version'] = $x.Groups[1].Value }
}
$wrapf = Join-Path $Root '.mvn\wrapper\maven-wrapper.properties'
if (Test-Path $wrapf) { $x = [regex]::Match((Get-Content $wrapf -Raw), 'apache-maven/([\d.]+)/'); if ($x.Success) { $cfg['maven.version'] = $x.Groups[1].Value } }
$need = [int]$cfg['java.required']
$kind = $(if ($cfg['install.build-tools'] -eq 'true') { 'jdk' } else { 'jre' })      # building from source needs the JDK (javac), running needs only the JRE
# an OFFLINE BUNDLE (made by Make_Offline_Bundle.bat) may sit in the edition (offline\) or next to it (offline-bundle\)
$offDirs = @((Join-Path $Root 'offline'), (Join-Path $Root '..\offline-bundle'), (Join-Path $Root 'offline-bundle')) | Where-Object { Test-Path $_ }
function Off-File($sub, $pattern) { foreach ($d in $offDirs) { $f = Get-ChildItem -Path (Join-Path $d $sub) -Filter $pattern -ErrorAction SilentlyContinue | Select-Object -First 1; if ($f) { return $f.FullName } }; return $null }
function Has-Net() { try { [void][Net.Dns]::GetHostEntry('repo.maven.apache.org'); return $true } catch { return $false } }

function Download($url, $dest) {
  $wc = New-Object System.Net.WebClient
  try { $wc.DownloadFile($url, $dest); return $true } catch { Log ('Download failed: ' + $url + ' - ' + $_.Exception.Message); return $false } finally { $wc.Dispose() }
}
function Sha256($f) { $s = [System.Security.Cryptography.SHA256]::Create(); $fs = [IO.File]::OpenRead($f); try { ([BitConverter]::ToString($s.ComputeHash($fs)) -replace '-', '').ToLower() } finally { $fs.Close() } }
function Unzip($zip, $to) {
  try { Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($zip, $to) }
  catch { $sh = New-Object -ComObject Shell.Application; $sh.NameSpace($to).CopyHere($sh.NameSpace($zip).Items(), 16) }
}
function JavaMajor($exe) {
  try { $o = & $exe -version 2>&1 | Out-String; if ($o -match 'version "(\d+)(?:\.(\d+))?') { $m = [int]$Matches[1]; if ($m -eq 1 -and $Matches[2]) { $m = [int]$Matches[2] }; return $m } } catch {}
  return 0
}
function FirstDir($p) { Get-ChildItem -Directory $p | Select-Object -First 1 }

# ---- Java ----
$javaExe = $null
$cands = @()
if ($env:JAVA_HOME) { $cands += (Join-Path $env:JAVA_HOME 'bin\java.exe') }
$cands += (Join-Path $rt ($kind + '\bin\java.exe'))
$w = Get-Command java.exe -ErrorAction SilentlyContinue; if ($w) { $cands += $w.Source }
foreach ($c in $cands) { if ((Test-Path $c) -and ((JavaMajor $c) -ge $need) -and (($kind -ne 'jdk') -or (Test-Path (Join-Path (Split-Path $c -Parent) 'javac.exe')))) { $javaExe = $c; break } }
if (-not $javaExe) {                                           # an OFFLINE edition carries its own Java: runtimes\*windows*x64*.zip
  $bundledPath = Off-File $(if ($kind -eq 'jdk') { 'tools' } else { 'runtimes' }) ('*' + $kind + '*windows*x64*.zip')
  if (-not $bundledPath) { $b0 = Get-ChildItem -Path (Join-Path $Root 'runtimes') -Filter '*windows*x64*.zip' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($b0) { $bundledPath = $b0.FullName } }
  if ($bundledPath) {
    Log 'Installing the Java that came with this edition (no internet needed)...'
    $tmp = Join-Path $rt 'jre-tmp'; if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    Unzip $bundledPath $tmp
    $d = FirstDir $tmp
    if ($d) { $dst = Join-Path $rt $kind; if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }; Move-Item $d.FullName $dst }
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
    $c = Join-Path $rt ($kind + '\bin\java.exe'); if ((Test-Path $c) -and ((JavaMajor $c) -ge $need)) { $javaExe = $c }
  }
}
if (-not $javaExe) {
  Log "Java $need not found - downloading the free Temurin JRE (about 50 MB, one time)..."
  $api = "https://api.adoptium.net/v3/assets/latest/$need/hotspot?architecture=x64&image_type=$kind&os=windows"
  $wc = New-Object System.Net.WebClient
  try {
    $json = $wc.DownloadString($api)
    $m = [regex]::Match($json, '"checksum"\s*:\s*"([0-9a-fA-F]{64})"[^{}]*?"link"\s*:\s*"([^"]+\.zip)"')   # checksum and link of the SAME package object
    $sum = $m.Groups[1].Value; $link = $m.Groups[2].Value
    if ($link) {
      $zip = Join-Path $rt 'jre.zip'
      if ((Download $link $zip) -and ((-not $sum) -or ((Sha256 $zip) -eq $sum.ToLower()))) {
        $tmp = Join-Path $rt 'jre-tmp'; if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
        New-Item -ItemType Directory -Force -Path $tmp | Out-Null
        Unzip $zip $tmp
        $d = FirstDir $tmp
        if ($d) { $dst = Join-Path $rt $kind; if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }; Move-Item $d.FullName $dst }
        Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
      } else { Log 'The Java download was incomplete or did not match its checksum - it was NOT used.' }
      Remove-Item $zip -ErrorAction SilentlyContinue
    }
  } catch { Log ('Could not reach the Java download service: ' + $_.Exception.Message) } finally { $wc.Dispose() }
  $c = Join-Path $rt ($kind + '\bin\java.exe')
  if ((Test-Path $c) -and ((JavaMajor $c) -ge $need)) { $javaExe = $c }
}

# ---- the checklist: every tool is CHECKED FIRST and only installed when missing or too old ----
$sum = New-Object System.Collections.ArrayList
function Add-Row($name, $state, $note) { [void]$sum.Add(@($name, $state, $note)) }
$blocked = $false
function Ver($exe, $args1) { try { $o = & $exe $args1 2>&1 | Out-String; if ($o -match '(\d+)\.(\d+)(?:\.(\d+))?') { return [version]($Matches[1] + '.' + $Matches[2] + '.' + $(if ($Matches[3]) { $Matches[3] } else { '0' })) } } catch {}; return $null }
function Find-Exe($names) { foreach ($n in $names) { $c = Get-Command $n -ErrorAction SilentlyContinue | Select-Object -First 1; if ($c) { return $c.Source } }; return $null }

# Windows version
$osv = [Environment]::OSVersion.Version
if ($osv.Major -ge 10) { Add-Row 'Windows' 'OK' ("version " + $osv.ToString()) } else { Add-Row 'Windows' 'BLOCKED' 'Windows 10 or 11 is needed'; $blocked = $true }
# Java (resolved above)
if ($javaExe) { Add-Row 'Java 21+' 'OK' $javaExe } else { Add-Row 'Java 21+' 'BLOCKED' 'could not be installed (internet?)'; $blocked = $true }

# Node.js + npm and Maven: only when this edition rebuilds from source (install.build-tools=true); an existing install is used as it is
$extraPath = @()
if ($cfg['install.build-tools'] -eq 'true') {
  $node = Find-Exe @('node.exe'); $nv0 = $null; if ($node) { $nv0 = Ver $node '-v' }
  $want = [int](($cfg['node.version'] -split '\.')[0]); if ($want -lt 18) { $want = 18 }
  if ($nv0 -and $nv0.Major -ge $want -and (Find-Exe @('npm.cmd'))) { Add-Row 'Node.js + npm' 'OK' ("already installed " + $nv0) }
  else {
    $nv = $cfg['node.version']; $nd = Join-Path $rt "node-v$nv-win-x64"
    if (-not (Test-Path (Join-Path $nd 'node.exe'))) {
      $nzip = Off-File 'tools' 'node-v*-win-x64.zip'
      if ($nzip) { Log 'Installing Node.js from the offline bundle ...'; Unzip $nzip $rt; $got = Get-ChildItem -Directory $rt -Filter 'node-v*-win-x64' | Select-Object -First 1; if ($got) { $nd = $got.FullName } }
    }
    if (-not (Test-Path (Join-Path $nd 'node.exe'))) {
      Log "Downloading Node.js $nv ..."
      $zip = Join-Path $rt 'node.zip'; $u = "https://nodejs.org/dist/v$nv/node-v$nv-win-x64.zip"
      $wc = New-Object System.Net.WebClient
      try { $sums = $wc.DownloadString("https://nodejs.org/dist/v$nv/SHASUMS256.txt") } catch { $sums = '' } finally { $wc.Dispose() }
      $wantsum = [regex]::Match($sums, "([0-9a-f]{64})\s+node-v$nv-win-x64\.zip").Groups[1].Value
      if ((Download $u $zip) -and $wantsum -and ((Sha256 $zip) -eq $wantsum)) { Unzip $zip $rt } else { Log 'Node.js was not installed (download or checksum problem).' }
      Remove-Item $zip -ErrorAction SilentlyContinue
    }
    if (Test-Path (Join-Path $nd 'node.exe')) { $extraPath += $nd; Add-Row 'Node.js + npm' 'INSTALLED' $nd } else { Add-Row 'Node.js + npm' 'MISSING' 'needed only to rebuild from source'; }
  }
  $mvn = Find-Exe @('mvn.cmd'); $mv0 = $null; if ($mvn) { $mv0 = Ver $mvn '-v' }
  if ($mv0 -and $mv0 -ge [version]'3.6.3') { Add-Row 'Maven' 'OK' ("already installed " + $mv0) }
  else {
    $mv = $cfg['maven.version']; $md = Join-Path $rt "apache-maven-$mv"
    if (-not (Test-Path (Join-Path $md 'bin\mvn.cmd'))) {
      $mzip = Off-File 'tools' 'apache-maven-*-bin.zip'
      if ($mzip) { Log 'Installing Maven from the offline bundle ...'; Unzip $mzip $rt; $got = Get-ChildItem -Directory $rt -Filter 'apache-maven-*' | Select-Object -First 1; if ($got) { $md = $got.FullName } }
    }
    if (-not (Test-Path (Join-Path $md 'bin\mvn.cmd'))) {
      Log "Downloading Maven $mv ..."
      $zip = Join-Path $rt 'maven.zip'; $u = "https://archive.apache.org/dist/maven/maven-3/$mv/binaries/apache-maven-$mv-bin.zip"
      $wc = New-Object System.Net.WebClient
      try { $s512 = $wc.DownloadString($u + '.sha512') } catch { $s512 = '' } finally { $wc.Dispose() }
      $want512 = [regex]::Match($s512, '([0-9a-f]{128})').Groups[1].Value
      $ok = Download $u $zip
      if ($ok -and $want512) {
        $h = [System.Security.Cryptography.SHA512]::Create(); $fs = [IO.File]::OpenRead($zip)
        try { $got = ([BitConverter]::ToString($h.ComputeHash($fs)) -replace '-', '').ToLower() } finally { $fs.Close() }
        if ($got -eq $want512) { Unzip $zip $rt } else { Log 'Maven checksum did not match - not installed.' }
      } else { Log 'Maven was not installed (download problem).' }
      Remove-Item $zip -ErrorAction SilentlyContinue
    }
    if (Test-Path $md) { $extraPath += (Join-Path $md 'bin'); Add-Row 'Maven' 'INSTALLED' $md } else { Add-Row 'Maven' 'MISSING' 'needed only to rebuild from source' }
  }
} else { Add-Row 'Node.js / npm / Maven' 'SKIPPED' 'not needed to run this edition' }

# Docker: detected first. Docker Desktop is installed ONLY when config\prerequisites.properties says install.docker=true (it asks Windows for administrator permission once, needs WSL2/virtualization, may need a restart).
$dk = Find-Exe @('docker.exe')
if (-not $dk) { $dk = @("$env:ProgramFiles\Docker\Docker\resources\bin\docker.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1 }
if ($dk) { Add-Row 'Docker' 'OK' 'already installed - not touched' }
elseif ($cfg['install.docker'] -eq 'true') {
  $inst = Off-File 'docker' '*.exe'
  if (-not $inst -and (Has-Net)) { $inst = Join-Path $rt 'DockerDesktopInstaller.exe'; Log 'Downloading Docker Desktop (about 600 MB) ...'; if (-not (Download 'https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe' $inst)) { $inst = $null } }
  if ($inst) {
    Log 'Installing Docker Desktop - Windows will ask for administrator permission once ...'
    try { $pr = Start-Process -FilePath $inst -ArgumentList 'install --quiet --accept-license --backend=wsl-2' -Verb RunAs -Wait -PassThru
          if ($pr.ExitCode -eq 0) { Add-Row 'Docker' 'INSTALLED' 'restart Windows if Docker asks, then start again' } else { Add-Row 'Docker' 'WARN' ('installer finished with code ' + $pr.ExitCode + ' - see ' + $log) } }
    catch { Add-Row 'Docker' 'WARN' 'permission was not given - Docker skipped (the edition does not need it)' }
  } else { Add-Row 'Docker' 'WARN' 'installer not available (no internet, no offline bundle) - skipped' }
} else { Add-Row 'Docker' 'SKIPPED' 'not needed - this edition runs without Docker' }


# Tesseract OCR: reads scanned pages and the text inside pictures. Looked for first (PATH, the usual folders); installed only when missing and install.ocr is not false.
function Find-Tess() {
  $c = Find-Exe @('tesseract.exe'); if ($c) { return $c }
  foreach ($p in @((Join-Path $rt 'tesseract\tesseract.exe'), "$env:ProgramFiles\Tesseract-OCR\tesseract.exe", "${env:ProgramFiles(x86)}\Tesseract-OCR\tesseract.exe", "$env:LOCALAPPDATA\Programs\Tesseract-OCR\tesseract.exe")) { if ($p -and (Test-Path $p)) { return $p } }
  return $null
}
$tessPrefix = $null
if ($cfg['install.ocr'] -ne 'false') {
  $ts = Find-Tess
  if (-not $ts) {
    $inst = Off-File 'tesseract' '*.exe'
    $url = $cfg['ocr.installer.url']; if (-not $url) { $url = 'https://github.com/tesseract-ocr/tesseract/releases/download/5.5.0/tesseract-ocr-w64-setup-5.5.0.20241111.exe' }
    if (-not $inst -and (Has-Net)) { $inst = Join-Path $rt 'tesseract-setup.exe'; Log 'Downloading Tesseract OCR (about 50 MB) ...'; if (-not (Download $url $inst)) { $inst = $null } }
    if ($inst) {
      Log 'Installing Tesseract OCR (silent) ...'
      try {
        $pr = $null
        $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        if ($isAdmin) { $pr = Start-Process -FilePath $inst -ArgumentList '/S' -Wait -PassThru }
        else {
          # V5.4.4 (owner: no administrator prompt): the installer is run AS THE USER into our own runtime folder (RunAsInvoker = never ask for elevation); Find-Tess already looks there.
          # OLD V5.4.3: Start-Process -FilePath $inst -ArgumentList '/S' -Verb RunAs -Wait -PassThru
          $env:__COMPAT_LAYER = 'RunAsInvoker'
          try { $pr = Start-Process -FilePath $inst -ArgumentList @('/S', ('/D=' + (Join-Path $rt 'tesseract'))) -Wait -PassThru } finally { Remove-Item Env:\__COMPAT_LAYER -ErrorAction SilentlyContinue }
        }
        if ($pr -and $pr.ExitCode -ne 0) { Log ('Tesseract installer finished with code ' + $pr.ExitCode) }
      } catch { Log ('Tesseract install: ' + $_.Exception.Message) }
      $ts = Find-Tess
    }
  }
  if ($ts) {
    # language data goes to a folder of our own (no administrator needed to add a language later); the installer's own eng / osd files are copied in
    $td = Join-Path $rt 'tessdata'; New-Item -ItemType Directory -Force -Path $td | Out-Null
    $own = Join-Path (Split-Path $ts -Parent) 'tessdata'
    if (Test-Path $own) { Get-ChildItem -Path $own -Filter '*.traineddata' -ErrorAction SilentlyContinue | ForEach-Object { $d = Join-Path $td $_.Name; if (-not (Test-Path $d)) { Copy-Item $_.FullName $d -ErrorAction SilentlyContinue } } }
    $dataUrl = $cfg['ocr.data.url']; if (-not $dataUrl) { $dataUrl = 'https://github.com/tesseract-ocr/tessdata_fast/raw/main' }
    $langs = 'eng,kan,tam,tel,mal,hin,mar,urd'; if ($cfg['ocr.languages']) { $langs = $cfg['ocr.languages'] }
    $got = @(); $miss = @()
    foreach ($l in ($langs -split '\s*,\s*' | Where-Object { $_ })) {
      $f = Join-Path $td ($l + '.traineddata')
      if (-not (Test-Path $f)) {
        $o = Off-File 'tessdata' ($l + '.traineddata'); if ($o) { Copy-Item $o $f -ErrorAction SilentlyContinue }
        elseif (Has-Net) { if (-not (Download ($dataUrl.TrimEnd('/') + '/' + $l + '.traineddata') $f)) { Remove-Item $f -ErrorAction SilentlyContinue } }
      }
      if ((Test-Path $f) -and ((Get-Item $f).Length -gt 1000)) { $got += $l } else { $miss += $l; Remove-Item $f -ErrorAction SilentlyContinue }
    }
    $tessPrefix = $td
    $extraPath += (Split-Path $ts -Parent)
    if ($miss.Count -eq 0) { Add-Row 'Tesseract OCR' 'OK' ('ready: ' + ($got -join ', ')) } else { Add-Row 'Tesseract OCR' 'WARN' ('installed, but no data for: ' + ($miss -join ', ') + ' (internet needed once)') }
  } else { Add-Row 'Tesseract OCR' 'WARN' 'not installed - scanned pages cannot be read by picture (needs internet once - no administrator is needed)' }
} else { Add-Row 'Tesseract OCR' 'SKIPPED' 'install.ocr=false' }

# Microsoft Edge: must exist and be recent (the application uses Edge only, an old Edge is refused)
function Edge-Version() {
  foreach ($k in @('HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{56EB18F8-B008-4CBD-B6D2-8C97FE7E9062}', 'HKCU:\Software\Microsoft\Edge\BLBeacon', 'HKLM:\SOFTWARE\Microsoft\Edge\BLBeacon')) {
    try { $v = (Get-ItemProperty -Path $k -ErrorAction Stop); $x = $(if ($v.pv) { $v.pv } else { $v.version }); if ($x) { return [version]$x } } catch {}
  }
  $e = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($e) { try { return [version](Get-Item $e).VersionInfo.ProductVersion } catch {} }
  return $null
}
function Ask-EdgeUpdate() {
  $eu = @("${env:ProgramFiles(x86)}\Microsoft\EdgeUpdate\MicrosoftEdgeUpdate.exe", "$env:ProgramFiles\Microsoft\EdgeUpdate\MicrosoftEdgeUpdate.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($eu) { try { Start-Process -FilePath $eu -ArgumentList '/ua /installsource scheduler' -WindowStyle Hidden; return $true } catch {} }
  return $false
}
$minEdge = 143; try { $minEdge = [int]$cfg['edge.min.version'] } catch {}
$ev = Edge-Version
if (-not $ev) { Add-Row 'Microsoft Edge' 'BLOCKED' 'not found - install it from https://www.microsoft.com/edge'; $blocked = $true }
elseif ($ev.Major -ge $minEdge) {
  Add-Row 'Microsoft Edge' 'OK' ("version " + $ev + " (up to date enough; no update needed)")
  if ($cfg['update.edge'] -eq 'true') {                                   # keep it fresh in the background, at most once a week
    $stamp = Join-Path $rt 'edge-update.stamp'; $due = $true
    if (Test-Path $stamp) { if (((Get-Date) - (Get-Item $stamp).LastWriteTime).TotalDays -lt 7) { $due = $false } }
    if ($due) { Set-Content -Path $stamp -Value (Get-Date -Format 's'); [void](Ask-EdgeUpdate) }
  }
} else {
  Log ("Microsoft Edge " + $ev + " is too old (need " + $minEdge + " or newer) - asking Edge to update itself...")
  [void](Ask-EdgeUpdate)
  for ($i = 0; $i -lt 24; $i++) { Start-Sleep -Seconds 5; $ev = Edge-Version; if ($ev -and $ev.Major -ge $minEdge) { break } }
  if ($ev -and $ev.Major -ge $minEdge) { Add-Row 'Microsoft Edge' 'UPDATED' ("now " + $ev) }
  else { Add-Row 'Microsoft Edge' 'BLOCKED' ("version " + $ev + " is too old. Open Edge > Settings > About Microsoft Edge, let it update, restart Edge, then start this again."); $blocked = $true }
}

# Make Node/npm/Maven/Java reachable from ANY new command window (user PATH, no administrator), and let Maven/npm use the offline bundle when there is no internet
function Persist-Path($dirs) {
  if ($cfg['persist.path'] -ne 'true') { return }
  $scope = $(if ($Machine) { 'Machine' } else { 'User' })
  try { $cur = [Environment]::GetEnvironmentVariable('Path', $scope); $parts = @(); if ($cur) { $parts = $cur -split ';' | Where-Object { $_ } }
        $changed = $false; foreach ($d in $dirs) { if ($d -and ($parts -notcontains $d)) { $parts = @($d) + $parts; $changed = $true } }
        if ($changed) { [Environment]::SetEnvironmentVariable('Path', ($parts -join ';'), $scope); Log ('Added to the ' + $scope + ' PATH: ' + ($dirs -join ', ')) } } catch { Log 'Could not update PATH.' }
}
$mavenArgs = ''
if ($cfg['install.build-tools'] -eq 'true') {
  if ($Machine -and $javaExe) { try { $jh = Split-Path (Split-Path $javaExe -Parent) -Parent; [Environment]::SetEnvironmentVariable('JAVA_HOME', $jh, 'Machine'); $env:JAVA_HOME = $jh; Add-Row 'JAVA_HOME' 'SET' $jh } catch { Add-Row 'JAVA_HOME' 'WARN' 'could not be set' } }
  $mh = $extraPath | Where-Object { $_ -like '*apache-maven*' } | ForEach-Object { Split-Path $_ -Parent } | Select-Object -First 1
  if ($Machine -and $mh) { try { [Environment]::SetEnvironmentVariable('MAVEN_HOME', $mh, 'Machine'); Add-Row 'MAVEN_HOME' 'SET' $mh } catch {} }
  Persist-Path $extraPath
  $offRepo = $null; $offNpm = $null
  foreach ($d in $offDirs) { if (-not $offRepo -and (Test-Path (Join-Path $d 'm2-repo'))) { $offRepo = Join-Path $d 'm2-repo' }; if (-not $offNpm -and (Test-Path (Join-Path $d 'npm-cache'))) { $offNpm = Join-Path $d 'npm-cache' } }
  if (-not (Has-Net)) {
    if ($offRepo) { $mavenArgs = '-o -Dmaven.repo.local="' + $offRepo + '"'; Add-Row 'Maven libraries' 'OFFLINE' 'using the offline bundle (no internet)' } else { Add-Row 'Maven libraries' 'WARN' 'no internet and no offline bundle - rebuilding from source will fail' }
    if ($offNpm) { $env:npm_config_cache = $offNpm; $env:npm_config_prefer_offline = 'true'; Add-Row 'npm packages' 'OFFLINE' 'using the offline npm cache' }
  }
}
# Disk, write access, ports
try { $drv = (Get-Item $rt).PSDrive; if ($drv -and $drv.Free -lt 1GB) { Add-Row 'Disk space' 'WARN' 'less than 1 GB free' } else { Add-Row 'Disk space' 'OK' 'enough' } } catch {}
try { $t = Join-Path $Root '.write-test'; Set-Content -Path $t -Value 'x'; Remove-Item $t; Add-Row 'Folder writable' 'OK' $Root } catch { Add-Row 'Folder writable' 'BLOCKED' 'move the edition to a normal folder such as Documents (not a CD, Program Files or a protected folder)'; $blocked = $true }
foreach ($port in 8089, 8095, 8096, 8097) {
  $busy = $false; try { $l = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $port); $l.Start(); $l.Stop() } catch { $busy = $true }
  if ($busy) { Add-Row ("Port " + $port) 'WARN' 'already in use (fine if this application is already running)' }
}

Write-Host ''
Write-Host '  PC check'
Write-Host '  --------'
foreach ($r in $sum) { Write-Host ('  {0,-24} {1,-10} {2}' -f $r[0], $r[1], $r[2]); Add-Content -Path $log -Value ('CHECK ' + $r[0] + ' ' + $r[1] + ' ' + $r[2]) }
Write-Host ''

# ---- hand over to the launcher ----
$env1 = Join-Path $rt 'env.cmd'
$lines = @('@echo off')
if ($javaExe) { $lines += ('set "JAVA_EXE=' + $javaExe + '"') } else { $lines += 'set "JAVA_EXE="' }
if ($extraPath.Count -gt 0) { $lines += ('set "PATH=' + ($extraPath -join ';') + ';%PATH%"') }
if ($mavenArgs) { $lines += ('set "MAVEN_ARGS=' + $mavenArgs + '"') }
if ($tessPrefix) { $lines += ('set "TESSDATA_PREFIX=' + $tessPrefix + '"') }
if ($env:npm_config_cache) { $lines += ('set "npm_config_cache=' + $env:npm_config_cache + '"'); $lines += 'set "npm_config_prefer_offline=true"' }
Set-Content -Path $env1 -Value $lines -Encoding ASCII
if ($blocked) { Log 'Something above is BLOCKED - fix it and start again.'; exit 1 } else { exit 0 }
