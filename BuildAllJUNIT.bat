@echo off
setlocal enableextensions
title PDF To Voice JSON Translation - Build all JUnit test cases (compile only)
rem ===========================================================================================
rem  V5.0.2 - NEW. Compiles the JUnit test cases of EVERY Java part of the project, without running them and without building the jars:
rem    games-service, coastal-language-service, language-service, the Camel JSON services (V5.0.1 + V5.0.2: lane, page cache, warm-up), the main application.
rem  Build_all.bat is not touched and stays fast (it skips the tests). Run the tests themselves with RunAllJUNIT.bat.
rem  Uses YOUR Maven (MAVEN_HOME / M2_HOME / PATH) like Build_all.bat does - see scripts\select-maven.cmd.
rem  Set NOPAUSE=1 before calling to skip the final "press any key".
rem ===========================================================================================
cd /d "%~dp0"
call "%~dp0scripts\select-maven.cmd"
if errorlevel 1 (
  if not "%NOPAUSE%"=="1" pause
  exit /b 1
)

set "FAILED="
set "COUNT=0"
call :one "games-service"                  "%~dp0games-service\pom.xml"
call :one "coastal-language-service"       "%~dp0coastal-language-service\pom.xml"
call :one "language-service"               "%~dp0language-service\pom.xml"
call :one "camel-json-services - 6 services" "%~dp0camel-json-services\pom.xml"
call :one "main application"               "%~dp0pom.xml"

echo.
echo ===========================================================================================
if defined FAILED (
  echo   TEST CASES DID NOT COMPILE in:%FAILED%
  echo   Read the first [ERROR] line above for that part.
  echo ===========================================================================================
  if not "%NOPAUSE%"=="1" pause
  exit /b 1
)
echo   All JUnit test cases compiled - %COUNT% parts. Run them with RunAllJUNIT.bat
echo ===========================================================================================
if not "%NOPAUSE%"=="1" pause
exit /b 0

:one
echo.
echo ===== Compile test cases: %~1 =====
call "%MVNCMD%" -f %2 -q test-compile
if errorlevel 1 (
  set "FAILED=%FAILED% [%~1]"
) else (
  set /a COUNT+=1
)
exit /b 0
