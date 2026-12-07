# Zips Edge's translation language packs (EdgeTranslateKitLanguagePack) and lists the language pairs inside.
param([string]$Extra = "")
$ErrorActionPreference = 'SilentlyContinue'
$here = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)   # the main folder (this file sits in scripts\)
$out  = Join-Path $here 'SouthIndianLanguages_Spanish_French.ZIP'
$roots = @(
  $here, (Split-Path -Parent $here),
  "$env:LOCALAPPDATA\PdfVoiceAndGames", "$env:ProgramData\PdfVoiceAndGames",
  "$env:LOCALAPPDATA\Microsoft\Edge\User Data",
  'C:\WebNine\Kiran\W9documents\myJava\School_COLLEGE\EDGE_PROFILE'
)
if ($Extra) { $roots += $Extra }
$roots = $roots | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique
$found = @()
foreach ($r in $roots) {
  $found += Get-ChildItem $r -Directory -Recurse -Force -Depth 6 -Filter 'EdgeTranslateKitLanguagePack'
}
$cand = foreach ($f in ($found | Sort-Object FullName -Unique)) {
  $pairs = @(Get-ChildItem $f.FullName -Directory -Force | ForEach-Object Name)
  $s = (Get-ChildItem $f.FullName -Recurse -File -Force | Measure-Object Length -Sum).Sum
  [pscustomobject]@{ Path=$f.FullName; MB=[math]::Round($s/1MB,1); Pairs=$pairs; Count=$pairs.Count }
}
if (-not $cand) { Write-Host "No EdgeTranslateKitLanguagePack folder found."; exit 1 }
Write-Host "Found:"
$cand | ForEach-Object { Write-Host ("  {0} packs, {1} MB  {2}`n     -> {3}" -f $_.Count,$_.MB,$_.Path,($_.Pairs -join ', ')) }
$best = $cand | Sort-Object Count,MB -Descending | Select-Object -First 1
if (Test-Path $out) { Remove-Item $out -Force }
$tmp = Join-Path $env:TEMP ('tk_' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
robocopy $best.Path (Join-Path $tmp 'EdgeTranslateKitLanguagePack') /E /R:1 /W:1 /NFL /NDL /NJH /NJS /XF LOCK lockfile | Out-Null
("Packed from: " + $best.Path + "`r`nLanguage pairs: " + ($best.Pairs -join ', ')) | Out-File (Join-Path $tmp 'SOURCES.txt') -Encoding utf8
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($tmp, $out, 'Optimal', $false)
Remove-Item $tmp -Recurse -Force
Write-Host ("`nCreated: {0}  ({1:N1} MB)" -f $out, ((Get-Item $out).Length/1MB))
Write-Host ("Packed {0} language pair(s): {1}" -f $best.Count, ($best.Pairs -join ', '))
Write-Host "Note: Edge shares packs between languages, so fewer pair names than languages is normal."
Write-Host "Check each language shows a tick in the app, then upload this ZIP."
