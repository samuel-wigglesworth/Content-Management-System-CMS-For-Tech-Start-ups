# ========================================================================
# Tech Innovations CMS ALB Gateway Launcher
# ========================================================================
$cmsDir = $PSScriptRoot
Set-Location $cmsDir

Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host " Starting Tech Innovations CMS ALB Gateway..." -ForegroundColor Cyan
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "ALB Gateway URL: http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/" -ForegroundColor Yellow
Write-Host "Local Fallback:  http://localhost/" -ForegroundColor Yellow
Write-Host ""
Write-Host "Admin Login Credentials:" -ForegroundColor Green
Write-Host "  Email:    admin@techinnovations.com" -ForegroundColor Green
Write-Host "  Password: Admin@12345" -ForegroundColor Green
Write-Host "========================================================================" -ForegroundColor Cyan
Write-Host ""

Start-Process "http://app-cms-alb-296550420.us-east-1.elb.amazonaws.com/"

node alb-gateway.js
