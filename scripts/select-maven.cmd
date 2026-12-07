@echo off
rem ============================================================================================
rem  select-maven.cmd (V4.4) - picks the Maven to build with and sets MVNCMD for the calling .bat file.
rem  Order:
rem    1) %MAVEN_HOME%\bin\mvn.cmd   (or %M2_HOME%)  - your own Maven, any version from 3.6.3 (Maven 4 too)
rem    2) mvn.cmd found on PATH
rem    3) the Maven Wrapper mvnw.cmd (Maven 3.9.9, downloaded once) - used when 1 and 2 are missing, too old or broken
rem  Each candidate is TESTED by really starting Maven on this project ("validate" + the Maven-version rule in pom.xml),
rem  so a broken install (e.g. "Guice/MissingImplementation ... ArtifactHandlerManager") or Maven older than 3.6.3 is skipped.
rem  Overrides:  set USE_MAVEN_WRAPPER=1  (always the wrapper)     set MAVEN_STRICT=1  (stop instead of falling back)
rem ============================================================================================
set "ROOTDIR=%~dp0.."
for %%R in ("%ROOTDIR%") do set "ROOTDIR=%%~fR"
set "MVNCMD="

where java >nul 2>&1
if errorlevel 1 if not defined JAVA_HOME (
  echo Java was not found. Install JDK 21 ^(for example from adoptium.net^) and set JAVA_HOME.
  exit /b 1
)

if "%USE_MAVEN_WRAPPER%"=="1" goto use_wrapper

set "CAND="
if defined MAVEN_HOME if exist "%MAVEN_HOME%\bin\mvn.cmd" set "CAND=%MAVEN_HOME%\bin\mvn.cmd"
if not defined CAND if defined M2_HOME if exist "%M2_HOME%\bin\mvn.cmd" set "CAND=%M2_HOME%\bin\mvn.cmd"
if defined CAND call :probe "%CAND%" && goto found
set "CAND2="
for /f "delims=" %%M in ('where mvn.cmd 2^>nul') do if not defined CAND2 set "CAND2=%%M"
if defined CAND2 if /I not "%CAND2%"=="%CAND%" call :probe "%CAND2%" && goto found

if "%MAVEN_STRICT%"=="1" (
  echo No working Maven 3.6.3+ found in MAVEN_HOME / M2_HOME / PATH, and MAVEN_STRICT=1 forbids the wrapper.
  exit /b 1
)
if defined CAND echo Your Maven "%CAND%" did not start correctly or is older than 3.6.3 - using the Maven Wrapper instead.
if defined CAND echo   ^(the reason is in %TEMP%\pdfvoice-maven-check.log^)
if not defined CAND if defined CAND2 echo The Maven on PATH did not start correctly or is older than 3.6.3 - using the Maven Wrapper instead.

:use_wrapper
set "MVNCMD=%ROOTDIR%\mvnw.cmd"
echo Maven: Maven Wrapper ^(Maven 3.9.9, downloaded once into %USERPROFILE%\.m2\wrapper^)
exit /b 0

:found
for /f "tokens=3" %%V in ('call "%MVNCMD%" -v 2^>nul ^| findstr /B /C:"Apache Maven"') do set "MVNVER=%%V"
echo Maven: %MVNCMD%  ^(version %MVNVER%^)
exit /b 0

:probe
echo Checking Maven %~1 ...
call "%~1" -q -N -f "%ROOTDIR%\pom.xml" validate >"%TEMP%\pdfvoice-maven-check.log" 2>&1
if errorlevel 1 exit /b 1
set "MVNCMD=%~1"
exit /b 0
