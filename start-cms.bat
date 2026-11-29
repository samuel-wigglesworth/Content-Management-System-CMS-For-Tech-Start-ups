@echo off
title Tech Innovations CMS ALB Gateway
cd /d "%~dp0"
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

:: Open default browser to the ALB domain
start http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/

node alb-gateway.js
pause
