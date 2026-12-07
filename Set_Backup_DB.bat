@echo off
rem V5.3.0 - OPTIONAL backup login database (used only when Aiven is down). Nothing is hardcoded or sent anywhere else.
rem 1) Create a free MySQL-compatible online DB yourself (e.g. TiDB Cloud Serverless, or any free MySQL host) and copy its host, port, database, user, password.
rem 2) Run this file once. The values are kept as Windows user environment variables FALLBACK_DB_URL / FALLBACK_DB_USER / FALLBACK_DB_PASSWORD.
rem 3) Log in once as Admin while Aiven is up - the admin password hash (BCrypt, never the password) is then copied to the backup DB and to a local cache file.
rem Restart the application after running this file.
setlocal
set "H="
set /p "H=  Backup DB host: "
set "P=4000"
set /p "P=  Port [Enter = 4000]: "
set "D="
set /p "D=  Database name: "
set "U="
set /p "U=  DB user: "
for /f "usebackq delims=" %%A in (`powershell -NoProfile -Command "$s=Read-Host '  DB password (hidden)' -AsSecureString;[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))"`) do set "W=%%A"
setx FALLBACK_DB_URL "jdbc:mysql://%H%:%P%/%D%?sslMode=REQUIRED" >nul
setx FALLBACK_DB_USER "%U%" >nul
setx FALLBACK_DB_PASSWORD "%W%" >nul
echo.
echo  Saved for this Windows user. Restart the application, then log in once as Admin while Aiven is up.
pause
