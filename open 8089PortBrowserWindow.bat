@echo off
setlocal
title PDF Voice And Games - re-open the 8089 window
rem V5.3: close a leftover "Edge language packs" report window of an EARLIER run (an elevated one is titled "Administrator: Edge language packs")
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1
rem ============================================================================================
rem  V5.0.3 - NEW file. Re-opens the main application window (http://localhost:8089) in Microsoft Edge
rem  when it was closed by mistake while the servers are STILL RUNNING. Nothing is restarted, nothing is stopped.
rem    - checks that port 8089 is answering (if not: start the application with Application_run.bat / Run_All.bat first)
rem    - uses the SAME Edge profile as the launchers, so the downloaded language models are re-used (no new downloads)
rem    - when Edition Studio (port 8100) is running too, the page opens with the Studio slab docked (?studio=1), as Run_All.bat does
rem  Stop_Application.bat still closes this window, because the profile folder name keeps "PdfVoiceAndGames".
rem ============================================================================================
cd /d "%~dp0"

netstat -ano | findstr /R /C:":8089 .*LISTENING" >nul 2>&1
if errorlevel 1 (
  echo.
  echo The application is NOT running ^(nothing answers on port 8089^).
  echo Start it first with Application_run.bat  ^(or Run_All.bat^) - it opens Microsoft Edge by itself.
  echo.
  pause
  exit /b 1
)

set "URL=http://localhost:8089"
netstat -ano | findstr /R /C:":8100 .*LISTENING" >nul 2>&1
if not errorlevel 1 set "URL=http://localhost:8089/?studio=1"

set "EDGE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"

rem the same profile the launchers use (V5.0.3: the permanent home of Models_Home.bat; a PDFVOICE_PROFILE_DIR set on purpose is respected)
set "PROFILE=%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile"
if defined PDFVOICE_PROFILE_DIR echo "%PDFVOICE_PROFILE_DIR%" | findstr /I /C:"\language-models\" >nul || set "PROFILE=%PDFVOICE_PROFILE_DIR%"
if not exist "%PROFILE%" mkdir "%PROFILE%"

if not defined EDGE (
  echo.
  echo *** The new Microsoft Edge was not found. This application runs in Microsoft Edge only. ***
  echo Install it from https://www.microsoft.com/edge  then open %URL% in it.
  pause
  exit /b 1
)
echo Re-opening %URL% in Microsoft Edge ^(the servers keep running^) ...
rem V5.2.6: never a second Edge window - if the application's own window is already open, nothing new is opened
ver >nul
if exist "%~dp0scripts\Edge_Window_Open.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Edge_Window_Open.ps1" >nul 2>&1
if errorlevel 7 ( echo The application window is already open in Microsoft Edge - not opening a second one. ) else (
  start "" "%EDGE%" --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --disable-session-crashed-bubble --hide-crash-restore-bubble --start-maximized --autoplay-policy=no-user-gesture-required --new-window "%URL%"
)
timeout /t 3 >nul
endlocal
