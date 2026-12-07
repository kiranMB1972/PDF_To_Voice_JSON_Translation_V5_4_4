@echo off
setlocal
title Language-model vault - PDF Voice And Games
rem ============================================================================================
rem  Vault_Language_Models.bat  (V5.3 round 2, NEW)  -  AFTER THE APPLICATION IS CLOSED: puts the LATEST language models into the vault
rem    While the application runs, Microsoft Edge may download a language model for the first time or UPDATE one (its own updater
rem    replaces a pack with a newer version). This file saves that newest state into ONE ZIP outside every release folder:
rem        %USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP     (e.g. C:\Users\LENOVO\MS_Edge_VoiceModelsBackup_V5_3.ZIP)
rem  Called by itself (hidden, low priority) by Stop_Application.bat and Stop_Edition.bat once Edge is closed - and Run_All.bat does it after the build and at its stop.
rem  Double-click it any time to refresh the vault by hand. Only rebuilt when a model changed (about 1 second otherwise). Never deletes a model.
rem  Honest limit: the HD "Natural" voices are Microsoft ONLINE voices - no file exists for them, so no ZIP can hold them.
rem ============================================================================================
set "APPVER=V5_4_3"  & rem V5.4.3 (was V5_4_2) - V5.4.2 (was V5_4_1) - V5.4.1 (was V5_4) - V5.4 (was V5_3_3 - kept in step with Run_All.bat; V5.3.3 was V5_3_2)
set "VS=%~dp0scripts\Vault_Language_Models.ps1"
if not exist "%VS%" ( echo scripts\Vault_Language_Models.ps1 is missing - unzip the release again. & (if /i not "%~1"=="quiet" pause) & exit /b 1 )
rem wait (at most 60 s) until the application's own Edge window is closed, so every model file is complete
set /a VW=0
:waitedge
if exist "%~dp0scripts\Edge_Window_Open.ps1" (
  ver >nul
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Edge_Window_Open.ps1" >nul 2>&1
  if errorlevel 7 if %VW% LSS 12 goto :edgeopen
)
goto :edgeclosed
:edgeopen
if /i not "%~1"=="quiet" echo Waiting for the application's Edge window to close ...
timeout /t 5 /nobreak >nul
set /a VW+=1
goto :waitedge
:edgeclosed
if /i "%~1"=="quiet" (
  powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%VS%" -Version "%APPVER%" >nul 2>&1
  exit /b 0
)
echo Saving the latest language models into %USERPROFILE%\MS_Edge_VoiceModelsBackup_%APPVER%.ZIP ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%VS%" -Version "%APPVER%"
echo.
echo Done. Details: %LOCALAPPDATA%\PdfVoiceAndGames\vault.log
timeout /t 15 >nul
endlocal
