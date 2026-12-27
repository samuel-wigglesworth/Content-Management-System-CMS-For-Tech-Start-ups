<# 
.SYNOPSIS
  Deploys the Startup CMS to AWS using CloudFormation.
.DESCRIPTION
  1. Validates prerequisites (AWS CLI).
  2. Deploys/updates the CloudFormation stack (app.py is inlined in UserData).
  3. Waits for stack completion and prints the CMS URL.
.PARAMETER StackName
  Name of the CloudFormation stack.
.PARAMETER Environment
  Environment name (dev|staging|production).
.PARAMETER Region
  AWS region.
.PARAMETER InstanceType
  EC2 instance type.
.PARAMETER DBPassword
  RDS master password.
#>
param(
  [Parameter(Mandatory=$false)]
  [string]$StackName = 'startup-cms',

  [Parameter(Mandatory=$false)]
  [ValidateSet('dev','staging','production')]
  [string]$Environment = 'production',

  [Parameter(Mandatory=$false)]
  [string]$Region = 'us-east-1',

  [Parameter(Mandatory=$false)]
  [string]$InstanceType = 't3.micro',

  [Parameter(Mandatory=$false)]
  [string]$DBPassword = ''
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$TemplatePath = Join-Path $ScriptDir 'infrastructure\cloudformation.yaml'

function Write-Header {
  param([string]$Message)
  Write-Host ""
  Write-Host ("=" * 60)
  Write-Host $Message
  Write-Host ("=" * 60)
}

Write-Header "Startup CMS - AWS Deployment"

# ---- Prerequisites ----
Write-Host "[1/4] Checking prerequisites..."
if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
  Write-Error "AWS CLI is not installed. Install it from https://aws.amazon.com/cli/ and run 'aws configure'."
  exit 1
}
$identity = aws sts get-caller-identity --query Account --output text 2>$null
if (-not $identity) {
  Write-Error "AWS credentials are not configured. Run 'aws configure' first."
  exit 1
}
Write-Host "  AWS Account: $identity"
Write-Host "  AWS Region:  $Region"

# ---- Build CloudFormation parameters ----
Write-Host "[2/4] Deploying CloudFormation stack: $StackName"

# ---- Artifact bucket ----
$ARTIFACT_BUCKET="${ENVIRONMENT}-cms-artifacts-${ACCOUNT_ID}"
if (-not (aws s3api head-bucket --bucket "$ARTIFACT_BUCKET" --region $Region 2>$null)) {
  Write-Host "  Creating artifact bucket: $ARTIFACT_BUCKET"
  aws s3 mb "s3://$ARTIFACT_BUCKET" --region $Region | Out-Null
} else {
  Write-Host "  Using existing artifact bucket: $ARTIFACT_BUCKET"
}

# Upload app.py
Write-Host "  Uploading app.py to s3://$ARTIFACT_BUCKET/app.py"
aws s3 cp "$ScriptDir\app.py" "s3://$ARTIFACT_BUCKET/app.py" --region $Region | Out-Null

# Sync templates/static to artifact bucket (for EC2 UserData bootstrap)
Write-Host "  Syncing templates/static to s3://$ARTIFACT_BUCKET/"
aws s3 sync (Join-Path $ScriptDir 'templates') "s3://$ARTIFACT_BUCKET/templates/" --region $Region --quiet | Out-Null
aws s3 sync (Join-Path $ScriptDir 'static') "s3://$ARTIFACT_BUCKET/static/" --region $Region --quiet | Out-Null

$cfnParams = @(
  "ParameterKey=EnvironmentName,ParameterValue=$Environment",
  "ParameterKey=InstanceType,ParameterValue=$InstanceType",
  "ParameterKey=DBMasterUsername,ParameterValue=cmsadmin",
  "ParameterKey=AppArtifactBucket,ParameterValue=$ARTIFACT_BUCKET",
  "ParameterKey=AppArtifactKey,ParameterValue=app.py"
)

if ($DBPassword) {
  $cfnParams += "ParameterKey=DBMasterPassword,ParameterValue=$DBPassword"
}

# Check if stack exists
$stackExists = $false
$stackStatus = ''
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$stackStatus = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query 'Stacks[0].StackStatus' --output text 2>$null
$ErrorActionPreference = $prevEAP
if ($LASTEXITCODE -eq 0 -and $stackStatus -and $stackStatus -ne 'REVIEW_IN_PROGRESS') {
  $stackExists = $true
}

if ($stackExists) {
  Write-Host "  Stack exists. Updating (status: $stackStatus)..."
  $cfnArgs = @(
    "update-stack",
    "--stack-name", $StackName,
    "--template-body", "file://$TemplatePath",
    "--parameters"
  )
  $cfnArgs += $cfnParams
  $cfnArgs += @(
    "--capabilities", "CAPABILITY_IAM", "CAPABILITY_NAMED_IAM",
    "--region", $Region
  )
  aws cloudformation @cfnArgs
  $waitType = 'stack-update-complete'
} else {
  Write-Host "  Creating new stack..."
  $cfnArgs = @(
    "create-stack",
    "--stack-name", $StackName,
    "--template-body", "file://$TemplatePath",
    "--parameters"
  )
  $cfnArgs += $cfnParams
  $cfnArgs += @(
    "--capabilities", "CAPABILITY_IAM", "CAPABILITY_NAMED_IAM",
    "--region", $Region
  )
  aws cloudformation @cfnArgs
  $waitType = 'stack-create-complete'
}

# ---- Wait for completion ----
Write-Host "[3/4] Waiting for stack to complete (this may take several minutes)..."
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
aws cloudformation wait $waitType --stack-name $StackName --region $Region 2>$null
$ErrorActionPreference = $prevEAP
if ($LASTEXITCODE -ne 0) {
  Write-Error "Stack operation did not complete successfully. Check stack events: aws cloudformation describe-stack-events --stack-name $StackName --region $Region"
  exit 1
}

# ---- Sync templates/static to instance ----
Write-Host "[4/5] Syncing templates and static assets to instance..."
$s3Bucket = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query "Stacks[0].Outputs[?OutputKey=='S3MediaBucketName'].OutputValue" --output text
if ($s3Bucket) {
  aws s3 sync (Join-Path $ScriptDir 'templates') "s3://$s3Bucket/templates/" --region $Region --quiet
  aws s3 sync (Join-Path $ScriptDir 'static') "s3://$s3Bucket/static/" --region $Region --quiet
  Write-Host "  Uploaded templates/static to s3://$s3Bucket/"
}

# Find EC2 instance
$instanceId = ''
$asgName = "$Environment-cms-asg"
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$instanceId = aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names $asgName --region $Region --query 'AutoScalingGroups[0].Instances[0].InstanceId' --output text 2>$null
$ErrorActionPreference = $prevEAP
if ($instanceId -and $instanceId -ne 'None') {
  # Wait for SSM agent to come online
  $ssmReady = $false
  for ($i = 0; $i -lt 30; $i++) {
    $ping = aws ssm describe-instance-information --filters "Key=InstanceIds,Values=$instanceId" --region $Region --query 'InstanceInformationList[0].PingStatus' --output text 2>$null
    if ($ping -eq 'Online') { $ssmReady = $true; break }
    Start-Sleep -Seconds 10
  }
  if (-not $ssmReady) { Write-Error "SSM agent not online after 5 min on $instanceId"; exit 1 }
  Write-Host "  SSM agent online on $instanceId"
  Start-Sleep -Seconds 5
  $cmdParams = '{"commands":["mkdir -p /opt/cms/templates /opt/cms/static","aws s3 sync s3://' + $ARTIFACT_BUCKET + '/templates/ /opt/cms/templates/","aws s3 sync s3://' + $ARTIFACT_BUCKET + '/static/ /opt/cms/static/","pkill -f gunicorn || true","cd /opt/cms && nohup gunicorn -w 2 -b 0.0.0.0:5000 app:app > /var/log/cms.log 2>&1 &","sleep 2","curl -s http://localhost:5000/health"]}'
  $cmdId = aws ssm send-command --instance-ids $instanceId --document-name "AWS-RunShellScript" --parameters $cmdParams --region $Region --query "Command.CommandId" --output text 2>$null
  if ($cmdId) {
    Start-Sleep -Seconds 15
    $result = aws ssm get-command-invocation --command-id $cmdId --instance-id $instanceId --region $Region --query "StandardOutputContent" --output text 2>$null
    Write-Host "  Instance: $instanceId"
    Write-Host "  Health: $result"
  }
} else {
  Write-Host "  Could not find instance. Sync templates manually via SSM."
}

# ---- Outputs ----
Write-Host "[5/5] Deployment Complete"
Write-Host ""
$outputs = aws cloudformation describe-stacks --stack-name $StackName --region $Region --query 'Stacks[0].Outputs' --output json
$outputs | ConvertFrom-Json | ForEach-Object {
  Write-Host ("  {0}: {1}" -f $_.OutputKey, $_.OutputValue)
}
Write-Host ""
Write-Host "Admin login: http://<ALB-DNS>/login  (admin / admin123)"
Write-Host "Change the default password after first login."
