@echo off
setlocal
title PDF Voice And Games
rem ============================================================================================
rem  V4.4.4.4.2 - PLUG AND PLAY for Windows 10 / 11. You only double-click THIS file.
rem  The ROBOT first prepares the PC (Java 21 into your own user folder - no administrator, internet needed once),
rem  then starts the four services, keeps them alive, and opens Microsoft Edge. Close this window or run Stop_Application.bat to stop.
rem ============================================================================================
cd /d "%~dp0"
rem V5.3: close a leftover "Edge language packs" report window of an EARLIER run (an elevated one is titled "Administrator: Edge language packs")
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1
set "JAVA_EXE="
if exist "%~dp0Prepare_Prerequisites.ps1" (
  echo Getting this PC ready - the first start may download Java ^(one time, about 50 MB^)...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Prepare_Prerequisites.ps1" -Root "%~dp0."
  if exist "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd" call "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd"
)
if not defined JAVA_EXE (
  where java >nul 2>&1 && set "JAVA_EXE=java"
)
if not defined JAVA_EXE (
  echo.
  echo Java 21 could not be prepared. Please connect to the internet and double-click this file again.
  echo ^(Details: %LOCALAPPDATA%\PdfVoiceAndGames\prereq.log^)
  pause
  exit /b 1
)
rem V5.0.3: one permanent home for the Edge language models (+ hidden backup, restored by itself) - the robot opens Edge with it
if exist "%~dp0Models_Home.bat" call "%~dp0Models_Home.bat"
"%JAVA_EXE%" -jar "%~dp0robot.jar" doctor
if errorlevel 1 ( pause & exit /b 1 )
"%JAVA_EXE%" -jar "%~dp0robot.jar"
if errorlevel 1 pause
