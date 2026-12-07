# ADMIN (Windows, with internet): builds offline-bundle\ - everything a client PC could be missing, as archives, for "just in case" offline operation.
#   Make_Offline_Bundle.bat                 -> Java 21 JRE + JDK, Maven, Node.js (versions READ FROM pom.xml / maven wrapper), curl note, every Maven dependency of the 4 poms, the npm cache
#   Make_Offline_Bundle.bat -WithDocker     -> also the Docker Desktop installer (about 600 MB; optional, see README note on its licence)
#   Make_Offline_Bundle.bat -Verify         -> afterwards compiles each module OFFLINE from the bundle to prove it is complete
param([string]$Root = (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)), [switch]$WithDocker, [switch]$Verify)
$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$out = Join-Path $Root 'offline-bundle'
foreach ($d in 'tools', 'runtimes', 'm2-repo', 'npm-cache', 'docker') { New-Item -ItemType Directory -Force -Path (Join-Path $out $d) | Out-Null }
$work = Join-Path $out '.work'; New-Item -ItemType Directory -Force -Path $work | Out-Null
$manifest = @()
function Say($m) { Write-Host ('[bundle] ' + $m) }
function Sha($f, $algo) { $h = [System.Security.Cryptography.HashAlgorithm]::Create($algo); $fs = [IO.File]::OpenRead($f); try { ([BitConverter]::ToString($h.ComputeHash($fs)) -replace '-', '').ToLower() } finally { $fs.Close() } }
function Get-Text($u) { $wc = New-Object System.Net.WebClient; try { $wc.DownloadString($u) } finally { $wc.Dispose() } }
function Get-File($u, $dest) { if (Test-Path $dest) { Say ('already there: ' + (Split-Path $dest -Leaf)); return }; $wc = New-Object System.Net.WebClient; try { $wc.DownloadFile($u, $dest) } finally { $wc.Dispose() } }
function Unzip($zip, $to) { Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($zip, $to) }

# ---- versions come from the project itself, not from this script ----
$pom = Get-Content (Join-Path $Root 'pom.xml') -Raw
$java = [regex]::Match($pom, '<java.version>\s*(\d+)\s*</java.version>').Groups[1].Value; if (-not $java) { $java = '21' }
$node = [regex]::Match($pom, '<node.version>\s*v?([\d.]+)\s*</node.version>').Groups[1].Value; if (-not $node) { $node = '20.18.0' }
$wrap = Join-Path $Root '.mvn\wrapper\maven-wrapper.properties'; $mvn = '3.9.9'
if (Test-Path $wrap) { $m = [regex]::Match((Get-Content $wrap -Raw), 'apache-maven/([\d.]+)/'); if ($m.Success) { $mvn = $m.Groups[1].Value } }
Say "from pom.xml: Java $java, Node.js $node, Maven $mvn"

# ---- Java: JRE (client runtime) and JDK (to build) ----
foreach ($kind in 'jre', 'jdk') {
  $json = Get-Text "https://api.adoptium.net/v3/assets/latest/$java/hotspot?architecture=x64&image_type=$kind&os=windows"
  $m = [regex]::Match($json, '"checksum"\s*:\s*"([0-9a-fA-F]{64})"[^{}]*?"link"\s*:\s*"([^"]+\.zip)"')
  if (-not $m.Success) { throw "Could not read the Adoptium answer for $kind" }
  $dir = $(if ($kind -eq 'jre') { 'runtimes' } else { 'tools' })
  $f = Join-Path $out ("$dir\temurin-$java-$kind-windows-x64.zip"); Say "Java $kind ..."; Get-File $m.Groups[2].Value $f
  if ((Sha $f 'SHA256') -ne $m.Groups[1].Value.ToLower()) { Remove-Item $f; throw "$kind checksum mismatch" }
  $manifest += [pscustomobject]@{ file = "$dir/" + (Split-Path $f -Leaf); sha256 = (Sha $f 'SHA256') }
}
# the Make_Edition step copies bundled-runtimes\*.zip into every edition
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'bundled-runtimes') | Out-Null
Copy-Item (Join-Path $out "runtimes\temurin-$java-jre-windows-x64.zip") (Join-Path $Root 'bundled-runtimes') -Force

# ---- Node.js (with npm) ----
$nz = Join-Path $out "tools\node-v$node-win-x64.zip"; Say "Node.js $node ..."
$sums = Get-Text "https://nodejs.org/dist/v$node/SHASUMS256.txt"
Get-File "https://nodejs.org/dist/v$node/node-v$node-win-x64.zip" $nz
$want = [regex]::Match($sums, "([0-9a-f]{64})\s+node-v$node-win-x64\.zip").Groups[1].Value
if ((Sha $nz 'SHA256') -ne $want) { Remove-Item $nz; throw 'Node.js checksum mismatch' }
$manifest += [pscustomobject]@{ file = 'tools/' + (Split-Path $nz -Leaf); sha256 = $want }

# ---- Maven ----
$mz = Join-Path $out "tools\apache-maven-$mvn-bin.zip"; Say "Maven $mvn ..."
$mu = "https://archive.apache.org/dist/maven/maven-3/$mvn/binaries/apache-maven-$mvn-bin.zip"
Get-File $mu $mz
$want = [regex]::Match((Get-Text ($mu + '.sha512')), '([0-9a-f]{128})').Groups[1].Value
if ((Sha $mz 'SHA512') -ne $want) { Remove-Item $mz; throw 'Maven checksum mismatch' }
$manifest += [pscustomobject]@{ file = 'tools/' + (Split-Path $mz -Leaf); sha512 = $want }

# ---- curl: Windows 10 (1803+) and 11 already contain C:\Windows\System32\curl.exe; nothing to bundle ----
$manifest += [pscustomobject]@{ file = '(curl)'; note = 'built into Windows 10 1803+ and Windows 11' }

# ---- Docker Desktop installer (optional) ----
if ($WithDocker) {
  $df = Join-Path $out 'docker\Docker Desktop Installer.exe'; Say 'Docker Desktop installer (large) ...'
  Get-File 'https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe' $df
  $manifest += [pscustomobject]@{ file = 'docker/Docker Desktop Installer.exe'; sha256 = (Sha $df 'SHA256') }
}

# ---- every Maven dependency of the 4 poms + plugins (including the npm profile's frontend plugin), into m2-repo ----
Say 'unpacking Java + Maven to fill the offline Maven repository ...'
$jdkDir = Join-Path $work 'jdk'; $mvnDir = Join-Path $work 'maven'
if (-not (Test-Path $jdkDir)) { Unzip (Join-Path $out "tools\temurin-$java-jdk-windows-x64.zip") $jdkDir }
if (-not (Test-Path $mvnDir)) { Unzip $mz $mvnDir }
$env:JAVA_HOME = (Get-ChildItem -Directory $jdkDir | Select-Object -First 1).FullName
$mvnCmd = Join-Path (Get-ChildItem -Directory $mvnDir | Select-Object -First 1).FullName 'bin\mvn.cmd'
$repo = Join-Path $out 'm2-repo'
foreach ($mod in '.', 'games-service', 'coastal-language-service', 'language-service', 'EditionStudio') {
  $pf = Join-Path $Root (Join-Path $mod 'pom.xml'); if (-not (Test-Path $pf)) { continue }
  Say ('Maven dependencies of ' + $mod + ' ...')
  & $mvnCmd -B -q -f $pf "-Dmaven.repo.local=$repo" -Pnpm dependency:go-offline
  if ($LASTEXITCODE -ne 0) { & $mvnCmd -B -q -f $pf "-Dmaven.repo.local=$repo" dependency:go-offline }
  if ($LASTEXITCODE -ne 0) { Say ('WARNING: ' + $mod + ' could not be completed - see the Maven message above.') }
}

# ---- npm cache (packages of package.json and workbench\package.json) ----
Say 'filling the npm cache ...'
$nd = Join-Path $work 'node'; if (-not (Test-Path $nd)) { Unzip $nz $nd }
$nodeHome = (Get-ChildItem -Directory $nd | Select-Object -First 1).FullName
$env:PATH = $nodeHome + ';' + $env:PATH
foreach ($pj in $Root, (Join-Path $Root 'workbench')) {
  if (Test-Path (Join-Path $pj 'package.json')) { Push-Location $pj; try { & (Join-Path $nodeHome 'npm.cmd') install --ignore-scripts --no-audit --no-fund "--cache=$(Join-Path $out 'npm-cache')" } finally { Pop-Location } }
}

# ---- optional proof: build every module OFFLINE from the bundle ----
if ($Verify) {
  foreach ($mod in '.', 'games-service', 'coastal-language-service', 'language-service', 'EditionStudio') {
    $pf = Join-Path $Root (Join-Path $mod 'pom.xml'); if (-not (Test-Path $pf)) { continue }
    Say ('verify OFFLINE: ' + $mod); & $mvnCmd -B -q -o -f $pf "-Dmaven.repo.local=$repo" -DskipTests package
    if ($LASTEXITCODE -ne 0) { throw ('The offline bundle is NOT complete for ' + $mod) }
  }
  Say 'Verified: all modules build offline from this bundle.'
}

$manifest | ConvertTo-Json | Set-Content -Path (Join-Path $out 'manifest.json') -Encoding UTF8
Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
Say ('DONE. Keep the folder ' + $out + ' on a pendrive or share. Client PCs and the Robot find it automatically (next to the edition, or in the edition\offline folder).')
