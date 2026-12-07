@echo off
title Edge language packs
rem ============================================================================================
rem  Models_Report.bat  (V5.1.0, NEW)  -  V5.3: started BY HAND only (no launcher starts it); one report, then it closes. "/watch" refreshes every minute.
rem    1. lists Edge's language packs (folder EdgeTranslateKitLanguagePack) with their sizes - refreshed every minute
rem    2. once the 8089 window is up, opens a second TAB in that Edge window with edge://components (pack status / version)
rem  Read only: it never changes, moves or deletes a model. Closing this window does not stop the application.
rem ============================================================================================
setlocal
set "PROFILE=%PDFVOICE_PROFILE_DIR%"
if not defined PROFILE set "PROFILE=%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile"
set "EDGE="
for %%E in ("%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe") do if exist %%E if not defined EDGE set "EDGE=%%~E"
set "OPENED=0"
:loop
cls
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Models_Report.ps1" -ProfileDir "%PROFILE%"
if "%OPENED%"=="0" (
  netstat -ano | findstr ":8089" | findstr "LISTENING" >nul
  if not errorlevel 1 if defined EDGE (
    rem V5.2.2 - TWO EDGE WINDOWS FIX: Edge refuses edge:// addresses given on the command line - it opened an EMPTY "New tab" window
    rem          next to the app instead (the second window in the screenshot). Only ONE Edge window may exist, so nothing is opened here any more.
    rem OLD V5.1.0: start "" "%EDGE%" --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check "edge://components"
    set "OPENED=1"
    echo.
    echo Pack status / version: type edge://components in the address bar of the app window yourself, if you need it.
  )
)
rem V5.3: the report no longer keeps a window open for ever ("Administrator: Edge language packs" stayed on screen). One report, then it closes by itself.
rem        Models_Report.bat /watch  = the old behaviour (refreshed every minute) - and even then it ends by itself once the application (port 8089) has stopped.
if /i not "%~1"=="/watch" ( echo. & echo This window closes by itself in 30 seconds. & timeout /t 30 >nul & exit /b 0 )
netstat -ano | findstr ":8089" | findstr "LISTENING" >nul
if errorlevel 1 if "%OPENED%"=="1" exit /b 0
timeout /t 60 /nobreak >nul
goto :loop
