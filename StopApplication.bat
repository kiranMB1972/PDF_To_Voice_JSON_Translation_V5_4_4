@echo off
setlocal
title PDF To Voice JSON Translation V4.4.4 - StopApplication
rem ============================================================================================
rem  StopApplication.bat (V4.4.4) - ONE click stops everything ApplicationRun.bat started:
rem    the Edge window of this app, both console windows (8089, 8095) with Maven and Java, and RabbitMQ (if Docker runs it).
rem    Services finish gracefully where they can; queued RabbitMQ jobs are kept in the Docker volume.
rem ============================================================================================
cd /d "%~dp0"
call "%~dp0Stop_Application.bat"
where docker >nul 2>&1
if errorlevel 1 goto done
docker info >nul 2>&1
if errorlevel 1 goto done
echo Stopping RabbitMQ ...
docker compose -f docker-compose.rabbitmq.yml down
:done
echo All stopped.
timeout /t 3 >nul
endlocal
