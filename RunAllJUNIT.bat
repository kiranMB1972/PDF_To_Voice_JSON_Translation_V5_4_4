@echo off
setlocal enableextensions
title PDF To Voice JSON Translation - Run all JUnit test cases
rem ===========================================================================================
rem  V5.0.2 - NEW. Compiles (when needed) and RUNS the JUnit test cases of every Java part of the project, one part after the other, and ends with one table:
rem    games-service, coastal-language-service, language-service, the Camel JSON services (V5.0.1 + V5.0.2: lane, page cache, warm-up), the main application.
rem  A part that fails does not stop the others. Nothing is installed, no jar is built, no service is started or stopped - it is safe to run while the application runs.
rem  The detailed reports of each part are in  <part>\target\surefire-reports  (main application: target\surefire-reports).
rem  The browser tests (npm) are separate on purpose - they are not part of this file:  npm run test:js
rem  Uses YOUR Maven (MAVEN_HOME / M2_HOME / PATH) like Build_all.bat does - see scripts\select-maven.cmd.
rem  Set NOPAUSE=1 before calling to skip the final "press any key".
rem ===========================================================================================
cd /d "%~dp0"
call "%~dp0scripts\select-maven.cmd"
if errorlevel 1 (
  if not "%NOPAUSE%"=="1" pause
  exit /b 1
)

set "RESULT=%TEMP%\pdfvoice-junit-result.txt"
if exist "%RESULT%" del "%RESULT%"
set "BAD=0"
call :one "games-service"                    "%~dp0games-service\pom.xml"
call :one "coastal-language-service"         "%~dp0coastal-language-service\pom.xml"
call :one "language-service"                 "%~dp0language-service\pom.xml"
call :one "camel-json-services - 6 services" "%~dp0camel-json-services\pom.xml"
call :one "main application"                 "%~dp0pom.xml"

echo.
echo ===========================================================================================
echo   JUnit result
echo ===========================================================================================
if exist "%RESULT%" type "%RESULT%"
echo ===========================================================================================
if not "%BAD%"=="0" (
  echo   %BAD% part^(s^) with failing or non-compiling test cases. The [ERROR] lines above name the test.
  echo   Reports: ^<part^>\target\surefire-reports
  echo ===========================================================================================
  if not "%NOPAUSE%"=="1" pause
  exit /b 1
)
echo   All JUnit test cases passed.
echo ===========================================================================================
if not "%NOPAUSE%"=="1" pause
exit /b 0

:one
echo.
echo ===== Run test cases: %~1 =====
call "%MVNCMD%" -f %2 test -Dsurefire.failIfNoSpecifiedTests=false
if errorlevel 1 (
  >>"%RESULT%" echo   FAILED   %~1
  set /a BAD+=1
) else (
  >>"%RESULT%" echo   passed   %~1
)
exit /b 0
