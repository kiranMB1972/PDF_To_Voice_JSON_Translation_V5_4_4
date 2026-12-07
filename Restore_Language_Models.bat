@echo off
title Restore Edge language packs
rem ============================================================================================
rem  Restore_Language_Models.bat  (V5.1.0, NEW)  -  puts the packs from SouthIndianLanguages_Spanish_French.ZIP back into the app's Edge profile.
rem  Make the ZIP with Pack_Language_Models.bat. Existing packs are NOT overwritten. Close every Edge window first.
rem  Edge keeps the pack list in its own settings, so on another PC it may check the files again or download some - that is normal.
rem ============================================================================================
setlocal
set "PROFILE=%PDFVOICE_PROFILE_DIR%"
if not defined PROFILE set "PROFILE=%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile"
set "ZIP=%~dp0SouthIndianLanguages_Spanish_French.ZIP"
rem V5.3: no pack ZIP here - use the VAULT ZIP in your user folder (MS_Edge_VoiceModelsBackup_<version>.ZIP, made by Run_All.bat). Old line:
rem OLD V5.1.0: if not exist "%ZIP%" ( echo Put SouthIndianLanguages_Spanish_French.ZIP next to this file, then run it again. & pause & exit /b 1 )
if not exist "%ZIP%" for /f "delims=" %%Z in ('dir /b /o-d "%USERPROFILE%\MS_Edge_VoiceModelsBackup*.ZIP" 2^>nul') do if not exist "%ZIP%" set "ZIP=%USERPROFILE%\%%Z"
if not exist "%ZIP%" ( echo No SouthIndianLanguages_Spanish_French.ZIP next to this file and no vault %USERPROFILE%\MS_Edge_VoiceModelsBackup_*.ZIP - run Run_All.bat once with the models downloaded. & pause & exit /b 1 )
echo Using %ZIP%
tasklist /fi "imagename eq msedge.exe" | find /i "msedge.exe" >nul && ( echo Close ALL Microsoft Edge windows first, then run this again. & pause & exit /b 1 )
if not exist "%PROFILE%" mkdir "%PROFILE%"
set "TMPX=%TEMP%\pvg_restore_%RANDOM%"
rem V5.3: only the EdgeTranslateKitLanguagePack part is unpacked (the vault also holds Windows voices). Old line:
rem OLD V5.1.0: powershell -NoProfile -Command "Expand-Archive -LiteralPath '%ZIP%' -DestinationPath '%TMPX%' -Force"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Restore_From_Vault.ps1" -ProfileDir "%TMPX%" -Zip "%ZIP%" >nul 2>&1
if not exist "%TMPX%\EdgeTranslateKitLanguagePack" ( echo This ZIP has no EdgeTranslateKitLanguagePack folder. & rd /s /q "%TMPX%" & pause & exit /b 1 )
robocopy "%TMPX%\EdgeTranslateKitLanguagePack" "%PROFILE%\EdgeTranslateKitLanguagePack" /E /XC /XN /XO /R:1 /W:1 /NFL /NDL /NJH /NJS
rd /s /q "%TMPX%"
echo.
echo Restored into %PROFILE%\EdgeTranslateKitLanguagePack
echo Start Run_All.bat now. If a language still says "downloading", Edge is checking the files - leave the window open.
pause
