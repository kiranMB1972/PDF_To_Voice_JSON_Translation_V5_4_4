@echo off
rem ADMIN: download the Windows Java runtime once so every edition can start OFFLINE.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Fetch_Runtimes.ps1" -Root "%~dp0."
pause
