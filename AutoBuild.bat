@echo off
setlocal
title PDF To Voice JSON Translation V4.4.4 - AutoBuild
rem ============================================================================================
rem  AutoBuild.bat (V4.4.4) - ONE click builds everything. Nothing to type.
rem    npm   : browser tests (skipped automatically when Node.js is not installed)
rem    Maven : through the Maven Wrapper (mvnw.cmd -> Maven 3.9.9), Games microservice + main app
rem  Afterwards: ApplicationRun.bat starts everything, StopApplication.bat stops everything.
rem ============================================================================================
cd /d "%~dp0"
call "%~dp0Build_all.bat"
endlocal
