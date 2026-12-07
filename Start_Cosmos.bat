@echo off
rem ============================================================================================
rem  V5.3.0 - COSMOS service (optional pass-time) - its own small Java server, port 8106, NOTHING else needed (JDK only, no Maven).
rem  Starts ONLY when the Admin switched "Cosmos pass-time" on (config\features.properties: cosmos-enabled=true). Otherwise this file does nothing at all.
rem  Hidden, low priority, capped memory; async / virtual threads inside. The reader (8089) and the Camel services never wait for it.
rem  Called by Run_All.bat / Application_run*.bat / ApplicationRun.bat (one line each) and by hand. Stop_Application.bat stops it (port 8106).
rem ============================================================================================
setlocal
cd /d "%~dp0"
findstr /B /I /C:"cosmos-enabled=true" "config\features.properties" >nul 2>&1
if errorlevel 1 exit /b 0
powershell -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient('127.0.0.1',8106);$c.Close();exit 0}catch{exit 1}" >nul 2>&1
if not errorlevel 1 exit /b 0
set "JBIN="
if defined JAVA_HOME if exist "%JAVA_HOME%\bin\javac.exe" set "JBIN=%JAVA_HOME%\bin\"
if not exist "cosmos-service\out\CosmosServer.class" (
  "%JBIN%javac" -d "cosmos-service\out" "cosmos-service\CosmosServer.java" >nul 2>&1
  if errorlevel 1 exit /b 0
)
rem V5.4 (Log check): Cosmos writes to logs\cosmos-service.log (it was only in a hidden console). Old line:
rem start "" /min /low "%JBIN%java" -Xms8m -Xmx48m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xss256k -cp "cosmos-service\out" CosmosServer "cosmos-service" 8106
if not exist "logs" mkdir "logs"
start "" /min /low cmd /c ""%JBIN%java" -Xms8m -Xmx48m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xss256k -cp "cosmos-service\out" CosmosServer "cosmos-service" 8106 >> "logs\cosmos-service.log" 2>&1"
exit /b 0
