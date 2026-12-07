# V5.2.2 - NEW. Shows what DARCL's start-up pre-translation did (the application starts the job by itself; this only asks for the result).
# First 2 pages of the last PDF used (else the heaviest recent PDF in Downloads) in the last 2 languages chosen -> on screen at once when that file is opened.
param([int]$Wait = 90, [string]$Url = 'http://localhost:8089')
$ErrorActionPreference = 'SilentlyContinue'
Write-Host ""
Write-Host "DARCL pre-translate: preparing the first pages of your last book (up to $Wait s, the app is already usable) ..." -ForegroundColor Cyan
try {
  $r = Invoke-RestMethod -Method Post -Uri "$Url/api/v1/prewarm/run?wait=$Wait&trigger=batch" -TimeoutSec ($Wait + 20)
} catch {
  Write-Host "DARCL pre-translate: the application did not answer ($($_.Exception.Message)). Nothing to do - reading works as usual." -ForegroundColor DarkYellow
  exit 0
}
$color = switch ($r.state) { 'READY' { 'Green' } 'PARTLY' { 'Yellow' } 'RUNNING' { 'Yellow' } 'NOTHING' { 'Gray' } default { 'Red' } }
Write-Host ("DARCL pre-translate: {0} - {1}" -f $r.state, $r.message) -ForegroundColor $color
if ($r.fileName) { Write-Host ("   file: {0} ({1})   languages: {2}   pages ready: {3}   time: {4:N1} s" -f $r.fileName, $r.source, ($r.languages -join ', '), $r.pagesReady, ($r.millis / 1000)) -ForegroundColor Gray }
if ($r.state -eq 'NO_KEY') { Write-Host "   Set the Windows environment variable GOOGLE_API_KEY (Cloud Translation) and start again: pages then arrive in 1-2 seconds even while Edge loads." -ForegroundColor Yellow }
if ($r.state -eq 'ENGINE_FAILED') { Write-Host "   Your online translator key was refused or its quota is used up - check it in the Google Cloud console (Cloud Translation API enabled, key not restricted to other APIs)." -ForegroundColor Yellow }
exit 0
