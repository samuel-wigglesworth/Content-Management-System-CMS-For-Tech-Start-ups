#!/bin/bash
awslocal s3 mb s3://cms-media-local
awslocal s3api put-bucket-cors --bucket cms-media-local --cors-configuration '{
  "CORSRules": [{
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET","PUT","POST","DELETE","HEAD"],
    "AllowedOrigins": ["http://localhost:3000"],
    "MaxAgeSeconds": 3000
  }]
}'
echo "LocalStack S3 bucket ready."