const { S3Client } = require("@aws-sdk/client-s3");

const config = {
  region: process.env.AWS_REGION || "us-east-1",
};

// Use explicit credentials only if provided; otherwise let AWS SDK automatically use EC2 IAM role
if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
  config.credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  };
}

// In local dev, point to LocalStack
if (process.env.S3_ENDPOINT) {
  config.endpoint = process.env.S3_ENDPOINT;
  config.forcePathStyle = true; // Required for LocalStack
}

const s3Client = new S3Client(config);

const S3_BUCKET = process.env.S3_BUCKET;
const CLOUDFRONT_DOMAIN = process.env.CLOUDFRONT_DOMAIN;

/**
 * Returns the public URL for an S3 key.
 * In production uses CloudFront; in local dev uses the raw S3/LocalStack URL.
 */
function getPublicUrl(key) {
  if (CLOUDFRONT_DOMAIN && process.env.NODE_ENV === "production") {
    return `https://${CLOUDFRONT_DOMAIN}/${key}`;
  }
  if (process.env.S3_ENDPOINT) {
    return `${process.env.S3_ENDPOINT}/${S3_BUCKET}/${key}`;
  }
  return `https://${S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;
}

module.exports = { s3Client, S3_BUCKET, getPublicUrl };
