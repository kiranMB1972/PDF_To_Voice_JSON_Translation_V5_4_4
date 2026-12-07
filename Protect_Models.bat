@echo off
rem ============================================================================================
rem  Protect_Models.bat  (V5.0.2, new file)  -  home of the downloaded language models:   .\language-models
rem  Called by Run_All.bat, Application_run.bat and Application_run_with_RabbitMQ.bat. It can also be double-clicked.
rem    1 creates the folder (and the Edge profile folder inside it) when it is missing - e.g. somebody deleted it
rem    2 write test: can the current user write there? Edge MUST write there (its profile keeps the models)
rem    3 only when the write test FAILS: asks Windows for administrator permission ONCE and repairs the permissions
rem      (no permission prompt on every run)
rem    4 marks the folder Hidden + Read-only (the folder marker; files inside stay writable for Edge)
rem  Result (errorlevel): 0 = the folder is usable   1 = not usable -> the caller keeps the old %LOCALAPPDATA% profile (nothing breaks)
rem  Use "Protect_Models.bat quiet" to print nothing. Never deletes anything.
rem ============================================================================================
set "PM_Q=0"
if /i "%~1"=="quiet" set "PM_Q=1"
set "PM_DIR=%~dp0language-models"
set "PM_PROF=%PM_DIR%\PdfVoiceAndGames\edge-profile"
if /i "%~1"=="repair" goto :repair

if not exist "%PM_PROF%" mkdir "%PM_PROF%" >nul 2>&1
call :writetest
if "%PM_OK%"=="1" goto :mark

rem the write test failed: permissions were taken away (or the folder was made by another account) - repair once, with administrator permission
net session >nul 2>&1
if not errorlevel 1 ( call :repair_now & goto :recheck )
if "%PM_Q%"=="0" echo Language-model folder needs a one-time permission repair - please click Yes ...
powershell -NoProfile -Command "try { Start-Process -FilePath '%~f0' -ArgumentList 'repair' -Verb RunAs -Wait } catch { exit 1 }" >nul 2>&1
:recheck
if not exist "%PM_PROF%" mkdir "%PM_PROF%" >nul 2>&1
call :writetest
if "%PM_OK%"=="1" goto :mark
if "%PM_Q%"=="0" echo The language-model folder cannot be written here - the models stay in the old per-user place instead. Nothing is lost.
exit /b 1

:mark
rem Hidden + Read-only on the TOP folder only (/S /D never used: Edge writes its files inside, a read-only file would break it)
attrib +h +r "%PM_DIR%" >nul 2>&1
exit /b 0

:repair
call :repair_now
exit /b 0

:repair_now
if not exist "%PM_PROF%" mkdir "%PM_PROF%" >nul 2>&1
attrib -r "%PM_DIR%" >nul 2>&1
rem *S-1-5-32-545 = the local "Users" group (works on every Windows language). Modify, inherited by everything below.
icacls "%PM_DIR%" /grant *S-1-5-32-545:(OI)(CI)M /T /C /Q >nul 2>&1
exit /b 0

:writetest
set "PM_OK=0"
set "PM_T=%PM_PROF%\.write-test-%RANDOM%.tmp"
break > "%PM_T%" 2>nul
if exist "%PM_T%" ( del /q "%PM_T%" >nul 2>&1 & set "PM_OK=1" )
exit /b 0
