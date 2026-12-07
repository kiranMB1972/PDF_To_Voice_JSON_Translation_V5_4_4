@echo off
title Pack Edge language models
echo Looking for the Edge translation language packs...
echo (Close the app first for the cleanest copy; it also works while running.)
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Pack_Language_Models.ps1" "%~1"
echo.
pause
