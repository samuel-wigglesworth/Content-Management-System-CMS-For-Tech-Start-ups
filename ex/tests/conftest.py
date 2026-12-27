import io
import os
import sys
import tempfile

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

os.environ['DATABASE_URL'] = 'sqlite:///' + os.path.join(
    tempfile.mkdtemp(prefix='cms-tests-'), 'test.db'
)
os.environ['SECRET_KEY'] = 'test-secret-key'
os.environ['S3_BUCKET'] = 'test-bucket'
os.environ['AWS_REGION'] = 'us-east-1'

import app as appmod
from app import db


class FakeS3:
    def __init__(self):
        self.objects = {}

    def upload_fileobj(self, fileobj, bucket, key, ExtraArgs=None):
        self.objects[key] = fileobj.read()
        return appmod.s3_url_for_key(key)

    def delete_object(self, Bucket, Key):
        self.objects.pop(Key, None)


@pytest.fixture
def fake_s3(monkeypatch):
    s3 = FakeS3()
    monkeypatch.setattr(appmod, 's3_client', s3)
    return s3


@pytest.fixture
def client(fake_s3):
    appmod.app.config.update(TESTING=False, WTF_CSRF_ENABLED=False)
    with appmod.app.app_context():
        db.drop_all()
        appmod.ensure_tables()
        appmod._schema_ready = True
    return appmod.app.test_client()


@pytest.fixture
def auth(client):
    response = client.post(
        '/login', data={'username': 'admin', 'password': 'admin123'}
    )
    assert response.status_code == 302
    return client