@echo off
rem ============================================================================================
rem  Models_Home.bat  (V5.0.3, NEW)  -  ONE permanent home for Edge's language models on this PC
rem    Edge keeps its downloaded translator models INSIDE its profile folder. A release folder can be replaced or deleted,
rem    so the profile must NOT live inside it (V5.0.2 put it in .\language-models - replacing the folder wiped the models).
rem    Permanent home :  %LOCALAPPDATA%\PdfVoiceAndGames\edge-profile        (survives every new release, never inside a release folder)
rem    Hidden backup  :  %ProgramData%\PdfVoiceAndGames\edge-profile-backup  (a second, hidden copy - restored by itself if the home is deleted)
rem  Usage:  call Models_Home.bat          -> sets PROFILE and PDFVOICE_PROFILE_DIR (moves a V5.0.2 profile back / restores the backup when needed)
rem          call Models_Home.bat backup   -> refreshes the hidden backup (only new / changed files, so it is quick). Called by Stop_Application.bat.
rem  Never deletes models. The backup only grows (no mirror-purge), so an empty new profile can never wipe a good backup.
rem  Old note kept: Protect_Models.bat (V5.0.2) is no longer called by the launchers.
rem ============================================================================================
set "MH_HOME=%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile"
set "MH_BK_ROOT=%ProgramData%\PdfVoiceAndGames"
set "MH_BK=%MH_BK_ROOT%\edge-profile-backup"
set "MH_RC=/R:0 /W:0 /NFL /NDL /NJH /NJS /NP"
set "MH_SKIP=/XD Cache "Code Cache" GPUCache GrShaderCache ShaderCache DawnCache DawnGraphiteCache DawnWebGPUCache Crashpad Sessions "Service Worker" /XF LOCK lockfile *.tmp"
if /i "%~1"=="backup" goto :backup

rem a profile folder the user set on purpose (another drive) is respected - but never one inside a release folder's language-models
if defined PDFVOICE_PROFILE_DIR (
  echo "%PDFVOICE_PROFILE_DIR%" | findstr /I /C:"\language-models\" >nul
  if errorlevel 1 ( set "PROFILE=%PDFVOICE_PROFILE_DIR%" & goto :eof )
)

if not exist "%LOCALAPPDATA%\PdfVoiceAndGames" mkdir "%LOCALAPPDATA%\PdfVoiceAndGames" >nul 2>&1
if not exist "%MH_HOME%\Local State" (
  rem 1. a V5.0.2 profile inside this or an older release folder: move it back home ONCE (robocopy /MOVE also works across drives)
  for /d %%D in ("%~dp0." "%~dp0..\PDF_To_Voice_JSON_Translation_*") do if exist "%%~D\language-models\PdfVoiceAndGames\edge-profile\Local State" if not exist "%MH_HOME%\Local State" (
    echo Moving the downloaded language models to their permanent home ^(once^) ...
    robocopy "%%~D\language-models\PdfVoiceAndGames\edge-profile" "%MH_HOME%" /E /MOVE %MH_RC% >nul 2>&1
  )
)
if not exist "%MH_HOME%\Local State" if exist "%MH_BK%\Local State" (
  rem 2. the home was deleted: bring the models back from the hidden backup
  echo Restoring the language models from the hidden backup ^(no new download needed^) ...
  robocopy "%MH_BK%" "%MH_HOME%" /E %MH_RC% >nul 2>&1
)
if not exist "%MH_HOME%" mkdir "%MH_HOME%" >nul 2>&1
rem V5.3: 2b. the models are gone and there is no hidden backup either: bring them back from the VAULT ZIP outside every release folder
rem          (%USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP, made by Run_All.bat) - no slow re-download. Files already there are not touched.
rem V5.3.3.3 MANDATORY RULE (any of the 15 languages ready in under a minute, OFFLINE, from the backed-up model ZIP): the restore now runs on EVERY start, not only when the
rem          whole models folder is gone - ONE missing language (Telugu was missing: 3+ minutes of "COASTAL_TIMEOUT ... Edge is loading this language") is put back too.
rem          It only ADDS files that are missing (never overwrites), reads the ZIP's table of contents only, so it takes about a second when nothing is missing.
rem OLD: if not exist "%MH_HOME%\EdgeTranslateKitLanguagePack" if exist "%~dp0scripts\Restore_From_Vault.ps1" ( ... )
if exist "%~dp0scripts\Restore_From_Vault.ps1" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Restore_From_Vault.ps1" -ProfileDir "%MH_HOME%" >nul 2>&1
)
rem 3. Edge is not open yet: refresh the hidden backup now (only changed files)
call :backup_now
set "PROFILE=%MH_HOME%"
set "PDFVOICE_PROFILE_DIR=%MH_HOME%"
goto :eof

:backup
call :backup_now
goto :eof

:backup_now
if not exist "%MH_HOME%\Local State" exit /b 0
if not exist "%MH_BK_ROOT%" mkdir "%MH_BK_ROOT%" >nul 2>&1
if not exist "%MH_BK_ROOT%" exit /b 0
robocopy "%MH_HOME%" "%MH_BK%" /E %MH_SKIP% %MH_RC% >nul 2>&1
attrib +h "%MH_BK_ROOT%" >nul 2>&1
exit /b 0
