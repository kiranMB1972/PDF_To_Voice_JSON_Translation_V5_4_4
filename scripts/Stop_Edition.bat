@echo off
cd /d "%~dp0"
set "JAVA_EXE=java"
if exist "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd" call "%LOCALAPPDATA%\PdfVoiceAndGames\runtime\env.cmd"
if not defined JAVA_EXE set "JAVA_EXE=java"
"%JAVA_EXE%" -jar "%~dp0robot.jar" stop
rem V5.0.3: refresh the hidden backup of the language models after the stop
if exist "%~dp0Models_Home.bat" call "%~dp0Models_Home.bat" backup
rem V5.3 round 2: Edge is closed now - the LATEST language models (downloaded or updated by Edge during this session) go into the vault ZIP
rem               %USERPROFILE%\MS_Edge_VoiceModelsBackup_<version>.ZIP  (hidden, low priority; about 1 s when nothing changed)
if exist "%~dp0Vault_Language_Models.bat" start "" /min /low cmd /c ""%~dp0Vault_Language_Models.bat" quiet"
