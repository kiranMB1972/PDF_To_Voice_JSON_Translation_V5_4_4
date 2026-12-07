@echo off
rem ADMIN, once, with internet: builds offline-bundle\ (Java 21, Maven, Node.js, all Maven dependencies of the poms, npm cache; add -WithDocker for the Docker installer; add -Verify to prove it).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Make_Offline_Bundle.ps1" -Root "%~dp0." %*
pause
