@echo off
setlocal
title PDF To Voice JSON Translation V4.4.4 - ApplicationRun
rem ============================================================================================
rem  ApplicationRun.bat (V4.4.4) - ONE click starts every server, then opens Microsoft Edge:
rem    1) RabbitMQ in Docker - only when Docker Desktop is installed (started if it is not running yet);
rem       without Docker the app uses its built-in background queue, so everything still works
rem    2) the Games microservice (8095) and the main app (8089), each in its own window (Maven Wrapper)
rem    3) waits until http://localhost:8089 answers, then opens Edge ONCE
rem  Stop everything with StopApplication.bat
rem ============================================================================================
cd /d "%~dp0"
rem V5.3.0: the optional Cosmos pass-time server (starts only when the Admin switched it on; hidden, low priority)
if exist "%~dp0Start_Cosmos.bat" call "%~dp0Start_Cosmos.bat"
rem V5.3: close a leftover "Edge language packs" report window of an EARLIER run (an elevated one is titled "Administrator: Edge language packs")
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1

set "WITH_MQ=0"
where docker >nul 2>&1
if errorlevel 1 goto no_docker
docker info >nul 2>&1
if not errorlevel 1 goto docker_ok
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
  echo Starting Docker Desktop ...
  start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else goto no_docker
set /a DTRIES=0
:wait_docker
set /a DTRIES+=1
timeout /t 3 /nobreak >nul
docker info >nul 2>&1
if not errorlevel 1 goto docker_ok
if %DTRIES% GEQ 40 goto no_docker
goto wait_docker

:docker_ok
echo Starting RabbitMQ ...
docker compose -f docker-compose.rabbitmq.yml up -d
if errorlevel 1 goto no_docker
set "WITH_MQ=1"
goto start_app

:no_docker
echo Docker / RabbitMQ is not available - the app uses its built-in background queue (everything still works).

:start_app
if "%WITH_MQ%"=="1" (
  call "%~dp0Application_run_with_RabbitMQ.bat"
) else (
  call "%~dp0Application_run.bat"
)
endlocal
