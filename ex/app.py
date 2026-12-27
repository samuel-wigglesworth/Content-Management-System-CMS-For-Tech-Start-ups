import os
from datetime import datetime, timedelta

from flask import (
    Flask, render_template, request, redirect, url_for,
    flash, abort, send_from_directory, jsonify, current_app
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
from sqlalchemy.exc import IntegrityError

import boto3
from botocore.exceptions import ClientError, BotoCoreError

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
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB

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


def form_values(form):
    return {
        'title': (form.get('title') or '').strip(),
        'slug': (form.get('slug') or '').strip(),
        'excerpt': (form.get('excerpt') or '').strip(),
        'content': form.get('content') or '',
        'status': form.get('status') or 'draft',
        'featured_image': (form.get('featured_image') or '').strip(),
    }


def page_form_values(page=None):
    if page is None:
        return {
            'title': '',
            'slug': '',
            'excerpt': '',
            'content': '',
            'status': 'draft',
            'featured_image': '',
        }
    return {
        'title': page.title,
        'slug': page.slug,
        'excerpt': page.excerpt or '',
        'content': page.content or '',
        'status': page.status,
        'featured_image': str(page.featured_image) if page.featured_image else '',
    }


def normalize_slug(title, slug):
    slug = (slug or '').strip()
    if not slug:
        slug = title.strip().lower().replace(' ', '-')
    return slug


def slug_available(slug, exclude_id=None):
    query = Page.query.filter(Page.slug == slug)
    if exclude_id is not None:
        query = query.filter(Page.id != exclude_id)
    return query.first() is None


def parse_featured_image(raw):
    raw = (raw or '').strip()
    if not raw:
        return None, None
    try:
        media_id = int(raw)
    except (TypeError, ValueError):
        return None, 'Select a valid featured image.'
    if db.session.get(MediaAsset, media_id) is None:
        return None, 'The selected featured image no longer exists.'
    return media_id, None


def render_page_form(page, values, status=200):
    return render_template(
        'page_form.html', page=page, values=values,
        media=MediaAsset.query.all(),
    ), status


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
    try:
        inspector = inspect(db.engine)
        if not inspector.has_table('users'):
            db.create_all()
            if not User.query.filter_by(username='admin').first():
                admin = User(username='admin', email='admin@example.com', role='admin')
                admin.set_password('admin123')
                db.session.add(admin)
                db.session.commit()
    except Exception:
        current_app.logger.warning('Schema setup skipped; database unavailable', exc_info=True)
        try:
            db.session.rollback()
        except Exception:
            pass


_schema_ready = False


@app.before_request
def _ensure_schema():
    global _schema_ready
    if request.endpoint in ('health', 'static'):
        return
    if not _schema_ready:
        ensure_tables()
        _schema_ready = True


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
        values = form_values(request.form)
        title = values['title']
        slug = normalize_slug(title, values['slug'])
        values['title'] = title
        values['slug'] = slug
        featured_id, error = parse_featured_image(values['featured_image'])

        if not title:
            error = 'Title is required.'
        elif not slug:
            error = 'Slug is required.'
        elif not slug_available(slug):
            error = f'A page with the slug "{slug}" already exists.'

        if error:
            flash(error, 'error')
            return render_page_form(None, values, 400)

        page = Page(
            title=title, slug=slug, content=values['content'],
            excerpt=values['excerpt'], status=values['status'],
            author_id=current_user.id,
            featured_image=str(featured_id) if featured_id else None,
        )
        if values['status'] == 'published':
            page.published_at = datetime.utcnow()
        db.session.add(page)
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            flash(f'A page with the slug "{slug}" already exists.', 'error')
            return render_page_form(None, values, 400)
        flash('Page created.', 'success')
        return redirect(url_for('list_pages'))

    return render_page_form(None, page_form_values(None))


@app.route('/pages/<int:page_id>/edit', methods=['GET', 'POST'])
@login_required
def edit_page(page_id):
    page = db.session.get(Page, page_id) or abort(404)
    if not current_user.is_admin() and page.author_id != current_user.id:
        abort(403)
    if request.method == 'POST':
        values = form_values(request.form)
        title = values['title']
        slug = normalize_slug(title, values['slug'])
        values['title'] = title
        values['slug'] = slug
        featured_id, error = parse_featured_image(values['featured_image'])

        if not title:
            error = 'Title is required.'
        elif not slug:
            error = 'Slug is required.'
        elif not slug_available(slug, exclude_id=page.id):
            error = f'A page with the slug "{slug}" already exists.'

        if error:
            flash(error, 'error')
            return render_page_form(page, values, 400)

        page.title = title
        page.slug = slug
        page.content = values['content']
        page.excerpt = values['excerpt']
        page.status = values['status']
        page.featured_image = str(featured_id) if featured_id else None
        if page.status == 'published' and not page.published_at:
            page.published_at = datetime.utcnow()
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            flash(f'A page with the slug "{slug}" already exists.', 'error')
            return render_page_form(page, values, 400)
        flash('Page updated.', 'success')
        return redirect(url_for('list_pages'))

    return render_page_form(page, page_form_values(page))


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
    page = Page.query.filter_by(slug=slug).first_or_404()
    if page.status != 'published' and not (current_user.is_authenticated and (current_user.is_admin() or page.author_id == current_user.id)):
        abort(404)
    featured_media = None
    if page.featured_image:
        try:
            featured_media = db.session.get(MediaAsset, int(page.featured_image))
        except (TypeError, ValueError):
            featured_media = None
    return render_template(
        'view_page.html', page=page, featured_media=featured_media
    )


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
        file.stream.seek(0, os.SEEK_END)
        file_size = file.stream.tell()
        file.stream.seek(0)
    except (OSError, ValueError):
        file_size = len(file.read())
        file.stream.seek(0)

    try:
        url = upload_to_s3(file, key)
    except (ClientError, BotoCoreError) as e:
        current_app.logger.warning('S3 upload failed: %s', e)
        return jsonify({'error': 'Could not upload the file.'}), 502

    asset = MediaAsset(
        filename=unique_name,
        original_filename=file.filename,
        s3_key=key,
        s3_url=url,
        content_type=file.content_type,
        file_size=file_size,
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
    bucket = app.config.get('S3_BUCKET')
    if bucket:
        try:
            s3_client.delete_object(Bucket=bucket, Key=asset.s3_key)
        except (ClientError, BotoCoreError):
            current_app.logger.warning(
                'Failed to delete S3 object %s', asset.s3_key, exc_info=True
            )
    db.session.delete(asset)
    db.session.commit()
    flash('Media deleted.', 'success')
    return redirect(url_for('list_media'))


@app.route('/health')
def health():
    return jsonify({'status': 'ok', 'service': 'cms'}), 200


@app.errorhandler(404)
def not_found(error):
    return render_template('error.html', code=404), 404


@app.errorhandler(500)
def internal_error(error):
    try:
        db.session.rollback()
    except Exception:
        pass
    current_app.logger.error('Unhandled application error', exc_info=error)
    return render_template('error.html', code=500), 500


@app.errorhandler(Exception)
def handle_any_error(error):
    # Let HTTP exceptions (404, 403, etc.) fall through to their own handlers
    from werkzeug.exceptions import HTTPException
    if isinstance(error, HTTPException):
        raise error
    code = 500
    try:
        db.session.rollback()
    except Exception:
        pass
    current_app.logger.error('Unhandled exception', exc_info=error)
    return render_template('error.html', code=code), code


@app.errorhandler(413)
def request_too_large(error):
    if request.path.startswith('/media/upload'):
        return jsonify({'error': 'File too large (max 500MB).'}), 413
    return render_template('error.html', code=413), 413


@app.route('/robots.txt')
def robots():
    return send_from_directory('static', 'robots.txt')


@app.cli.command('init-db')
def init_db_command():
    db.create_all()
    print('Initialized the database.')


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=int(os.environ.get('PORT', 5000)))
