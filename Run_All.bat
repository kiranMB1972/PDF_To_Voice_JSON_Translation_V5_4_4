@echo off
setlocal EnableDelayedExpansion
title PDF Voice And Games - ONE FILE: setup, build, run, stop
rem ============================================================================================
rem  THE ONE FILE.  Double-click it - nothing else to remember.
rem    Run_All.bat           prepare the PC, build what is not built yet, start everything, open Microsoft Edge, and
rem                          STOP everything when you press a key in this window
rem    Run_All.bat rebuild   same, but builds both folders again from scratch
rem    Run_All.bat stop      stops everything that is running
rem    Run_All.bat docker    same as the first, also installs Docker Desktop
rem  Sequence done for you:  1 (no administrator prompt any more - V5.4.4)  2 Java/Node/Maven check + PATH  3 build the main app (4 services)
rem                          4 build Edition Studio (folder EditionStudio)  5 make the "general" runnable  6 start the main app
rem                          7 start Edition Studio  8 open Edge  9 wait  10 stop all
rem ============================================================================================
cd /d "%~dp0"
rem V5.3.0: the optional Cosmos pass-time server (starts only when the Admin switched it on; hidden, low priority)
if exist "%~dp0Start_Cosmos.bat" call "%~dp0Start_Cosmos.bat"
set "ROOT=%~dp0"
set "NOPAUSE=1"
set "ED=%ROOT%dist\PDF_Voice_general"
set "STUDIO=%ROOT%EditionStudio"
rem V5.3: version of this release - names the language-model vault %USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP (scripts\Vault_Language_Models.ps1)
set "APPVER=V5_4_4"  & rem V5.4.4 (was V5_4_3) - V5.4.3 (was V5_4_2) - V5.4.2 (was V5_4_1) - V5.4.1 (was V5_4) - V5.4 (was V5_3_3_3; V5.3.3.3 was V5_3_3_2) - an unchanged model vault is renamed, not copied (Vault_Language_Models.ps1)
rem V5.3: close a leftover "Edge language packs" report window of an EARLIER run (an elevated one is titled "Administrator: Edge language packs")
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1

if /i "%~1"=="stop" goto :stopall
rem V5.3.3.1: the PRE-RUN hooks (hooks\pre-run.d - vault refresh in the background, the idle hooks registered once in the Task Scheduler). Runner: scripts\Hooks.ps1
if exist "%ROOT%scripts\Hooks.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\Hooks.ps1" -Root "%ROOT%." -Phase pre-run

rem ---- 1. NO administrator permission (V5.4.4, owner 7 Dec 2026: "do not use the initial Administrator authentication when Run_all.bat is run") ----
rem Everything runs as the normal user: tools go to %LOCALAPPDATA%\PdfVoiceAndGames\runtime, PATH is the user PATH, the helper services are only LOWERED in priority (needs no rights).
rem Only when you really want the old machine-wide setup: Run_All.bat admin   (asks Windows once, like before).
set "WANT_MACHINE="
if /i "%~1"=="admin" (
  net session >nul 2>&1
  if errorlevel 1 (
    echo Asking Windows for administrator permission - please click Yes...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -ArgumentList 'admin' -WorkingDirectory '%~dp0' -Verb RunAs"
    exit /b
  )
  set "WANT_MACHINE=-Machine"
)
rem OLD V5.4.3 (always asked): net session ... if errorlevel 1 ( ... Start-Process ... -Verb RunAs ... exit /b )

rem Changes only for the language-model folder (V5.0.2): models live in .\language-models (hidden, read-only marker, empty in the zip). The robot passes this to Edge.
rem OLD V5.0.2: if not defined PDFVOICE_PROFILE_DIR if exist "%ROOT%Protect_Models.bat" call "%ROOT%Protect_Models.bat" quiet && set "PDFVOICE_PROFILE_DIR=%ROOT%language-models\PdfVoiceAndGames\edge-profile"
rem V5.0.3: ONE permanent home for the models outside the release folder + hidden backup (Models_Home.bat sets PDFVOICE_PROFILE_DIR; the robot passes it to Edge)
call "%ROOT%Models_Home.bat"

rem ---- 2. tools: Java 21 JDK, Node.js + npm, Maven (only what is missing), JAVA_HOME, MAVEN_HOME, PATH ----
echo.
echo [2/10] Checking Java, Node.js, npm, Maven, Microsoft Edge ...
set "EXTRA="
if /i "%~1"=="docker" set "EXTRA=-Docker"
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\Prepare_Prerequisites.ps1" -Root "%ROOT%." -BuildTools %WANT_MACHINE% %EXTRA%
if errorlevel 1 ( echo. & echo Something above is BLOCKED. Fix it and double-click Run_All.bat again. & pause & exit /b 1 )
if exist "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd" ( call "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd" ) else ( if exist "%ProgramData%\PdfVoiceAndGames\runtime\env.cmd" call "%ProgramData%\PdfVoiceAndGames\runtime\env.cmd" )   & rem V5.4.4: per-user first, an old machine-wide one second
if not defined JAVA_EXE set "JAVA_EXE=java"

rem ---- 3. build the main app (games, coastal, language services + main) ----
set "REBUILD=0"
if /i "%~1"=="rebuild" set "REBUILD=1"
if "%REBUILD%"=="1" goto :build_main
if not exist "%ROOT%target\pdf-voice-and-games-5.1.0.jar" goto :build_main
rem V5.0.1: a NEW version unzipped over an older folder kept the OLD built jar, so the changes never showed. Any source file newer than the jar = build again.
powershell -NoProfile -Command "$j=(Get-Item '%ROOT%target\pdf-voice-and-games-5.1.0.jar').LastWriteTime; $n=Get-ChildItem -Recurse -File '%ROOT%src\main','%ROOT%camel-json-services','%ROOT%robot\robot.jar' -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\target\\' -and $_.LastWriteTime -gt $j } | Select-Object -First 1; if ($n) { exit 1 } else { exit 0 }"
if errorlevel 1 ( echo [3/10] Newer source files found - building again ... & goto :build_main )
echo [3/10] Main application is already built - skipped ^(use: Run_All.bat rebuild^).
goto :build_studio
:build_main
echo.
echo [3/10] Building the main application ^(Maven + web build^) - this takes a few minutes the first time ...
set "SKIP_EDITION=1"
call "%ROOT%Build_all.bat"
if errorlevel 1 ( echo The main build failed - read the messages above. & pause & exit /b 1 )

rem ---- 4. build Edition Studio ----
:build_studio
if "%REBUILD%"=="0" if exist "%STUDIO%\target\edition-studio-1.0.0.jar" ( echo [4/10] Edition Studio is already built - skipped. & goto :make_edition )
echo.
echo [4/10] Building Edition Studio ...
call mvn -B -q -f "%STUDIO%\pom.xml" -DskipTests package
if errorlevel 1 ( echo The Edition Studio build failed - read the messages above. & pause & exit /b 1 )

rem ---- 5. the "general" runnable (template for every client edition) ----
:make_edition
rem V5.3 - LANGUAGE-MODEL VAULT after every successful build: one ZIP OUTSIDE this folder (%USERPROFILE%\MS_Edge_VoiceModelsBackup_%APPVER%.ZIP)
rem        with the MS Edge translator models + the Windows offline voices of the 15 languages. Background, LOW priority, hidden - the start is not delayed.
rem        Only rebuilt when a model changed; never replaced by a smaller one. Log: %LOCALAPPDATA%\PdfVoiceAndGames\vault.log
if exist "%ROOT%scripts\Vault_Language_Models.ps1" start "" /min /low powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%scripts\Vault_Language_Models.ps1" -Version "%APPVER%"
echo.
echo [5/10] Making the runnable edition folder ...
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8089 -State Listen -ErrorAction SilentlyContinue) { exit 1 }"
if errorlevel 1 ( echo Stopping the running copy first ... & pushd "%ED%" & "%JAVA_EXE%" -jar robot.jar stop & popd )
call "%ROOT%Make_Edition.bat" general
if errorlevel 1 ( echo Making the edition failed. & pause & exit /b 1 )

rem ---- 6. start the main application (the robot starts the 4 services and opens Edge) ----
echo.
echo [6/10] Starting the main application ...
set "ROBOT_OPEN_PATH=/?studio=1"
rem V5.0.1 - SCHOOL LOGIN WAS EMPTY: the robot runs the edition folder (dist\PDF_Voice_general), which has NO copy of config\db-secret.properties
rem (secrets are never copied into an edition - it is the template for client ZIPs). Without the password the cloud database was "offline" and the
rem School Login door stayed empty. The services now read the secret files from THIS folder (nothing is copied).
set "CFGROOT=%ROOT:\=/%"
set "SPRING_CONFIG_ADDITIONAL_LOCATION=optional:file:%CFGROOT%config/db-secret.properties,optional:file:%CFGROOT%config/school-seed.properties,optional:file:%CFGROOT%config/cloud-secret.properties"
rem V5.4.4: QuickEdit OFF for the robot window only - a click into it froze DARCL (no heartbeat, no restarts). Other console windows are not touched.
reg add "HKCU\Console\PDF Voice And Games (robot)" /v QuickEdit /t REG_DWORD /d 0 /f >nul 2>&1
rem V5.4.4 REVIVE (owner, 7 Dec 2026: "until the user says stop, Camel must be on and listening" - the 8089 page was "refused to connect" after a long rest): the launch is written down
rem exactly as it is done here, so scripts\Revive.ps1 (a small user task, every 3 min, hooks\pre-run.d\30-register-revive.ps1) can start the robot again if it was killed from outside.
rem A stop on purpose (a key in this window) removes the "alive" marker and nothing is revived.
if not exist "%ROOT%logs" mkdir "%ROOT%logs"
> "%ROOT%logs\revive.cmd" echo @echo off
>> "%ROOT%logs\revive.cmd" echo rem written by Run_All.bat at every start - replays the launch of the robot (used by scripts\Revive.ps1)
>> "%ROOT%logs\revive.cmd" echo set "PDFVOICE_PROFILE_DIR=%PDFVOICE_PROFILE_DIR%"
>> "%ROOT%logs\revive.cmd" echo set "SPRING_CONFIG_ADDITIONAL_LOCATION=%SPRING_CONFIG_ADDITIONAL_LOCATION%"
>> "%ROOT%logs\revive.cmd" echo set "ROBOT_OPEN_PATH=%ROBOT_OPEN_PATH%"
>> "%ROOT%logs\revive.cmd" echo cd /d "%ED%"
>> "%ROOT%logs\revive.cmd" echo start "PDF Voice And Games (robot)" /min /d "%ED%" "%JAVA_EXE%" -jar "%ED%\robot.jar"
start "PDF Voice And Games (robot)" /min /d "%ED%" "%JAVA_EXE%" -jar "%ED%\robot.jar"
rem V5.2.1: helper services at below-normal CPU priority (Edge + main app stay responsive on a slow PC); silent and harmless
if exist "%ROOT%scripts\Calm_Cpu.ps1" start "" /min powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%scripts\Calm_Cpu.ps1"
rem ---- 7. start Edition Studio ----
if not exist "%STUDIO%\config" mkdir "%STUDIO%\config"
if not exist "%STUDIO%\config\studio-secret.properties" (
  for /f %%P in ('powershell -NoProfile -Command "-join ((48..57)+(97..122) | Get-Random -Count 12 | %%{[char]$_})"') do set "PW=%%P"
  > "%STUDIO%\config\studio-secret.properties" echo studio.admin-password=!PW!
)
for /f "tokens=2 delims==" %%P in ('findstr /b "studio.admin-password" "%STUDIO%\config\studio-secret.properties"') do set "PW=%%P"
set "STUDIO_TEMPLATE_DIR=%ED%"
set "STUDIO_OUTPUT_DIR=%ROOT%dist\client-editions"
echo [7/10] Starting Edition Studio ...
rem V5.4 (Log check - "every microservice, nothing hidden"): the Studio's output goes to logs\edition-studio.log (it was only in its console window). Old line:
rem start "PDF Voice Edition Studio" /min /d "%STUDIO%" "%JAVA_EXE%" -jar "%STUDIO%\target\edition-studio-1.0.0.jar"
if not exist "%ROOT%logs" mkdir "%ROOT%logs"
start "PDF Voice Edition Studio" /min /d "%STUDIO%" cmd /c ""%JAVA_EXE%" -jar "%STUDIO%\target\edition-studio-1.0.0.jar" >> "%ROOT%logs\edition-studio.log" 2>&1"

rem ---- 8. wait for the pages, open Edge ----
echo [8/10] Waiting for the applications ...
powershell -NoProfile -Command "$e=(Get-Date).AddSeconds(240); foreach($p in 8089,8100){ while((Get-Date) -lt $e){ try{ $c=New-Object Net.Sockets.TcpClient('127.0.0.1',$p); $c.Close(); break } catch { Start-Sleep 2 } } }"
rem ONE Edge window only: the robot opens http://localhost:8089/?studio=1 and Edition Studio is docked in it as the metal slab on the right.
rem V5.1.0: the language-pack report in its OWN window (it also opens the Edge Components tab next to the app)
rem V5.2.6: the "Administrator: Edge language packs" window is no longer opened (stopped by request). Run Models_Report.bat yourself when you want the pack list. Old line:
rem OLD V5.1.0: if exist "%ROOT%Models_Report.bat" start "Edge language packs" "%ROOT%Models_Report.bat"
echo.
echo ============================================================================================
echo   RUNNING
echo     Main application ........ http://localhost:8089   ^(opened by the robot in Microsoft Edge^)
echo     Edition Studio ........... the metal slab on the right of that same window ^(also http://localhost:8100^)
echo     Studio admin password .... !PW!
echo     Client editions ZIPs ..... %ROOT%dist\client-editions
echo ============================================================================================
echo.
rem V5.2.2: DARCL start-up pre-translation - the app already started it by itself; this shows the result (first pages of your last book, and whether GOOGLE_API_KEY works)
if exist "%ROOT%Prewarm_Last.bat" call "%ROOT%Prewarm_Last.bat"
rem V5.3.3.1: the POST-RUN hooks (hooks\post-run.d - 10-junit-run: RunAllJUNIT.bat by itself, hidden, LOW priority, only when a Java file changed; logs\junit-summary.txt)
if exist "%ROOT%scripts\Hooks.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\Hooks.ps1" -Root "%ROOT%." -Phase post-run
echo [9/10] Everything is running. Leave this window open.
echo        Press any key HERE to STOP everything.
pause >nul

:stopall
taskkill /fi "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1
echo.
echo [10/10] Stopping everything ...
rem V5.3.3.1: the PRE-STOP hooks (hooks\pre-stop.d - empty for now; put a numbered .bat / .ps1 there to run something before the services stop)
if exist "%ROOT%scripts\Hooks.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\Hooks.ps1" -Root "%ROOT%." -Phase pre-stop
if not defined JAVA_EXE set "JAVA_EXE=java"
if exist "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd" ( call "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd" ) else ( if exist "%ProgramData%\PdfVoiceAndGames\runtime\env.cmd" call "%ProgramData%\PdfVoiceAndGames\runtime\env.cmd" )   & rem V5.4.4: per-user first, an old machine-wide one second
if exist "%ED%\robot.jar" ( pushd "%ED%" & "%JAVA_EXE%" -jar robot.jar stop & popd )
rem Edition Studio (port 8100): found by its port AND by its program name, then a netstat fallback - so it stops however it was started
powershell -NoProfile -Command "$ids=@(); try { $ids += Get-NetTCPConnection -LocalPort 8100 -State Listen -ErrorAction Stop | ForEach-Object { $_.OwningProcess } } catch {}; try { $ids += Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*edition-studio*' } | ForEach-Object { $_.ProcessId } } catch {}; $ids | Where-Object { $_ -gt 0 } | Sort-Object -Unique | ForEach-Object { try { Stop-Process -Id $_ -Force -ErrorAction Stop } catch {} }"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":8100 " ^| findstr LISTENING') do taskkill /PID %%P /T /F >nul 2>&1
timeout /t 2 >nul
netstat -ano | findstr ":8100 " | findstr LISTENING >nul 2>&1
if errorlevel 1 ( echo Edition Studio stopped. ) else ( echo WARNING: Edition Studio is still answering on port 8100 - close its window "PDF Voice Edition Studio" by hand. )
rem V5.3: models downloaded during this session go into the vault too (background, low priority; skipped in a second when nothing changed)
rem V5.3 round 2: through Vault_Language_Models.bat - it first waits (max 60 s) until the app's Edge window is closed, so the LATEST / updated models are saved complete. Old line:
rem OLD V5.3: if exist "%ROOT%scripts\Vault_Language_Models.ps1" start "" /min /low powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%scripts\Vault_Language_Models.ps1" -Version "%APPVER%"
if exist "%ROOT%Vault_Language_Models.bat" start "" /min /low cmd /c ""%ROOT%Vault_Language_Models.bat" quiet"
rem V5.3.3.1: the POST-STOP hooks (hooks\post-stop.d - 10-vault-check: the two vault copies are checked, a deleted copy is put back)
if exist "%ROOT%scripts\Hooks.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\Hooks.ps1" -Root "%ROOT%." -Phase post-stop
echo Stopped.
timeout /t 3 >nul
endlocal
