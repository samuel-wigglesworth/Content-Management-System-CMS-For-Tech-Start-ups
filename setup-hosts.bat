@echo off
:: BatchGotAdmin
:-------------------------------------
REM --> Check for permissions
>nul 2>&1 "%SYSTEMROOT%\system32\cacls.exe" "%SYSTEMROOT%\system32\config\system"

REM --> If error flag set, we do not have admin.
if '%errorlevel%' NEQ '0' (
    echo Requesting administrative privileges...
    goto UACPrompt
) else ( goto gotAdmin )

:UACPrompt
    echo Set UAC = CreateObject^("Shell.Application"^) > "%temp%\getadmin.vbs"
    set params = %*:"=""
    echo UAC.ShellExecute "cmd.exe", "/c ""%~s0"" %params%", "", "runas", 1 >> "%temp%\getadmin.vbs"

    "%temp%\getadmin.vbs"
    del "%temp%\getadmin.vbs"
    exit /B

:gotAdmin
    pushd "%CD%"
    CD /D "%~dp0"
:--------------------------------------

echo ========================================================================
echo  Configuring Domain Mapping for app-cms-alb-296550420.us-east-1.elb.amazonaws.com
echo ========================================================================
echo.

set HOSTS=%WINDIR%\System32\drivers\etc\hosts
set DOMAIN=app-cms-alb-296550420.us-east-1.elb.amazonaws.com

findstr /i "%DOMAIN%" "%HOSTS%" >nul
if %errorlevel% equ 0 (
    echo [INFO] %DOMAIN% is already mapped in hosts file.
) else (
    echo 127.0.0.1 %DOMAIN%>> "%HOSTS%"
    echo [SUCCESS] Added 127.0.0.1 %DOMAIN% to %HOSTS%
)

ipconfig /flushdns >nul
echo [SUCCESS] Flushed DNS cache.
echo.
echo ========================================================================
echo  Domain mapping configured successfully!
echo ========================================================================
timeout /t 3 >nul
