@echo off
setlocal
title PDF Voice And Games - launcher
rem ============================================================================================
rem  PDF Voice And Games - one click start (Windows 10 / 11)
rem    1) the Games microservice  (own window, port 8095) and the Coastal Language microservice (own window, port 8097)
rem    2) the main app            (own window, port 8089)
rem    3) waits until http://localhost:8089 answers, then opens Microsoft Edge ONCE
rem  Translation works without Ollama (free online translator). Stop_Application.bat stops everything.
rem ============================================================================================
cd /d "%~dp0"
rem V5.3.0: the optional Cosmos pass-time server (starts only when the Admin switched it on; hidden, low priority)
if exist "%~dp0Start_Cosmos.bat" call "%~dp0Start_Cosmos.bat"
rem V5.3: close a leftover "Edge language packs" report window of an EARLIER run (an elevated one is titled "Administrator: Edge language packs")
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator:  Edge language packs*" >nul 2>&1
taskkill /F /T /FI "IMAGENAME eq cmd.exe" /FI "WINDOWTITLE eq Administrator: Edge language packs*" >nul 2>&1
rem V4.4.4.4.5 - LIGHT START: one JVM per service (no forked child = no orphan), capped memory, cheap GC; stale leftovers of an earlier run are stopped first.
set "MAVEN_OPTS=-Xms48m -Xmx512m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Dspring.jmx.enabled=false"
if exist "%~dp0scripts\Reap_Stale.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Reap_Stale.ps1" -Root "%~dp0."
rem V4.4: uses YOUR Maven (MAVEN_HOME / M2_HOME / PATH, any version from 3.6.3) and falls back to the Maven Wrapper
rem only when it is missing, too old or broken. See scripts\select-maven.cmd.
call "%~dp0scripts\select-maven.cmd"
if errorlevel 1 (
  pause
  exit /b 1
)

echo Starting the Games microservice in its own window ...
start "Games microservice (8095)" cmd /k "cd /d %~dp0 && call "%MVNCMD%" -q -f games-service\pom.xml spring-boot:run -Dspring-boot.run.fork=false"

echo Starting the Coastal Language microservice (Tulu, Sanskrit, Konkani, Arabic, Persian) in its own window ...
start "Coastal Language service (8097)" cmd /k "cd /d %~dp0 && call "%MVNCMD%" -q -f coastal-language-service\pom.xml spring-boot:run -Dspring-boot.run.fork=false"

echo Starting the Language service (dictionary, picture reading) in its own window ...
start "Language service (8096)" cmd /k "cd /d %~dp0 && call "%MVNCMD%" -q -f language-service\pom.xml spring-boot:run -Dspring-boot.run.fork=false"

rem Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices
rem V5.0.1: the Camel JSON services (only for "Translate JSON & speak" / "Translate all pages in background") - started when Build_all.bat built them
for %%S in (camel-json-cache:8101 camel-json-translator:8099 camel-json-gateway:8098) do for /f "tokens=1,2 delims=:" %%A in ("%%S") do (
  if exist "%~dp0camel-json-services\%%A\target\%%A.jar" (
    echo Starting %%A ^(%%B^) in its own window ...
    start "Camel JSON %%A (%%B)" /min cmd /k "cd /d %~dp0 && java -Xmx192m -XX:+UseSerialGC -jar camel-json-services\%%A\target\%%A.jar"
  )
)
rem Changes only for the new Camel microservices (V5.0.2): long-job lane 8102, document page cache 8103, model warm-up 8104 - each a separate service, started only when its jar was built
for %%S in (camel-json-lane:8102 camel-json-doccache:8103 camel-json-warmup:8104) do for /f "tokens=1,2 delims=:" %%A in ("%%S") do (
  if exist "%~dp0camel-json-services\%%A\target\%%A.jar" (
    echo Starting %%A ^(%%B^) in its own window ...
    start "Camel JSON %%A (%%B)" /min cmd /k "cd /d %~dp0 && java -Xmx112m -XX:+UseSerialGC -jar camel-json-services\%%A\target\%%A.jar"
  )
)
echo Starting PDF Voice And Games ... (first start downloads libraries, please wait)
rem The batch file opens the browser itself, so the Java launcher is switched off for this run.
set "APP_AUTO_OPEN_BROWSER=false"
start "PDF Voice And Games (8089)" cmd /k "cd /d %~dp0 && call "%MVNCMD%" -q spring-boot:run -Dspring-boot.run.fork=false"

echo Waiting for http://localhost:8089 ...
set /a TRIES=0
:wait
set /a TRIES+=1
netstat -ano | findstr /R /C:":8089 .*LISTENING" >nul 2>&1
if not errorlevel 1 goto ready
if %TRIES% GEQ 120 goto timeout
timeout /t 2 /nobreak >nul
goto wait

:timeout
echo.
echo The application did not start within 4 minutes. Look at the "PDF Voice And Games (8089)" window for the error.
pause
exit /b 1

:ready
timeout /t 2 /nobreak >nul
set "EDGE="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe" set "EDGE=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"
rem Own small Edge profile so Stop_Application.bat can close just this window (the folder name must keep "PdfVoiceAndGames").
rem V4.4.4.1: ONE permanent home for Edge's profile (and every language model it downloads) that every version shares, so the nine models are downloaded ONCE per PC - not again
rem for each new version folder. Set PDFVOICE_PROFILE_DIR to use another drive. The folder name must keep "PdfVoiceAndGames" (Stop_Application finds the window by it).
set "PROFILE=%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile"
if defined PDFVOICE_PROFILE_DIR set "PROFILE=%PDFVOICE_PROFILE_DIR%"
rem Changes only for the language-model folder (V5.0.2): the models live in .\language-models (hidden, read-only marker, shipped empty, refilled on use). If the folder cannot be used the old per-user profile above is kept.
rem V5.0.3: the models get ONE permanent home outside every release folder (+ a hidden backup that is restored by itself) - see Models_Home.bat.
rem          V5.0.2 kept them in .\language-models of the release folder: replacing the folder deleted them. Old V5.0.2 lines kept below as comments.
rem OLD V5.0.2: if not defined PDFVOICE_PROFILE_DIR if exist "%~dp0Protect_Models.bat" call "%~dp0Protect_Models.bat" quiet && set "PROFILE=%~dp0language-models\PdfVoiceAndGames\edge-profile"
rem OLD V5.0.2: if not defined PDFVOICE_PROFILE_DIR if exist "%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile\Local State" if not exist "%PROFILE%\Local State" if /i "%PROFILE%"=="%~dp0language-models\PdfVoiceAndGames\edge-profile" call :takeover "%LOCALAPPDATA%\PdfVoiceAndGames\edge-profile"
rem OLD V5.0.2: if not exist "%PROFILE%\Local State" (
rem OLD V5.0.2:   rem V4.4.4.2: take over the models of an earlier version folder WITHOUT copying gigabytes (the copy made the start very slow): on the same drive the folder is simply MOVED (instant);
rem OLD V5.0.2:   rem on another drive it is used where it is, this one time.
rem OLD V5.0.2:   for /d %%D in ("%~dp0..\PDF_To_Voice_JSON_Translation_*" "%~dp0.") do if exist "%%~D\language-models\PdfVoiceAndGames\edge-profile\Local State" if not exist "%PROFILE%\Local State" call :takeover "%%~D\language-models\PdfVoiceAndGames\edge-profile"
rem OLD V5.0.2: )
rem V5.2.1: helper services run at below-normal CPU priority so Edge + the main app stay responsive on a slow PC (silent, harmless if not allowed)
if exist "%~dp0scripts\Calm_Cpu.ps1" start "" /min powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0scripts\Calm_Cpu.ps1"
call "%~dp0Models_Home.bat"
if not exist "%PROFILE%" mkdir "%PROFILE%"
rem V4.4.4 round 2: only the NEW Chromium Edge is used (never Chrome). The old "microsoft-edge:" protocol opens the OLD Edge Legacy on Windows 10, which cannot run this page.
if defined EDGE (
  echo Opening Microsoft Edge ...
  rem V4.4.4.3: Edge must not bring back the tabs of the last (force-closed) run - that is where the 2nd and 3rd tab came from. Models and sign-ins stay untouched.
  if exist "%PROFILE%\Default\Sessions" rmdir /s /q "%PROFILE%\Default\Sessions" >nul 2>&1
  for %%F in ("Current Session" "Current Tabs" "Last Session" "Last Tabs") do if exist "%PROFILE%\Default\%%~F" del /q "%PROFILE%\Default\%%~F" >nul 2>&1
  rem V5.2.6: never a second Edge window - if the application's own window is already open, nothing new is opened
  ver >nul
  if exist "%~dp0scripts\Edge_Window_Open.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Edge_Window_Open.ps1" >nul 2>&1
  if errorlevel 7 ( echo The application window is already open in Microsoft Edge - not opening a second one. ) else (
    start "" "%EDGE%" --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check --disable-session-crashed-bubble --hide-crash-restore-bubble --start-maximized --autoplay-policy=no-user-gesture-required --new-window http://localhost:8089
  )
) else (
  echo.
  echo *** The new Microsoft Edge was not found. This application runs in Microsoft Edge only. ***
  echo Install the free new Microsoft Edge from https://www.microsoft.com/edge  then open http://localhost:8089 in it.
  start "" "https://www.microsoft.com/edge"
)
echo.
rem V5.2.2: DARCL start-up pre-translation - the app already started it by itself; this shows the result (first pages of your last book, and whether GOOGLE_API_KEY works)
if exist "%~dp0Prewarm_Last.bat" call "%~dp0Prewarm_Last.bat"
echo Running. To stop everything and close the browser window, double-click Stop_Application.bat
timeout /t 5 >nul
endlocal

goto :eof
:takeover
if /i "%~d1"=="%~d0" (
  if not exist "%LOCALAPPDATA%\PdfVoiceAndGames" mkdir "%LOCALAPPDATA%\PdfVoiceAndGames"
  if exist "%PROFILE%" rmdir "%PROFILE%" 2>nul
  echo Re-using the language models downloaded earlier ...
  move "%~1" "%PROFILE%" >nul 2>&1
) else (
  echo Re-using the language models downloaded earlier - other drive, used in place this time ...
  set "PROFILE=%~1"
)
goto :eof
