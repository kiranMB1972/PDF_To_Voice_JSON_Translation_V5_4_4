@echo off
rem ============================================================================================
rem  Prewarm_Last.bat  (V5.2.2, NEW)  -  DARCL START-UP PRE-TRANSLATION, the result on screen.
rem    The application starts the job by itself the moment it is up (no click needed). This file only asks for the result and prints it:
rem    the first 2 pages of the last PDF used (else the heaviest recent PDF in Downloads), in the last 2 languages chosen, kept on this PC
rem    (%LOCALAPPDATA%\PdfVoiceAndGames\prewarm) - so "Reading now" shows page 1 at once when that file is opened.
rem    It also tells you plainly whether your online translator key (GOOGLE_API_KEY) works.
rem    Called by Application_run.bat, Application_run_with_RabbitMQ.bat and Run_All.bat. Double-click it any time while the app runs.
rem ============================================================================================
setlocal
if exist "%~dp0scripts\Prewarm_Last.ps1" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Prewarm_Last.ps1" %*
endlocal
