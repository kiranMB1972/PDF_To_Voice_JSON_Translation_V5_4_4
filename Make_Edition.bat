@echo off
setlocal
rem ============================================================================================
rem  V4.4.4.4.2 - ADMIN: make a plug-and-play runnable build for one client.
rem    Make_Edition.bat school        (or elders, youth, general, or your own config\editions\<name>.properties)
rem  Add the word  offline  (Make_Edition.bat school offline) to carry the whole offline-bundle inside the edition.
rem  Run Build_all.bat once first (it makes the 4 JARs). Result: dist\PDF_Voice_<name>\  - zip that folder
rem  and give it to the client. The client only double-clicks Application_run.bat (needs Java 21 only).
rem  Client-specific settings live in dist\PDF_Voice_<name>\config\ (application.properties, blocked-words.txt).
rem ============================================================================================
set "ED=%~1"
if "%ED%"=="" set "ED=general"
set "ROOT=%~dp0"
if not exist "%ROOT%config\editions\%ED%.properties" (
  echo No such edition: config\editions\%ED%.properties
  echo Available:& dir /b "%ROOT%config\editions"
  pause & exit /b 1
)
set "OUT=%ROOT%dist\PDF_Voice_%ED%"
set "MAIN=%ROOT%target\pdf-voice-and-games-5.1.0.jar"
if not exist "%ROOT%robot\robot.jar" ( echo robot\robot.jar is missing. & pause & exit /b 1 )
for %%J in ("%MAIN%" "%ROOT%games-service\target\games-service-*.jar" "%ROOT%coastal-language-service\target\coastal-language-service-*.jar" "%ROOT%language-service\target\language-service-*.jar") do (
  if not exist %%J ( echo Missing %%J - run Build_all.bat first. & pause & exit /b 1 )
)
if exist "%OUT%" rmdir /s /q "%OUT%"
mkdir "%OUT%\config"
copy /y "%MAIN%" "%OUT%\pdf-voice.jar" >nul
for %%S in (games-service coastal-language-service language-service) do (
  for %%F in ("%ROOT%%%S\target\%%S-*.jar") do if /i not "%%~xF"==".original" copy /y "%%F" "%OUT%\%%S.jar" >nul
)
rem Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices
rem V5.0.1: the Camel JSON services (optional - copied when Build_all.bat built them; the robot starts them only when their jar is here)
rem Changes only for the new Camel microservices (V5.0.2): + camel-json-lane camel-json-doccache camel-json-warmup
for %%S in (camel-json-cache camel-json-translator camel-json-gateway camel-json-lane camel-json-doccache camel-json-warmup) do if exist "%ROOT%camel-json-services\%%S\target\%%S.jar" copy /y "%ROOT%camel-json-services\%%S\target\%%S.jar" "%OUT%\%%S.jar" >nul
copy /y "%ROOT%config\editions\%ED%.properties" "%OUT%\config\application.properties" >nul
copy /y "%ROOT%config\blocked-words.txt" "%OUT%\config\blocked-words.txt" >nul
copy /y "%ROOT%scripts\Application_run_jar.bat" "%OUT%\Application_run.bat" >nul
copy /y "%ROOT%scripts\Prepare_Prerequisites.ps1" "%OUT%\Prepare_Prerequisites.ps1" >nul
copy /y "%ROOT%config\prerequisites.properties" "%OUT%\config\prerequisites.properties" >nul
copy /y "%ROOT%config\robot.properties" "%OUT%\config\robot.properties" >nul
copy /y "%ROOT%robot\robot.jar" "%OUT%\robot.jar" >nul
copy /y "%ROOT%scripts\Stop_Edition.bat" "%OUT%\Stop_Edition.bat" >nul
rem V5.0.3: re-opens the 8089 window in Edge when it was closed by mistake (servers keep running)
if exist "%ROOT%open 8089PortBrowserWindow.bat" copy /y "%ROOT%open 8089PortBrowserWindow.bat" "%OUT%\open 8089PortBrowserWindow.bat" >nul
rem V5.0.3: one permanent home + hidden backup for the Edge language models
copy /y "%ROOT%Models_Home.bat" "%OUT%\Models_Home.bat" >nul
if exist "%ROOT%Models_Report.bat" copy /y "%ROOT%Models_Report.bat" "%OUT%\Models_Report.bat" >nul
if exist "%ROOT%scripts\Models_Report.ps1" ( if not exist "%OUT%\scripts" mkdir "%OUT%\scripts" & copy /y "%ROOT%scripts\Models_Report.ps1" "%OUT%\scripts\Models_Report.ps1" >nul )
rem V5.3: the language-model vault scripts (Models_Home.bat restores from %USERPROFILE%\MS_Edge_VoiceModelsBackup_*.ZIP when the models were deleted)
for %%V in (Restore_From_Vault.ps1 Vault_Language_Models.ps1) do if exist "%ROOT%scripts\%%V" ( if not exist "%OUT%\scripts" mkdir "%OUT%\scripts" & copy /y "%ROOT%scripts\%%V" "%OUT%\scripts\%%V" >nul )
rem V5.3 round 2: the after-close vault batch file (Stop_Edition.bat calls it) + the Edge-window check it waits on
if exist "%ROOT%Vault_Language_Models.bat" copy /y "%ROOT%Vault_Language_Models.bat" "%OUT%\Vault_Language_Models.bat" >nul
if exist "%ROOT%scripts\Edge_Window_Open.ps1" ( if not exist "%OUT%\scripts" mkdir "%OUT%\scripts" & copy /y "%ROOT%scripts\Edge_Window_Open.ps1" "%OUT%\scripts\Edge_Window_Open.ps1" >nul )
if exist "%ROOT%bundled-runtimes\*.zip" ( mkdir "%OUT%\runtimes" & copy /y "%ROOT%bundled-runtimes\*.zip" "%OUT%\runtimes\" >nul & echo Offline Java included. ) else echo No bundled Java: the client PC downloads it on first start ^(run Fetch_Runtimes.bat to bundle it^).
rem V5.3.3.3: the raw offline-bundle\ is no longer kept in the project folder (size) - unpacked from the shared vault store just for this copy
if /i "%~2"=="offline" if not exist "%ROOT%offline-bundle\m2-repo" if exist "%ROOT%scripts\WebNine_Vault.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\WebNine_Vault.ps1" -Root "%ROOT%." -Mode Bundle
if /i "%~2"=="offline" if exist "%ROOT%offline-bundle" ( echo Copying the whole offline bundle into the edition - this can be large... & xcopy /e /i /y /q "%ROOT%offline-bundle" "%OUT%\offline" >nul )
copy /y "%ROOT%scripts\prepare_prerequisites.sh" "%OUT%\prepare_prerequisites.sh" >nul
copy /y "%ROOT%scripts\run.sh" "%OUT%\run.sh" >nul
> "%OUT%\README.txt" echo PDF Voice And Games - %ED% edition. Double-click Application_run.bat (Windows) or run ./run.sh (Linux/Mac): missing Java 21 is installed for you into your own user folder on the first start (internet needed once). Stop_Application.bat closes everything.
>> "%OUT%\README.txt" echo Administrator: config\application.properties = audiences and narrator styles of this edition; config\blocked-words.txt = pages with these words are skipped.
echo.
echo Done: %OUT%
echo Zip that folder and send it to the client.
rem V4.4.4.4.2: the "general" edition is the TEMPLATE of Edition Studio - remember where it is in the Windows environment (your user variables, no administrator needed)
if /i "%ED%"=="general" (
  setx STUDIO_TEMPLATE_DIR "%OUT%" >nul
  setx STUDIO_OUTPUT_DIR "%ROOT%dist\client-editions" >nul
  set "STUDIO_TEMPLATE_DIR=%OUT%"
  echo Saved in Windows: STUDIO_TEMPLATE_DIR=%OUT%
)
if not defined NOPAUSE pause
