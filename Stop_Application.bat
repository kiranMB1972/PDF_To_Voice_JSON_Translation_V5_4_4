@echo off
setlocal
title Stop - PDF Voice And Games
rem ============================================================================================
rem  Stops PDF Voice And Games completely:
rem    1) closes the Edge window opened by this app (only that one - your other Edge windows stay open)
rem    2) closes the two console windows (main app 8089 and Games microservice 8095) together with
rem       Maven and the Java programs inside them, even though Maven/Spring rename the window titles
rem    3) frees the ports 8089 and 8095
rem  The work is done by Stop_Application.ps1 (same folder). Your Ollama window, if any, is left alone.
rem ============================================================================================
set "ROOT=%~dp0"
set "ROOT=%ROOT:~0,-1%"

if exist "%~dp0Stop_Application.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Stop_Application.ps1" -Root "%ROOT%"
) else (
  echo Stop_Application.ps1 was not found next to this file - using the basic stop.
)

rem ---- fallbacks (harmless when the script above already did everything) ----
rem Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices
rem V5.0.1: + 8098 8099 8101 (Camel JSON services). Old line: for %%P in (8089 8095 8096 8097) do (
rem Changes only for the new Camel microservices (V5.0.2): + 8102 8103 8104. Old line: for %%P in (8089 8095 8096 8097 8098 8099 8101) do (
for %%P in (8089 8095 8096 8097 8098 8099 8101 8102 8103 8104 8106) do (
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":%%P .*LISTENING"') do (
    taskkill /F /T /PID %%A >nul 2>&1
  )
)
rem console windows by title - limited to cmd.exe so no other program (an IDE, a browser) can match
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq PDF Voice And Games (8089)*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Games microservice (8095)*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq *games-service*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Coastal Language service (8097)*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq *coastal-language-service*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq *pdf-voice-and-games*" >nul 2>&1
rem Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Camel JSON *" >nul 2>&1

rem V4.4.4.3 update: the page cache on the hard drive (translated pages kept while the application runs) is emptied when the application stops.
rem The Java program is ended by force above, so its own clean-up cannot run - the folder is removed here (and again when the application starts).
if exist "%~dp0language-models\page-cache" rmdir /s /q "%~dp0language-models\page-cache" >nul 2>&1

rem V5.0.3: Edge is closed now - refresh the hidden backup of the language models (only new / changed files)
if exist "%~dp0Models_Home.bat" call "%~dp0Models_Home.bat" backup
rem V5.3 round 2: Edge is closed now - the LATEST language models (downloaded or updated by Edge during this session) go into the vault ZIP
rem               %USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP  (hidden, low priority; about 1 s when nothing changed)
if exist "%~dp0Vault_Language_Models.bat" start "" /min /low cmd /c ""%~dp0Vault_Language_Models.bat" quiet"

echo.
echo Done. PDF Voice And Games is stopped, its console windows and its browser window are closed.
timeout /t 3 >nul
endlocal
