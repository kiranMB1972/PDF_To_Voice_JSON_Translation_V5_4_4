@echo off
rem V5.3.3.1 - started by the Task Scheduler when the PC is idle: runs the hooks in hooks\idle.d (see scripts\Hooks.ps1)
powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0Hooks.ps1" -Phase idle -Root "%~dp0.."
