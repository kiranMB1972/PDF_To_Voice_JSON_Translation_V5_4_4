@echo off
setlocal
title PDF To Voice JSON Translation - Build all (Maven + npm)
rem ===========================================================================================
rem  Builds everything with the two build tools:
rem    npm    installed by this build into .node (Node.js 20 LTS): old-Edge check, browser tests, React workbench build
rem    Maven  (JDK 21 + Maven 3.9)  builds the Games microservice, the Coastal Language microservice, then the main app
rem  Options (set before calling):   set SKIP_NPM=1   skips the whole npm step     set SKIP_MVN_TESTS=0 also runs the Java tests (slower)
rem ===========================================================================================
cd /d "%~dp0"
rem V5.3.3.1: the PRE-BUILD hooks (hooks\pre-build.d - 10-vault-restore: with no internet the libraries kept in the WebNine Vault are put back first)
if exist "%~dp0scripts\Hooks.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Hooks.ps1" -Root "%~dp0." -Phase pre-build

rem V4.4: uses YOUR Maven (MAVEN_HOME / M2_HOME / PATH, any version from 3.6.3) and falls back to the Maven Wrapper
rem only when it is missing, too old or broken. See scripts\select-maven.cmd.
call "%~dp0scripts\select-maven.cmd"
if errorlevel 1 (
  pause
  exit /b 1
)

rem V4.4.4.3 update: npm is INSTALLED BY THE BUILD (Maven profile "npm"): Node.js + npm are downloaded once into the folder .node of this project
rem (nothing is installed on the PC, no admin rights) and then used for: npm install, the old-Edge check of every script, the browser tests and the
rem React "Non text contents view" (workbench). A Node.js already on the PC is not needed and not touched.
rem V4.4.4.4.2: a build that was killed half-way can leave a corrupted maven-metadata-local.xml (null bytes) in the local Maven repository -
rem the install step then fails with "Could not parse metadata". These files are only a local index and Maven re-creates them, so they are removed first.
for %%F in ("%USERPROFILE%\.m2\repository\com\org\maven-metadata-local.xml" "%USERPROFILE%\.m2\repository\com\org\pdf-voice-and-games\maven-metadata-local.xml" "%USERPROFILE%\.m2\repository\com\org\games\maven-metadata-local.xml") do if exist %%F del /q %%F >nul 2>&1
for /d %%D in ("%USERPROFILE%\.m2\repository\com\org\*") do if exist "%%D\maven-metadata-local.xml" del /q "%%D\maven-metadata-local.xml" >nul 2>&1
for /d %%D in ("%USERPROFILE%\.m2\repository\com\org\games\*") do if exist "%%D\maven-metadata-local.xml" del /q "%%D\maven-metadata-local.xml" >nul 2>&1
rem V4.4.4.4.2: use the Node.js + npm already installed on this PC (version 18 or newer) - no private copy is unpacked into .node (that unpack hung on slow / virus-scanned drives).
rem Only when node / npm are missing (or too old) the build downloads its own Node 20 as before.
set "SYSNODE="
where node >nul 2>&1 && where npm >nul 2>&1 && node -e "process.exit(parseInt(process.versions.node)>=18?0:1)" >nul 2>&1 && set "SYSNODE=1"
if "%SKIP_NPM%"=="1" goto afternpm
rem V5.2 (NEW, added only - the npm steps below are unchanged): SELF-HEAL of a damaged node_modules.
rem A build window closed half-way, an antivirus quarantine or a copied folder can leave node_modules incomplete (example: "Cannot find module
rem ...node_modules\acorn\dist\acorn.js"), and "npm install" then says "up to date" without repairing it. A finished install leaves the marker file
rem node_modules\.webnine-install-ok ; when the marker is missing or a package needed by the build cannot be found, node_modules is deleted and installed fresh.
call :healnodemodules
if "%NM_LOCKED%"=="1" exit /b 1
if not "%SYSNODE%"=="1" goto privatenpm
echo ===== npm: using the Node.js already on this PC =====
for /f %%v in ('node -v') do echo node %%v
for /f %%v in ('npm -v') do echo npm %%v
pushd "%~dp0"
call npm install --no-audit --no-fund
if errorlevel 1 goto sysnpmfail
rem V5.2: the install finished - leave the marker for the self-heal check of the next build
> "%~dp0node_modules\.webnine-install-ok" echo %DATE% %TIME%
call npm run check:oldedge
if errorlevel 1 goto sysnpmfail
call npm run build:web
if errorlevel 1 goto sysnpmfail
popd
goto afternpm
:sysnpmfail
popd
echo.
echo NPM STEP FAILED - look above. To build without npm ^(the ready-built workbench shipped in this folder is used^):  set SKIP_NPM=1   then run this file again.
pause
exit /b 1
:privatenpm
echo ===== npm: installing Node.js + npm into .node, then old-Edge check, browser tests, workbench build =====
call "%MVNCMD%" -f "%~dp0pom.xml" -Pnpm generate-resources
if errorlevel 1 (
  echo.
  echo NPM STEP FAILED - look above: Node.js could not be downloaded from nodejs.org ^(no internet?^), or a check / test failed.
  echo To build without npm ^(the ready-built workbench shipped in this folder is used^):  set SKIP_NPM=1   then run this file again.
  pause
  exit /b 1
)
rem V5.2: the private npm install finished - leave the marker for the self-heal check of the next build
if exist "%~dp0node_modules\" > "%~dp0node_modules\.webnine-install-ok" echo %DATE% %TIME%
:afternpm

set "MVN_FLAGS=-DskipTests"
if "%SKIP_MVN_TESTS%"=="0" set "MVN_FLAGS="

echo ===== Maven: Games microservice =====
call "%MVNCMD%" -f "%~dp0games-service\pom.xml" -U clean install %MVN_FLAGS%
if errorlevel 1 (
  echo GAMES SERVICE BUILD FAILED
  pause
  exit /b 1
)
echo ===== Maven: Coastal Language microservice =====
call "%MVNCMD%" -f "%~dp0coastal-language-service\pom.xml" -U clean install %MVN_FLAGS%
if errorlevel 1 (
  echo WARNING: the Coastal Language service did not build ^(it is optional - needs Spring Boot 3.5 + Spring AI from Maven Central^). The main app is built anyway.
)
echo ===== Maven: Language service =====
rem V4.4.4.4.2: this service was started by Application_run.bat through spring-boot:run, so Build_all never made its JAR - and an edition (Make_Edition.bat) needs the JAR.
call "%MVNCMD%" -f "%~dp0language-service\pom.xml" -U clean install %MVN_FLAGS%
if errorlevel 1 (
  echo WARNING: the Language service did not build. The main app is built anyway, but Make_Edition.bat needs this JAR.
)
rem Changes only for 'Translate JSON & speak', 'Translate all pages in background' buttons microservices
echo ===== Maven: Camel JSON services ^(V5.0.1 - folder camel-json-services: gateway 8098, translator 8099, cache 8101; V5.0.2 - lane 8102, page cache 8103, warm-up 8104^) =====
rem Used ONLY by "Translate JSON & speak" and "Translate all pages in background". Optional: when it does not build, those two buttons work as before with Edge.
call "%MVNCMD%" -f "%~dp0camel-json-services\pom.xml" -U clean package %MVN_FLAGS%
if errorlevel 1 (
  echo WARNING: the Camel JSON services did not build ^(optional - needs Apache Camel 4.8 from Maven Central^). The main app is built anyway.
)
echo ===== Maven: main app =====
rem V4.4.4.4 (round 2): -Dmaven.install.skip=true - a damaged maven-metadata-local.xml in the PC's .m2 folder (blank bytes) made the LAST step "install" fail although the app was built; the app starts from this folder, it does not need the copy in .m2. Old line: call "%MVNCMD%" -f "%~dp0pom.xml" -U clean install %MVN_FLAGS%
call "%MVNCMD%" -f "%~dp0pom.xml" -U clean install %MVN_FLAGS% -Dmaven.install.skip=true
if errorlevel 1 (
  echo MAIN APP BUILD FAILED
  pause
  exit /b 1
)
echo.
echo ALL BUILDS SUCCESS. Start with Application_run.bat ^(or Application_run_with_RabbitMQ.bat^), stop with Stop_Application.bat
rem V5.3.3.1 (owner: only Build_all.bat and Run_All.bat are pressed by hand - everything else runs by itself): the POST-BUILD hooks, hooks\post-build.d
rem   (10-junit-compile = BuildAllJUNIT.bat, never stops the build; 20-vault-refresh = the WebNine Vault in the background, LOW priority). Runner: scripts\Hooks.ps1
if exist "%~dp0scripts\Hooks.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Hooks.ps1" -Root "%~dp0." -Phase post-build
if not defined SKIP_EDITION (
  echo ===== Edition template ^(for Edition Studio^) =====
  set "WASNOPAUSE=%NOPAUSE%"
  set "NOPAUSE=1"
  call "%~dp0Make_Edition.bat" general
  set "NOPAUSE=%WASNOPAUSE%"
)
if not defined NOPAUSE pause
endlocal
rem V5.2: end of the build - the subroutine below runs only when it is called
goto :eof

rem ===========================================================================================
rem V5.2 (NEW): :healnodemodules - called once before the npm step (see above). Never touches anything outside node_modules.
rem ===========================================================================================
:healnodemodules
if not exist "%~dp0node_modules\" goto :eof
set "NM_BAD="
set "NM_LOCKED="
if not exist "%~dp0node_modules\.webnine-install-ok" set "NM_BAD=the last npm install did not finish (window closed / stopped half-way)"
if not defined NM_BAD if "%SYSNODE%"=="1" (
  pushd "%~dp0"
  node -e "['acorn','es-check/package.json','jsdom','fake-indexeddb'].forEach(function(m){require.resolve(m)})" >nul 2>&1
  if errorlevel 1 set "NM_BAD=a package needed by the build is missing or broken"
  popd
)
if not defined NM_BAD goto :eof
echo.
echo ===== npm SELF-HEAL: node_modules is damaged - %NM_BAD% =====
echo       Deleting node_modules and installing it fresh ^(needs internet, 1-3 minutes^) ...
rmdir /s /q "%~dp0node_modules" >nul 2>&1
if exist "%~dp0node_modules\" (
  echo       Could not delete every file - is the project open in another program, or an antivirus scanning it? Retrying once ...
  timeout /t 5 /nobreak >nul
  rmdir /s /q "%~dp0node_modules" >nul 2>&1
)
if exist "%~dp0node_modules\" (
  echo       node_modules is still locked. Close IntelliJ / VS Code / Explorer windows on this folder, delete node_modules by hand, run this file again.
  echo       Or build without npm:  set SKIP_NPM=1   then run this file again.
  pause
  set "NM_LOCKED=1"
  goto :eof
)
if "%SYSNODE%"=="1" call npm cache verify >nul 2>&1
echo       Old node_modules removed - the normal npm install below now starts clean.
echo.
goto :eof
