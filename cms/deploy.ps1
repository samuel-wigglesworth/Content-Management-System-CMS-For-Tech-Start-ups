# ─────────────────────────────────────────────────────────────────
# Tech Innovations CMS – One-command deploy (PowerShell / AWS CLI)
# Usage:  .\deploy.ps1 -Region us-east-1 -KeyPairName my-keypair
# ─────────────────────────────────────────────────────────────────

param(
    [string]$StackName      = "tech-innovations-cms",
    [string]$Region         = "us-east-1",
    [string]$Environment    = "production",
    [string]$KeyPairName    = "",          # Required – your EC2 key pair name
    [string]$DBPassword     = "",          # Required – min 8 chars
    [string]$DBUsername     = "cmsadmin",
    [string]$DBName         = "cmsdb",
    [string]$EC2Type        = "t2.micro",
    [string]$DBType         = "db.t3.small",
    [string]$CertArn        = "",          # Optional ACM cert ARN for HTTPS
    [switch]$NoCloudFront   = $false       # Use -NoCloudFront if your account isn't verified for CloudFront yet
)

# ── Validate required params ──────────────────────────────────────
if (-not $KeyPairName) {
    Write-Error "KeyPairName is required. Pass -KeyPairName <your-ec2-keypair>"
    exit 1
}
if (-not $DBPassword) {
    $DBPassword = Read-Host -Prompt "Enter RDS master password (min 8 chars)" -AsSecureString |
                  ConvertFrom-SecureString -AsPlainText
}

# ── Check AWS CLI ─────────────────────────────────────────────────
if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
    Write-Error "AWS CLI not found. Install from https://aws.amazon.com/cli/"
    exit 1
}

# Pick template based on CloudFront flag
$Template = if ($NoCloudFront) { "cloudformation\cms-stack-no-cloudfront.yaml" } else { "cloudformation\cms-stack.yaml" }

if ($NoCloudFront) {
    Write-Host "`n[!] Using no-CloudFront template (account not yet verified for CloudFront)" -ForegroundColor Yellow
    Write-Host "    Once verified, re-run without -NoCloudFront to add the CDN layer.`n" -ForegroundColor Yellow
}

Write-Host "==> Deploying $StackName to $Region ($Environment) ..." -ForegroundColor Cyan

$ParamOverrides = @(
    "EnvironmentName=$Environment",
    "EC2InstanceType=$EC2Type",
    "EC2KeyPairName=$KeyPairName",
    "DBInstanceClass=$DBType",
    "DBName=$DBName",
    "DBUsername=$DBUsername",
    "DBPassword=$DBPassword"
)
if ($CertArn) {
    $ParamOverrides += "CertificateArn=$CertArn"
}

aws cloudformation deploy `
    --template-file $Template `
    --stack-name    $StackName `
    --region        $Region `
    --capabilities  CAPABILITY_NAMED_IAM `
    --parameter-overrides $ParamOverrides

if ($LASTEXITCODE -ne 0) {
    Write-Error "Deployment failed. Check the CloudFormation console for details."
    exit 1
}

Write-Host "`n==> Stack deployed successfully!" -ForegroundColor Green
Write-Host "`nOutputs:" -ForegroundColor Yellow

aws cloudformation describe-stacks `
    --stack-name $StackName `
    --region     $Region `
    --query      "Stacks[0].Outputs" `
    --output     table
