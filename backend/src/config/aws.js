const { S3Client } = require("@aws-sdk/client-s3");

const config = {
  region: process.env.AWS_REGION || "us-east-1",
};

if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
  config.credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  };
}

if (process.env.S3_ENDPOINT) {
  config.endpoint = process.env.S3_ENDPOINT;
      config.forcePathStyle = true;
}

const s3Client = new S3Client(config);

const S3_BUCKET = process.env.S3_BUCKET;
const CLOUDFRONT_DOMAIN = process.env.CLOUDFRONT_DOMAIN;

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
