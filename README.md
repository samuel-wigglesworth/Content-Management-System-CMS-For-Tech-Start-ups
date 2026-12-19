# Tech Innovations CMS

CMS for managing website content and marketing materials. Backend is Node.js/Express with Sequelize, frontend is React + Vite + Tailwind. Designed to run on AWS (EC2 behind an ALB, RDS for the database, S3 for media).

## Stack

| Layer | What |
|-------|------|
| Frontend | React 18, Vite, TailwindCSS |
| API | Node.js, Express, Sequelize |
| Database | MySQL 8 (RDS) / SQLite (local) |
| Media | S3 |
| CDN | CloudFront |
| Infra | CloudFormation |

## Project layout

```
cms/
├── backend/          Node.js API
│   └── src/
│       ├── config/
│       ├── models/
│       ├── middleware/
│       ├── routes/
│       ├── services/
│       └── server.js
├── frontend/         React app
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── store/
│       └── lib/
├── cloudformation/   AWS stack templates
├── docker-compose.yml
├── deploy.ps1
└── deploy.sh
```

## Running locally

Requires Docker Desktop or Node 20+.

```bash
docker-compose up --build
```

That starts MySQL on 3306, a LocalStack S3 mock on 4566, the API on 4000, and the frontend on 3000.

Without Docker:

```bash
cp backend/.env.example backend/.env
# fill in .env

cd backend && npm install && npm run dev

# new terminal
cd frontend && npm install && npm run dev
```

Default login: `admin@techinnovations.com` / `Admin@12345`

## API endpoints

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | /api/auth/register | - | register |
| POST | /api/auth/login | - | returns JWT |
| GET | /api/auth/me | required | current user |
| GET | /api/posts | - | paginated list |
| POST | /api/posts | author+ | create |
| PUT | /api/posts/:id | author+ | update |
| DELETE | /api/posts/:id | editor+ | delete |
| GET | /api/categories | - | list |
| POST | /api/categories | editor+ | create |
| POST | /api/media | required | upload to S3 |
| GET | /api/media | required | list |
| DELETE | /api/media/:id | editor+ | delete |
| GET | /api/users | admin | list users |
| PATCH | /api/users/:id | admin | update role/status |

## Roles

- **admin** - everything
- **editor** - posts, categories, media
- **author** - own posts, media upload
- **viewer** - read only

## Deploying to AWS

Windows:

```powershell
.\deploy.ps1 -Region us-east-1 -KeyPairName my-keypair -DBPassword MyS3cret!
# skip CloudFront if not verified yet:
.\deploy.ps1 -Region us-east-1 -KeyPairName my-keypair -DBPassword MyS3cret! -NoCloudFront
```

Mac/Linux:

```bash
./deploy.sh --region us-east-1 --key-pair my-keypair --db-password MyS3cret!
```

Or upload `cloudformation/cms-stack.yaml` manually in the CloudFormation console. Takes about 15 minutes.

## Environment variables

| Variable | Required | Default | Notes |
|----------|----------|---------|-------|
| DB_HOST | yes | - | RDS endpoint |
| DB_NAME | yes | cmsdb | - |
| DB_USER | yes | - | - |
| DB_PASSWORD | yes | - | - |
| JWT_SECRET | yes | - | at least 64 chars |
| AWS_REGION | yes | us-east-1 | - |
| AWS_ACCESS_KEY_ID | yes | - | - |
| AWS_SECRET_ACCESS_KEY | yes | - | - |
| S3_BUCKET | yes | - | - |
| CLOUDFRONT_DOMAIN | no | - | prod only |
| ALLOWED_ORIGINS | no | http://localhost:3000 | CORS |
