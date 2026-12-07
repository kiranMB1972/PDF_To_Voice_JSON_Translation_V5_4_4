@echo off
rem V5.2.5 - School login fix ("Access denied for user 'avnadmin' (using password: NO)").
rem Asks ONCE for the Aiven MySQL password (typing is hidden) and keeps it in %USERPROFILE%\.pdfvoice\db-secret.properties:
rem   - outside every release folder, so every later version zip finds it by itself,
rem   - readable only by this Windows user (icacls),
rem   - never printed, never put in the zip, never sent anywhere except to the Aiven database at login time.
rem The application looks there by itself (DbSecretLocator) whenever it was started without a password. Run it again to change the password.
setlocal
title School database password (Aiven MySQL)
set "DIR=%USERPROFILE%\.pdfvoice"
if not exist "%DIR%" mkdir "%DIR%"
echo.
echo  School database password (Aiven MySQL) - it is kept only on this PC, for this Windows user.
echo  Copy it from console.aiven.io  ^>  your MySQL service  ^>  Overview  ^>  Password (the copy icon).
echo.
set "AVUSER="
set /p "AVUSER=  Aiven user [press Enter for avnadmin]: "
if "%AVUSER%"=="" set "AVUSER=avnadmin"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s = Read-Host '  Paste the Aiven password (hidden) and press Enter' -AsSecureString;" ^
  "$p = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s));" ^
  "if (-not $p) { Write-Host '  Nothing typed - nothing changed.' -ForegroundColor Yellow; exit 2 }" ^
  "$e = $p.Replace('\','\\');" ^
  "$f = Join-Path $env:USERPROFILE '.pdfvoice\db-secret.properties';" ^
  "$t = '# School database login (written by Set_School_DB_Password.bat ' + (Get-Date -Format 'yyyy-MM-dd HH:mm') + ')' + [Environment]::NewLine + 'spring.datasource.username=' + $env:AVUSER + [Environment]::NewLine + 'spring.datasource.password=' + $e + [Environment]::NewLine;" ^
  "[IO.File]::WriteAllText($f, $t, (New-Object Text.UTF8Encoding $false));" ^
  "Write-Host '  Saved.' -ForegroundColor Green"
if errorlevel 1 goto :end
icacls "%DIR%\db-secret.properties" /inheritance:r /grant:r "%USERNAME%:F" >nul 2>&1
echo.
echo  Done. Restart the application (Stop_Application.bat, then Application_run.bat) and open School Login again.
echo  Check: http://localhost:8089/api/v1/dbcheck  shows where the password was taken from (never the password).
:end
echo.
pause
endlocal
