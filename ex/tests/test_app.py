import io

import app as appmod
from app import db, MediaAsset, Page


def upload(client, content=b'fake-image-bytes', filename='pic.png'):
    response = client.post(
        '/media/upload',
        data={'file': (io.BytesIO(content), filename)},
        content_type='multipart/form-data',
    )
    assert response.status_code == 200
    return response.get_json()


def create_page(client, title, slug, **overrides):
    data = {
        'title': title,
        'slug': slug,
        'content': 'Body content',
        'excerpt': 'Excerpt',
        'status': 'draft',
        'featured_image': '',
    }
    data.update(overrides)
    return client.post('/pages/new', data=data)


def test_health(client):
    assert client.get('/health').status_code == 200


def test_health_does_not_require_schema(client):
    with appmod.app.app_context():
        db.drop_all()
    assert client.get('/health').status_code == 200


def test_create_and_view_page_with_featured_image(auth):
    result = upload(auth)
    response = create_page(
        auth, 'Hello World', 'hello-world',
        status='published', featured_image=str(result['id']),
    )
    assert response.status_code == 302

    response = auth.get('/page/hello-world')
    assert response.status_code == 200
    assert '<img' in response.text
    assert result['url'] in response.text


def test_duplicate_slug_on_create_returns_400(auth):
    assert create_page(auth, 'First', 'taken').status_code == 302

    response = create_page(auth, 'Second', 'taken')
    assert response.status_code == 400
    assert 'already exists' in response.text

    with appmod.app.app_context():
        assert Page.query.filter_by(slug='taken').count() == 1


def test_duplicate_slug_on_edit_returns_400(auth):
    create_page(auth, 'First', 'first')
    create_page(auth, 'Second', 'second')

    with appmod.app.app_context():
        first_id = Page.query.filter_by(slug='first').one().id

    response = auth.post(f'/pages/{first_id}/edit', data={
        'title': 'First renamed',
        'slug': 'second',
        'content': 'x',
        'excerpt': '',
        'status': 'draft',
        'featured_image': '',
    })
    assert response.status_code == 400
    assert 'already exists' in response.text

    with appmod.app.app_context():
        page = db.session.get(Page, first_id)
        assert page.slug == 'first'
        assert page.title == 'First'


def test_empty_title_returns_400(auth):
    response = create_page(auth, '', '')
    assert response.status_code == 400
    assert 'Title is required' in response.text

    with appmod.app.app_context():
        assert Page.query.count() == 0


def test_slug_is_generated_from_title(auth):
    response = create_page(auth, 'My New Page', '', status='published')
    assert response.status_code == 302
    assert auth.get('/page/my-new-page').status_code == 200


def test_invalid_featured_image_returns_400(auth):
    response = create_page(
        auth, 'Bad Image', 'bad-image', featured_image='999999'
    )
    assert response.status_code == 400
    assert 'no longer exists' in response.text

    response = create_page(
        auth, 'Bad Image 2', 'bad-image-2', featured_image='not-a-number'
    )
    assert response.status_code == 400
    assert 'valid featured image' in response.text


def test_upload_records_file_size(auth):
    result = upload(auth, content=b'x' * 42)
    with appmod.app.app_context():
        asset = db.session.get(MediaAsset, result['id'])
        assert asset.file_size == 42


def test_delete_media_removes_asset(auth, fake_s3):
    result = upload(auth)
    key = next(iter(fake_s3.objects))

    response = auth.post(f"/media/{result['id']}/delete")
    assert response.status_code == 302

    with appmod.app.app_context():
        assert db.session.get(MediaAsset, result['id']) is None
    assert key not in fake_s3.objects


def test_unpublished_page_is_not_public(auth):
    create_page(auth, 'Draft', 'draft-page')
    assert auth.get('/page/draft-page').status_code == 404


def test_edit_updates_page(auth):
    create_page(auth, 'Old Title', 'old-slug')

    with appmod.app.app_context():
        page_id = Page.query.filter_by(slug='old-slug').one().id

    response = auth.post(f'/pages/{page_id}/edit', data={
        'title': 'New Title',
        'slug': 'new-slug',
        'content': 'Updated',
        'excerpt': '',
        'status': 'published',
        'featured_image': '',
    })
    assert response.status_code == 302
    assert auth.get('/page/new-slug').status_code == 200
    assert auth.get('/page/old-slug').status_code == 404


def test_form_values_are_preserved_on_validation_error(auth):
    create_page(auth, 'Original', 'original')

    with appmod.app.app_context():
        page_id = Page.query.filter_by(slug='original').one().id

    response = auth.post(f'/pages/{page_id}/edit', data={
        'title': '',
        'slug': 'original',
        'content': 'Untouched',
        'excerpt': '',
        'status': 'draft',
        'featured_image': '',
    })
    assert response.status_code == 400
    assert 'Untouched' in response.text


def test_unexpected_error_returns_friendly_page(auth, monkeypatch):
    def boom():
        raise RuntimeError('boom')

    monkeypatch.setitem(appmod.app.view_functions, 'health', boom)
    response = auth.get('/health')
    assert response.status_code == 500
    assert 'Something went wrong' in response.text