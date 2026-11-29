#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────
# Tech Innovations CMS – One-command deploy (Bash / AWS CLI)
# Usage:  ./deploy.sh --key-pair my-keypair --region us-east-1
# ─────────────────────────────────────────────────────────────────
set -euo pipefail

STACK_NAME="tech-innovations-cms"
REGION="us-east-1"
ENVIRONMENT="production"
KEY_PAIR=""
DB_PASSWORD=""
DB_USERNAME="cmsadmin"
DB_NAME="cmsdb"
EC2_TYPE="t3.small"
DB_TYPE="db.t3.small"
CERT_ARN=""
NO_CLOUDFRONT=false

# Parse flags
while [[ $# -gt 0 ]]; do
  case $1 in
    --stack-name)   STACK_NAME="$2";  shift 2 ;;
    --region)       REGION="$2";      shift 2 ;;
    --environment)  ENVIRONMENT="$2"; shift 2 ;;
    --key-pair)     KEY_PAIR="$2";    shift 2 ;;
    --db-password)  DB_PASSWORD="$2"; shift 2 ;;
    --db-username)  DB_USERNAME="$2"; shift 2 ;;
    --db-name)      DB_NAME="$2";     shift 2 ;;
    --ec2-type)     EC2_TYPE="$2";    shift 2 ;;
    --db-type)      DB_TYPE="$2";     shift 2 ;;
    --cert-arn)     CERT_ARN="$2";    shift 2 ;;
    --no-cloudfront) NO_CLOUDFRONT=true; shift ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

if [[ -z "$KEY_PAIR" ]]; then
  echo "Error: --key-pair is required"; exit 1
fi

if [[ -z "$DB_PASSWORD" ]]; then
  read -rsp "Enter RDS master password (min 8 chars): " DB_PASSWORD; echo
fi

# Build and package bundle
echo "==> Packaging CMS application bundle..."
node scripts/pack.js

# Pick template
if [[ "$NO_CLOUDFRONT" == "true" ]]; then
  TEMPLATE="cloudformation/cms-stack-no-cloudfront.yaml"
  echo ""
  echo "[!] Using no-CloudFront template (account not yet verified for CloudFront)"
  echo "    Once verified, re-run without --no-cloudfront to add the CDN layer."
else
  TEMPLATE="cloudformation/cms-stack.yaml"
fi

echo ""
echo "==> Deploying $STACK_NAME to $REGION ($ENVIRONMENT) ..."

aws cloudformation deploy \
  --template-file "$TEMPLATE" \
  --stack-name    "$STACK_NAME" \
  --region        "$REGION" \
  --capabilities  CAPABILITY_NAMED_IAM \
  --parameter-overrides \
      EnvironmentName="$ENVIRONMENT" \
      EC2InstanceType="$EC2_TYPE" \
      EC2KeyPairName="$KEY_PAIR" \
      DBInstanceClass="$DB_TYPE" \
      DBName="$DB_NAME" \
      DBUsername="$DB_USERNAME" \
      DBPassword="$DB_PASSWORD" \
      CertificateArn="$CERT_ARN"

echo ""
echo "==> Uploading application release to S3..."
MEDIA_BUCKET=$(aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region     "$REGION" \
  --query      "Stacks[0].Outputs[?OutputKey=='MediaBucketName'].OutputValue" \
  --output     text | tr -d '[:space:]')

if [[ -n "$MEDIA_BUCKET" ]]; then
  aws s3 cp cms-bundle.tar.gz "s3://$MEDIA_BUCKET/releases/cms-bundle.tar.gz" --region "$REGION"
  echo "Uploaded cms-bundle.tar.gz to s3://$MEDIA_BUCKET/releases/cms-bundle.tar.gz"
fi

echo ""
echo "==> Stack deployed! Outputs:"
aws cloudformation describe-stacks \
  --stack-name "$STACK_NAME" \
  --region     "$REGION" \
  --query      "Stacks[0].Outputs" \
  --output     table
