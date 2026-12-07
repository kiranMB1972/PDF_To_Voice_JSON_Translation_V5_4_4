# ADMIN, run once on a PC with internet: downloads the Windows Java 21 runtime into bundled-runtimes\ (checksum-verified).
# Make_Edition.bat then copies it into every edition, so the client PC needs NO internet to start. Skip this and clients download Java themselves on first start.
param([string]$Root = (Split-Path -Parent $MyInvocation.MyCommand.Path))
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
$out = Join-Path $Root 'bundled-runtimes'; New-Item -ItemType Directory -Force -Path $out | Out-Null
$wc = New-Object System.Net.WebClient
$json = $wc.DownloadString('https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jre&os=windows')
$m = [regex]::Match($json, '"checksum"\s*:\s*"([0-9a-fA-F]{64})"[^{}]*?"link"\s*:\s*"([^"]+\.zip)"')
if (-not $m.Success) { Write-Host 'Could not read the Adoptium answer.'; exit 1 }
$zip = Join-Path $out 'temurin-21-jre-windows-x64.zip'
$wc.DownloadFile($m.Groups[2].Value, $zip)
$s = [System.Security.Cryptography.SHA256]::Create(); $fs = [IO.File]::OpenRead($zip)
try { $got = ([BitConverter]::ToString($s.ComputeHash($fs)) -replace '-', '').ToLower() } finally { $fs.Close() }
if ($got -ne $m.Groups[1].Value.ToLower()) { Remove-Item $zip; Write-Host 'Checksum mismatch - file deleted.'; exit 1 }
Write-Host "Saved $zip"
