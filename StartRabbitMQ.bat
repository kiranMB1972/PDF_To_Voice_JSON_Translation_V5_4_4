@echo off
setlocal
title RabbitMQ for PDF Voice And Games
rem Starts RabbitMQ in Docker (Docker Desktop must be running). Alternative: install Erlang + RabbitMQ for Windows - the service listens on the same port 5672.
cd /d "%~dp0"
where docker >nul 2>&1
if errorlevel 1 (
  echo Docker was not found. Install Docker Desktop, or install RabbitMQ for Windows from rabbitmq.com ^(it needs Erlang^).
  pause
  exit /b 1
)
docker compose -f docker-compose.rabbitmq.yml up -d
if errorlevel 1 (
  echo RabbitMQ could not be started. Is Docker Desktop running?
  pause
  exit /b 1
)
echo.
echo RabbitMQ is starting. Management page: http://localhost:15672  ^(guest / guest^)
echo Now start the application with RABBITMQ switched on:  Application_run_with_RabbitMQ.bat
pause
endlocal
