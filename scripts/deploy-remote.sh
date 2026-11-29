#!/bin/bash
set -e
exec > /var/log/cms-deploy.log 2>&1
echo "==> Starting CMS deployment..."

# 1. Install Node.js 20, npm, nginx
dnf install -y nodejs npm nginx

# 2. Download and unpack bundle
mkdir -p /opt/cms /var/www/cms/frontend
aws s3 cp s3://app-cms-media-850287344536/releases/cms-bundle.tar.gz /tmp/cms-bundle.tar.gz
tar -xzf /tmp/cms-bundle.tar.gz -C /tmp/

rm -rf /var/www/cms/frontend/dist
cp -r /tmp/frontend/dist /var/www/cms/frontend/dist

rm -rf /opt/cms/backend
mkdir -p /opt/cms/backend
cp -r /tmp/backend/* /opt/cms/backend/
rm -rf /tmp/frontend /tmp/backend /tmp/cms-bundle.tar.gz

# 3. Write backend production .env
cat << 'EOF' > /opt/cms/backend/.env
NODE_ENV=production
PORT=4000
DB_DIALECT=mysql
DB_HOST=app-cms-db.ck5cyaqg4vjk.us-east-1.rds.amazonaws.com
DB_PORT=3306
DB_NAME=cmsdb
DB_USER=cmsadmin
DB_PASSWORD=ikIA1cqBFrX0p6G4
JWT_SECRET=super_secret_production_tech_innovations_cms_token_key_2026_antigravity
JWT_EXPIRES_IN=7d
AWS_REGION=us-east-1
S3_BUCKET=app-cms-media-850287344536
ALLOWED_ORIGINS=*
EOF

# 4. Install production dependencies
cd /opt/cms/backend
npm install --omit=dev

# 5. Configure and start systemd service
cat << 'EOF' > /etc/systemd/system/cms-backend.service
[Unit]
Description=Tech Innovations CMS Backend API
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/cms/backend
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable cms-backend
systemctl restart cms-backend

# 6. Configure Nginx
cat << 'EOF' > /etc/nginx/conf.d/cms.conf
server {
    listen 80 default_server;
    server_name _;

    root /var/www/cms/frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location /health {
        proxy_pass http://127.0.0.1:4000/health;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

sed -i '/default_server/d' /etc/nginx/nginx.conf || true
systemctl enable nginx
systemctl restart nginx

echo "==> CMS deployment completed successfully!"
