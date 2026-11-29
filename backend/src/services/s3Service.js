const {
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { v4: uuidv4 } = require("uuid");
const path = require("path");
const { s3Client, S3_BUCKET, getPublicUrl } = require("../config/aws");

/**
 * Upload a file buffer to S3.
 * @returns {{ s3Key: string, url: string }}
 */
async function uploadFile(buffer, originalName, mimeType, folder = "uploads") {
  const ext = path.extname(originalName);
  const s3Key = `${folder}/${uuidv4()}${ext}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: s3Key,
      Body: buffer,
      ContentType: mimeType,
      // Object is private; CloudFront OAC handles public delivery
    })
  );

  return { s3Key, url: getPublicUrl(s3Key) };
}

/**
 * Delete a file from S3.
 */
async function deleteFile(s3Key) {
  await s3Client.send(
    new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: s3Key })
  );
}

/**
 * Generate a signed URL for temporary private access (e.g. PDF download).
 */
async function getSignedDownloadUrl(s3Key, expiresIn = 3600) {
  const command = new GetObjectCommand({ Bucket: S3_BUCKET, Key: s3Key });
  return getSignedUrl(s3Client, command, { expiresIn });
}

module.exports = { uploadFile, deleteFile, getSignedDownloadUrl };
