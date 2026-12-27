import os
from datetime import datetime, timedelta

from flask import (
    Flask, render_template, request, redirect, url_for,
    flash, abort, send_from_directory, jsonify
)
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from flask_login import (
    LoginManager, login_user, logout_user, login_required,
    current_user, UserMixin
)
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
from sqlalchemy import inspect

import boto3
from botocore.exceptions import ClientError

from dotenv import load_dotenv
load_dotenv()

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev-secret-key')
app.config['SQLALCHEMY_DATABASE_URI'] = os.environ.get(
    'DATABASE_URL', 'sqlite:///cms.db'
)
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['S3_BUCKET'] = os.environ.get('S3_BUCKET')
app.config['S3_REGION'] = os.environ.get('AWS_REGION', 'us-east-1')
app.config['S3_MEDIA_PREFIX'] = os.environ.get('S3_MEDIA_PREFIX', 'media/')
app.config['CLOUDFRONT_DOMAIN'] = os.environ.get('CLOUDFRONT_DOMAIN')
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024

ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'mp4', 'mov'}

db = SQLAlchemy(app)
migrate = Migrate(app, db)
login_manager = LoginManager(app)
login_manager.login_view = 'login'

s3_client = boto3.client('s3', region_name=app.config['S3_REGION'])


class User(UserMixin, db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), default='editor', nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    is_active = db.Column(db.Boolean, default=True)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def is_admin(self):
        return self.role == 'admin'


class Page(db.Model):
    __tablename__ = 'pages'
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    slug = db.Column(db.String(200), unique=True, nullable=False, index=True)
    content = db.Column(db.Text, nullable=False, default='')
    excerpt = db.Column(db.String(500), default='')
    status = db.Column(db.String(20), default='draft', nullable=False)
    featured_image = db.Column(db.String(500))
    author_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    published_at = db.Column(db.DateTime)

    author = db.relationship('User', backref='pages')


class MediaAsset(db.Model):
    __tablename__ = 'media_assets'
    id = db.Column(db.Integer, primary_key=True)
    filename = db.Column(db.String(255), nullable=False)
    original_filename = db.Column(db.String(255), nullable=False)
    s3_key = db.Column(db.String(500), nullable=False)
    s3_url = db.Column(db.String(1000))
    content_type = db.Column(db.String(100))
    file_size = db.Column(db.Integer)
    uploaded_by = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    uploader = db.relationship('User', backref='media')


@login_manager.user_loader
def load_user(user_id):
    return db.session.get(User, int(user_id))


def allowed_file(filename):
    return '.' in filename and \
        filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def s3_url_for_key(key):
    domain = app.config.get('CLOUDFRONT_DOMAIN')
    if domain:
        return f'https://{domain}/{key}'
    bucket = app.config.get('S3_BUCKET')
    region = app.config.get('S3_REGION')
    return f'https://{bucket}.s3.{region}.amazonaws.com/{key}'


def upload_to_s3(file_storage, key):
    extra_args = {}
    if file_storage.content_type:
        extra_args['ContentType'] = file_storage.content_type
    s3_client.upload_fileobj(
        file_storage,
        app.config['S3_BUCKET'],
        key,
        ExtraArgs=extra_args if extra_args else None,
    )
    return s3_url_for_key(key)


def ensure_tables():
    inspector = inspect(db.engine)
    if not inspector.has_table('users'):
        db.create_all()
        if not User.query.filter_by(username='admin').first():
            admin = User(username='admin', email='admin@example.com', role='admin')
            admin.set_password('admin123')
            db.session.add(admin)
            db.session.commit()


@app.before_request
def _ensure_schema():
    ensure_tables()


@app.route('/')
def index():
    pages = Page.query.filter_by(status='published').order_by(Page.created_at.desc()).limit(10).all()
    return render_template('index.html', pages=pages)


@app.route('/login', methods=['GET', 'POST'])
def login():
    if current_user.is_authenticated:
        return redirect(url_for('dashboard'))
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '')
        user = User.query.filter_by(username=username).first()
        if user and user.check_password(password) and user.is_active:
            login_user(user)
            return redirect(request.args.get('next') or url_for('dashboard'))
        flash('Invalid username or password.', 'error')
    return render_template('login.html')


@app.route('/logout')
@login_required
def logout():
    logout_user()
    return redirect(url_for('index'))


@app.route('/dashboard')
@login_required
def dashboard():
    pages = Page.query.order_by(Page.created_at.desc()).all()
    media = MediaAsset.query.order_by(MediaAsset.created_at.desc()).limit(20).all()
    return render_template('dashboard.html', pages=pages, media=media)


@app.route('/pages')
@login_required
def list_pages():
    pages = Page.query.order_by(Page.created_at.desc()).all()
    return render_template('pages.html', pages=pages)


@app.route('/pages/new', methods=['GET', 'POST'])
@login_required
def new_page():
    if request.method == 'POST':
        title = request.form.get('title', '').strip()
        slug = request.form.get('slug', '').strip() or title.lower().replace(' ', '-')
        content = request.form.get('content', '')
        excerpt = request.form.get('excerpt', '').strip()
        status = request.form.get('status', 'draft')
        featured_image_id = request.form.get('featured_image') or None

        page = Page(
            title=title, slug=slug, content=content, excerpt=excerpt,
            status=status, author_id=current_user.id, featured_image=featured_image_id,
        )
        if status == 'published':
            page.published_at = datetime.utcnow()
        db.session.add(page)
        db.session.commit()
        flash('Page created.', 'success')
        return redirect(url_for('list_pages'))
    media = MediaAsset.query.all()
    return render_template('page_form.html', page=None, media=media)


@app.route('/pages/<int:page_id>/edit', methods=['GET', 'POST'])
@login_required
def edit_page(page_id):
    page = db.session.get(Page, page_id) or abort(404)
    if not current_user.is_admin() and page.author_id != current_user.id:
        abort(403)
    if request.method == 'POST':
        page.title = request.form.get('title', '').strip()
        page.slug = request.form.get('slug', '').strip() or page.title.lower().replace(' ', '-')
        page.content = request.form.get('content', '')
        page.excerpt = request.form.get('excerpt', '').strip()
        page.status = request.form.get('status', 'draft')
        page.featured_image = request.form.get('featured_image') or None
        if page.status == 'published' and not page.published_at:
            page.published_at = datetime.utcnow()
        db.session.commit()
        flash('Page updated.', 'success')
        return redirect(url_for('list_pages'))
    media = MediaAsset.query.all()
    return render_template('page_form.html', page=page, media=media)


@app.route('/pages/<int:page_id>/delete', methods=['POST'])
@login_required
def delete_page(page_id):
    page = db.session.get(Page, page_id) or abort(404)
    if not current_user.is_admin() and page.author_id != current_user.id:
        abort(403)
    db.session.delete(page)
    db.session.commit()
    flash('Page deleted.', 'success')
    return redirect(url_for('list_pages'))


@app.route('/page/<slug>')
def view_page(slug):
    page = Page.query.filter_by(slug=slug, status='published').first_or_404()
    return render_template('view_page.html', page=page)


@app.route('/media/upload', methods=['POST'])
@login_required
def upload_media():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    if not allowed_file(file.filename):
        return jsonify({'error': 'File type not allowed'}), 400

    filename = secure_filename(file.filename)
    unique_name = f"{datetime.utcnow().strftime('%Y%m%d%H%M%S')}_{filename}"
    key = f"{app.config['S3_MEDIA_PREFIX']}{unique_name}"

    try:
        url = upload_to_s3(file, key)
    except ClientError as e:
        return jsonify({'error': str(e)}), 500

    asset = MediaAsset(
        filename=unique_name,
        original_filename=file.filename,
        s3_key=key,
        s3_url=url,
        content_type=file.content_type,
        file_size=len(file.read()) if hasattr(file, 'read') else 0,
        uploaded_by=current_user.id,
    )
    db.session.add(asset)
    db.session.commit()
    return jsonify({'id': asset.id, 'url': url, 'filename': asset.filename})


@app.route('/media')
@login_required
def list_media():
    media = MediaAsset.query.order_by(MediaAsset.created_at.desc()).all()
    return render_template('media.html', media=media)


@app.route('/media/<int:asset_id>/delete', methods=['POST'])
@login_required
def delete_media(asset_id):
    asset = db.session.get(MediaAsset, asset_id) or abort(404)
    try:
        s3_client.delete_object(Bucket=app.config['S3_BUCKET'], Key=asset.s3_key)
    except ClientError:
        pass
    db.session.delete(asset)
    db.session.commit()
    flash('Media deleted.', 'success')
    return redirect(url_for('list_media'))


@app.route('/health')
def health():
    return jsonify({'status': 'ok', 'service': 'cms'}), 200


@app.route('/robots.txt')
def robots():
    return send_from_directory('static', 'robots.txt')


@app.cli.command('init-db')
def init_db_command():
    db.create_all()
    print('Initialized the database.')


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)))
