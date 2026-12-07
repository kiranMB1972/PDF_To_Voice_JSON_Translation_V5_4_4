@echo off
setlocal
title Setup and build - PDF Voice And Games (administrator)
rem ============================================================================================
rem  ONE FILE for the admin PC. Double-click it. It asks Windows for administrator permission once, then:
rem    1) reads the versions from pom.xml (Java, Node.js) and the Maven wrapper (Maven)
rem    2) checks each tool - installs only what is missing: JDK 21, Node.js + npm, Maven  (from offline-bundle\ if present, else the internet)
rem    3) sets JAVA_HOME, MAVEN_HOME and the machine PATH (any NEW command window sees java, node, npm, mvn)
rem    4) uses offline-bundle\ for the Maven libraries of the pom.xml when there is no internet
rem    5) runs Build_all.bat (Maven build of all 4 modules + the web build)
rem  Options:   Setup_Build_Environment.bat docker     also installs Docker Desktop (needs WSL2, may ask for a restart)
rem               Setup_Build_Environment.bat nobuild    only prepare the PC
rem ============================================================================================
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Asking Windows for administrator permission - please click Yes...
  if "%~1"=="" (
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -WorkingDirectory '%~dp0' -Verb RunAs"
  ) else (
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -ArgumentList '%~1' -WorkingDirectory '%~dp0' -Verb RunAs"
  )
  exit /b
)
set "EXTRA="
if /i "%~1"=="docker" set "EXTRA=-Docker"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Prepare_Prerequisites.ps1" -Root "%~dp0." -BuildTools -Machine %EXTRA%
if errorlevel 1 (
  echo.
  echo Something above is BLOCKED. Fix it and run this file again.
  pause
  exit /b 1
)
if exist "%ProgramData%\PdfVoiceAndGames\runtime\env.cmd" call "%ProgramData%\PdfVoiceAndGames\runtime\env.cmd"
if /i "%~1"=="nobuild" ( echo Environment ready. & pause & exit /b 0 )
echo.
echo Environment ready - starting the build...
call "%~dp0Build_all.bat"
