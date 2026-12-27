# Startup CMS

A cloud-based CMS for a technology startup to manage website content and marketing materials.

## Architecture

| Component | AWS Service | Purpose |
|-----------|-------------|---------|
| Application | Amazon EC2 (Auto Scaling) | Hosts the Flask CMS application |
| Database | Amazon RDS (PostgreSQL) | Stores content, users, media metadata |
| Media storage | Amazon S3 | Securely stores uploaded media assets |
| Content delivery | Amazon CloudFront | Global delivery of media with HTTPS |
| Load balancing | Elastic Load Balancing (ALB) | High availability, distributes traffic across EC2 instances |

## Project Structure

```
.
├── app.py                 # Flask CMS application
├── requirements.txt       # Python dependencies
├── .env.example           # Environment variable template
├── deploy.ps1             # PowerShell deployment script (Windows)
├── deploy.sh              # Bash deployment script (Linux/macOS)
├── infrastructure/
│   └── cloudformation.yaml # AWS CloudFormation template
├── static/
│   ├── style.css          # UI stylesheet
│   └── robots.txt
└── templates/
    ├── base.html
    ├── index.html
    ├── login.html
    ├── dashboard.html
    ├── pages.html
    ├── page_form.html
    ├── view_page.html
    └── media.html
```

## Prerequisites

- AWS CLI installed and configured (`aws configure`)
- An AWS account with permissions to create: EC2, RDS, S3, CloudFront, Elastic Load Balancing, Auto Scaling, IAM, VPC resources
- Python 3.10+ (for local development)

## Local Development

```bash
# Create virtual environment
python -m venv venv
venv\Scripts\activate      # Windows
source venv/bin/activate   # Linux/macOS

# Install dependencies
pip install -r requirements.txt

# Copy environment config
copy .env.example .env     # Windows
cp .env.example .env       # Linux/macOS
# Edit .env and set DATABASE_URL, SECRET_KEY, etc.

# Initialize the database
flask init-db

# Run the app
flask run                  # or: python app.py
```

Visit http://localhost:5000. Default admin account: `admin` / `admin123` (change after first login).

## Running the tests

```bash
pip install -r requirements-dev.txt
pytest -q
```

## Deploy to AWS

### Windows (PowerShell)

```powershell
.\deploy.ps1 -StackName startup-cms -Environment production -Region us-east-1
```

### Linux / macOS (Bash)

```bash
chmod +x deploy.sh
./deploy.sh --stack-name startup-cms --environment production --region us-east-1
```

### Deployment options

| Option | Description |
|--------|-------------|
| `-StackName` | CloudFormation stack name (default: `startup-cms`) |
| `-Environment` | `dev`, `staging`, or `production` (default: `production`) |
| `-Region` | AWS region (default: `us-east-1`) |
| `-InstanceType` | EC2 instance type (default: `t3.medium`) |
| `-DBPassword` | RDS master password (default: `ChangeMe123!`) |
| `-SkipArtifactUpload` | Skip re-uploading app.py to S3 |

The script creates an S3 artifact bucket, uploads `app.py`, and deploys the CloudFormation stack. On completion it prints the ALB URL, CloudFront domain, S3 bucket names, and RDS endpoint.

## Default credentials

After deployment, log in at `http://<ALB-DNS>/login`:

- Username: `admin`
- Password: `admin123`

Change these immediately after first login.

## Security notes

- The default template opens the ALB to `0.0.0.0/0`. Set the `AllowedCIDR` parameter to restrict access.
- RDS is not publicly accessible; only EC2 instances can reach it.
- S3 buckets block all public access. Media is served via CloudFront with an Origin Access Identity.
- Change the default `SECRET_KEY` and admin password in production.

## Cleanup

To delete all resources:

```bash
aws cloudformation delete-stack --stack-name startup-cms --region us-east-1
```

S3 buckets are retained by default (DeletionPolicy: Retain) to avoid accidental data loss. Empty and delete them manually if needed.
