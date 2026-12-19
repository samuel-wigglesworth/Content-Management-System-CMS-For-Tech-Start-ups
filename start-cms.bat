@echo off
setlocal enabledelayedexpansion
title Tech Innovations CMS ALB Gateway
cd /d "%~dp0"
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Requesting Administrator access ^(needed for port 80 and hosts file^)...
    powershell -NoProfile -Command "Start-Process -FilePath cmd.exe -ArgumentList '/c cd /d \"%~dp0\" && start-cms.bat' -Verb RunAs -WorkingDirectory \"%~dp0\""
    exit /b
)
echo ========================================================================
echo  Starting Tech Innovations CMS ALB Gateway...
echo ========================================================================
echo.
echo ALB Gateway URL: http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/
echo Local Fallback:  http://localhost/
echo.
echo Admin Login Credentials:
echo   Email:    admin@techinnovations.com
echo   Password: Admin@12345
echo ========================================================================
echo.
echo [INFO] Clearing any previous server instances...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":3000 " ^| findstr LISTENING') do taskkill /PID %%a /F >nul 2>&1
findstr /i "app-cms-alb-296550420.us-east-1.elb.amazonaws.com" "%SystemRoot%\System32\drivers\etc\hosts" >nul 2>&1
if %errorlevel% neq 0 (
    echo [INFO] Mapping app-cms-alb-296550420.us-east-1.elb.amazonaws.com ^> 127.0.0.1 in hosts file...
    echo.>> "%SystemRoot%\System32\drivers\etc\hosts"
    echo 127.0.0.1 app-cms-alb-296550420.us-east-1.elb.amazonaws.com>> "%SystemRoot%\System32\drivers\etc\hosts"
    echo [INFO] Host mapping added.
) else (
    echo [INFO] Host mapping already present.
)
start /b cmd /c "timeout /t 3 /nobreak >nul && start http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/"
echo.
echo [INFO] CMS ALB Gateway starting...
echo.
echo   ALB  ^>  http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/
echo   Local  ^>  http://localhost/
echo   Local:3000  ^>  http://localhost:3000/
echo.
echo   Login: admin@techinnovations.com / Admin@12345
echo.
echo  Press Ctrl+C to stop the server.
echo ========================================================================
echo.
node alb-gateway.js
pause