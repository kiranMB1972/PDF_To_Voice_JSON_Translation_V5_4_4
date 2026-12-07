@echo off
rem @mode background  @priority low  @fail ignore
rem After every build: the JUnit test cases of every Java part are compiled (BuildAllJUNIT.bat) - V5.3.3.2 fix: in the BACKGROUND at low priority, so the start is not
rem delayed; the result is in logs\junit-compile.log. A problem is reported there, the built application stays usable.
if "%SKIP_JUNIT%"=="1" exit /b 0
timeout /t 300 /nobreak >nul
set "NOPAUSE=1"
if not exist "%WEBNINE_ROOT%\logs" mkdir "%WEBNINE_ROOT%\logs"
call "%WEBNINE_ROOT%\BuildAllJUNIT.bat" > "%WEBNINE_ROOT%\logs\junit-compile.log" 2>&1
if errorlevel 1 echo WARNING: some JUnit test cases do not compile - the application itself is built. Read the [ERROR] lines above.
exit /b 0
