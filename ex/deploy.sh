#!/usr/bin/env bash
#
# deploy.sh - Deploy Startup CMS to AWS via CloudFormation
#
set -euo pipefail

STACK_NAME="${STACK_NAME:-startup-cms}"
ENVIRONMENT="${ENVIRONMENT:-production}"
REGION="${REGION:-us-east-1}"
INSTANCE_TYPE="${INSTANCE_TYPE:-t3.micro}"
DB_PASSWORD="${DB_PASSWORD:-}"
SKIP_ARTIFACT_UPLOAD="${SKIP_ARTIFACT_UPLOAD:-0}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATE_PATH="$SCRIPT_DIR/infrastructure/cloudformation.yaml"
APP_PY_PATH="$SCRIPT_DIR/app.py"

header() { echo; echo "============================================================"; echo "$1"; echo "============================================================"; }

# Prerequisites
command -v aws >/dev/null 2>&1 || { echo "AWS CLI not installed."; exit 1; }
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text --region "$REGION")
echo "AWS Account: $ACCOUNT_ID"
echo "AWS Region:  $REGION"

# Artifact bucket
ARTIFACT_BUCKET="${ENVIRONMENT}-cms-artifacts-${ACCOUNT_ID}"
if ! aws s3api head-bucket --bucket "$ARTIFACT_BUCKET" --region "$REGION" >/dev/null 2>&1; then
  echo "Creating artifact bucket: $ARTIFACT_BUCKET"
  aws s3 mb "s3://$ARTIFACT_BUCKET" --region "$REGION" >/dev/null
else
  echo "Using existing artifact bucket: $ARTIFACT_BUCKET"
fi

# Upload app.py
if [[ "$SKIP_ARTIFACT_UPLOAD" != "1" ]]; then
  echo "Uploading app.py to s3://$ARTIFACT_BUCKET/app.py"
  aws s3 cp "$APP_PY_PATH" "s3://$ARTIFACT_BUCKET/app.py" --region "$REGION"
fi

# Sync templates/static to artifact bucket (for EC2 UserData bootstrap)
echo "Syncing templates/static to s3://$ARTIFACT_BUCKET/"
aws s3 sync "$SCRIPT_DIR/templates" "s3://$ARTIFACT_BUCKET/templates/" --region "$REGION" >/dev/null
aws s3 sync "$SCRIPT_DIR/static" "s3://$ARTIFACT_BUCKET/static/" --region "$REGION" >/dev/null

# CFN parameters
CFN_PARAMS=(
  ParameterKey=EnvironmentName,ParameterValue="$ENVIRONMENT"
  ParameterKey=InstanceType,ParameterValue="$INSTANCE_TYPE"
  ParameterKey=AppArtifactBucket,ParameterValue="$ARTIFACT_BUCKET"
  ParameterKey=AppArtifactKey,ParameterValue=app.py
)
[[ -n "$DB_PASSWORD" ]] && CFN_PARAMS+=(ParameterKey=DBMasterPassword,ParameterValue="$DB_PASSWORD")

header "Deploying CloudFormation stack: $STACK_NAME"
if aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$REGION" >/dev/null 2>&1; then
  echo "Stack exists. Updating..."
  aws cloudformation update-stack \
    --stack-name "$STACK_NAME" \
    --template-body "file://$TEMPLATE_PATH" \
    --parameters "${CFN_PARAMS[@]}" \
    --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM \
    --region "$REGION" >/dev/null
else
  echo "Creating new stack..."
  aws cloudformation create-stack \
    --stack-name "$STACK_NAME" \
    --template-body "file://$TEMPLATE_PATH" \
    --parameters "${CFN_PARAMS[@]}" \
    --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM \
    --region "$REGION" >/dev/null
fi

header "Waiting for stack to complete (may take several minutes)..."
aws cloudformation wait stack-create-complete --stack-name "$STACK_NAME" --region "$REGION" 2>/dev/null || true
aws cloudformation wait stack-update-complete --stack-name "$STACK_NAME" --region "$REGION" 2>/dev/null || true

header "Deployment Complete"
aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" --region "$REGION" \
  --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' \
  --output table

echo
echo "Admin login: http://<ALB-DNS>/login  (admin / admin123)"
echo "Change the default password after first login."
