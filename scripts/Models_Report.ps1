# V5.1.0 - lists Edge's translation language packs (EdgeTranslateKitLanguagePack) with sizes. Read-only: never changes a file.
param([string]$ProfileDir = "")
$ErrorActionPreference = 'SilentlyContinue'
if (-not $ProfileDir) { $ProfileDir = "$env:LOCALAPPDATA\PdfVoiceAndGames\edge-profile" }
$roots = @($ProfileDir, 'C:\WebNine\Kiran\W9documents\myJava\School_COLLEGE\EDGE_PROFILE\edge-profile') | Select-Object -Unique
Write-Host ("==== Edge language packs  -  {0} ====" -f (Get-Date -Format 'dd/MM/yyyy HH:mm:ss')) -ForegroundColor Yellow
Write-Host "The app's 11 languages (kn ta te ml ur hi mr es fr ar fa) are served by these shared Edge packs." -ForegroundColor Gray
foreach ($r in $roots) {
  $kit = Join-Path $r 'EdgeTranslateKitLanguagePack'
  Write-Host ""
  if ($r -eq $ProfileDir) { Write-Host "LIVE profile (used by the 8089 window):" -ForegroundColor Cyan } else { Write-Host "Extra copy (read only):" -ForegroundColor Cyan }
  Write-Host "  $kit"
  if (-not (Test-Path $kit)) { Write-Host "  -> not there yet (Edge downloads a pack the first time a language is used)" -ForegroundColor DarkYellow; continue }
  $total = 0; $n = 0
  foreach ($d in (Get-ChildItem $kit -Directory -Force | Sort-Object Name)) {
    $files = Get-ChildItem $d.FullName -Recurse -File -Force
    $s = ($files | Measure-Object Length -Sum).Sum; $total += $s; $n++
    $ver = (Get-ChildItem $d.FullName -Directory | Select-Object -First 1).Name
    $newest = ($files | Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
    Write-Host ("  {0,-10} {1,8:N1} MB   version {2}   {3} files   saved {4:dd/MM/yyyy HH:mm}" -f $d.Name, ($s/1MB), $ver, @($files).Count, $newest)
  }
  Write-Host ("  {0} pack(s), {1:N1} MB in total" -f $n, ($total/1MB)) -ForegroundColor Green
}
$drive = (Get-Item $ProfileDir -ErrorAction SilentlyContinue)
$letter = if ($ProfileDir.Length -ge 2) { $ProfileDir.Substring(0,2) } else { 'C:' }
$free = (Get-PSDrive ($letter.TrimEnd(':'))).Free
Write-Host ""
if ($free -ne $null) {
  $gb = [math]::Round($free/1GB,1)
  if ($gb -lt 3) { Write-Host ("DISK ALMOST FULL: only {0} GB free on {1} - Edge cannot save language packs. Free some space." -f $gb,$letter) -ForegroundColor Red }
  else { Write-Host ("Free space on {0}: {1} GB" -f $letter,$gb) -ForegroundColor Gray }
}
Write-Host "How each pack performs (status / version): type edge://components in the app window's address bar (V5.2.2: no extra window is opened any more)."
Write-Host "This list refreshes every minute. Close this window any time - the application is not affected." -ForegroundColor Gray
