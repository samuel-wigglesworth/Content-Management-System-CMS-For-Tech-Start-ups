# Tech Innovations CMS

A cloud-based Content Management System for managing website content and marketing materials — built on AWS (EC2, RDS, S3, CloudFront, ELB).

---

## Architecture

```
Browser
  │
  ▼
CloudFront CDN ──────────────► S3 (media assets, images)
  │
  ▼
Application Load Balancer  (public subnets, Multi-AZ)
  │
  ▼
EC2 Auto Scaling Group  (React frontend + Node.js API, private subnets)
  │
  ▼
RDS MySQL 8.0  (Multi-AZ, encrypted, private subnets)
```

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + TailwindCSS |
| Backend API | Node.js + Express + Sequelize |
| Database | MySQL 8.0 (Amazon RDS) |
| Media storage | Amazon S3 |
| CDN | Amazon CloudFront |
| Load balancer | Application Load Balancer |
| Infrastructure | AWS CloudFormation |

---

## Project Structure

```
cms/
├── backend/                 Node.js REST API
│   └── src/
│       ├── config/          Database, AWS, logger config
│       ├── models/          Sequelize models (User, Post, Category, Tag, Media)
│       ├── middleware/       Auth (JWT), error handler, file upload
│       ├── routes/          API route handlers
│       ├── services/        Business logic (S3, auth)
│       └── server.js        Entry point
├── frontend/                React admin dashboard
│   └── src/
│       ├── components/      Layout, shared UI
│       ├── pages/           Dashboard, Posts, Media, Categories, Users
│       ├── store/           Zustand auth store
│       └── lib/             Axios API client
├── cloudformation/
│   └── cms-stack.yaml       Full AWS infrastructure template
├── docker-compose.yml       Local development environment
├── deploy.ps1               Windows one-command deploy
└── deploy.sh                macOS/Linux one-command deploy
```

---

## Quick Start (Local)

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- Node.js 20+ (for running outside Docker)

### 1. Start with Docker

```bash
docker-compose up --build
```

This starts:
- MySQL on port `3306`
- LocalStack (S3 mock) on port `4566`
- Backend API on `http://localhost:4000`
- Frontend on `http://localhost:3000`

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your values
```

### 3. Open the app

Navigate to **http://localhost:3000** and log in:

| Field | Value |
|-------|-------|
| Email | `admin@techinnovations.com` |
| Password | `Admin@12345` |

---

## Manual Setup (Without Docker)

```bash
# Install all dependencies
npm install

# Backend
cp backend/.env.example backend/.env   # fill in DB + AWS details
cd backend && npm install && npm run dev

# Frontend (new terminal)
cd frontend && npm install && npm run dev
```

---

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | — | Register user |
| POST | `/api/auth/login` | — | Login, returns JWT |
| GET | `/api/auth/me` | ✅ | Current user profile |
| GET | `/api/posts` | — | List posts (paginated, filterable) |
| POST | `/api/posts` | ✅ Author+ | Create post |
| PUT | `/api/posts/:id` | ✅ Author+ | Update post |
| DELETE | `/api/posts/:id` | ✅ Editor+ | Delete post |
| GET | `/api/categories` | — | List categories |
| POST | `/api/categories` | ✅ Editor+ | Create category |
| POST | `/api/media` | ✅ | Upload files to S3 |
| GET | `/api/media` | ✅ | List media assets |
| DELETE | `/api/media/:id` | ✅ Editor+ | Delete from S3 |
| GET | `/api/users` | ✅ Admin | List users |
| PATCH | `/api/users/:id` | ✅ Admin | Update role/status |

---

## User Roles

| Role | Permissions |
|------|-------------|
| `admin` | Full access including user management |
| `editor` | Create, edit, delete any post; manage categories & media |
| `author` | Create & edit own posts; upload media |
| `viewer` | Read-only |

---

## Deploy to AWS

### Windows (PowerShell) — run this

```powershell
cd C:\Users\user\Downloads\cms
.\deploy.ps1 -Region us-east-1 -KeyPairName my-keypair -DBPassword MyS3cret!
```

If your account is not yet verified for CloudFront, add `-NoCloudFront`:

```powershell
.\deploy.ps1 -Region us-east-1 -KeyPairName my-keypair -DBPassword MyS3cret! -NoCloudFront
```

### macOS / Linux (Bash only)

```bash
./deploy.sh --region us-east-1 --key-pair my-keypair --db-password MyS3cret!
# or without CloudFront:
./deploy.sh --region us-east-1 --key-pair my-keypair --db-password MyS3cret! --no-cloudfront
```

### Console (drag-and-drop)

1. Open [CloudFormation console](https://console.aws.amazon.com/cloudformation)
2. Create stack → Upload a template file
3. Drag **`cloudformation/cms-stack.yaml`** onto the file picker
4. Fill in Key Pair, DB Password, and optional ACM certificate ARN
5. Submit — ready in ~15 minutes

See [cloudformation/cms-stack.yaml](cloudformation/cms-stack.yaml) for all configurable parameters.

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DB_HOST` | ✅ | — | RDS endpoint |
| `DB_NAME` | ✅ | `cmsdb` | Database name |
| `DB_USER` | ✅ | — | DB username |
| `DB_PASSWORD` | ✅ | — | DB password |
| `JWT_SECRET` | ✅ | — | Min 64-char random string |
| `AWS_REGION` | ✅ | `us-east-1` | AWS region |
| `AWS_ACCESS_KEY_ID` | ✅ | — | IAM access key |
| `AWS_SECRET_ACCESS_KEY` | ✅ | — | IAM secret key |
| `S3_BUCKET` | ✅ | — | S3 bucket name |
| `CLOUDFRONT_DOMAIN` | — | — | CloudFront domain (production) |
| `ALLOWED_ORIGINS` | — | `http://localhost:3000` | CORS allowed origins |
