@echo off
rem Edition Studio (admin). Set the password once:  setx STUDIO_ADMIN_PASSWORD "your-long-password"  (then open a new window)
if "%STUDIO_ADMIN_PASSWORD%"=="" (echo Set STUDIO_ADMIN_PASSWORD first - see README.md & pause & exit /b 1)
if "%STUDIO_TEMPLATE_DIR%"=="" set "STUDIO_TEMPLATE_DIR=%~dp0template"
cd /d %~dp0
start "" msedge http://localhost:8100
java -jar target\edition-studio-1.0.0.jar
