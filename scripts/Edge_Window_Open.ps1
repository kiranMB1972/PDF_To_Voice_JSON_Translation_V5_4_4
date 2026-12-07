# V5.2.6 - exit code 7 = the application's own Microsoft Edge window (profile folder "PdfVoiceAndGames") is already open; 0 = not open.
# Used by Application_run.bat, Application_run_with_RabbitMQ.bat and "open 8089PortBrowserWindow.bat" so that a second Edge window is never opened.
try {
  $w = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -ErrorAction Stop | Where-Object { $_.CommandLine -like '*PdfVoiceAndGames*' -and $_.CommandLine -notlike '*--type=*' }
  if ($w) { exit 7 }
} catch { }
exit 0
