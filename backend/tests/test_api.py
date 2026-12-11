import os
import tempfile

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("sqlalchemy")

_db_file = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{_db_file}"
os.environ["JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256"

from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AdminUser  # noqa: E402
from app.routers import admin_videos  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.youtube import VideoInfo  # noqa: E402

EMAIL = "admin@go2case.com"
PASSWORD = "correct-horse-battery"


@pytest.fixture
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        db.add(AdminUser(email=EMAIL, password_hash=hash_password(PASSWORD)))
        db.commit()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def auth(client):
    r = client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_login_rejects_wrong_password(client):
    r = client.post("/api/auth/login", json={"email": EMAIL, "password": "nope"})
    assert r.status_code == 401
    r = client.post("/api/auth/login", json={"email": "who@x.com", "password": "nope"})
    assert r.status_code == 401


def test_login_is_case_insensitive_on_email(client):
    r = client.post("/api/auth/login", json={"email": EMAIL.upper(), "password": PASSWORD})
    assert r.status_code == 200


def test_admin_routes_need_a_token(client):
    assert client.get("/api/admin/jobs").status_code == 401
    assert client.post("/api/admin/videos", json={"url": "x"}).status_code == 401
    bad = {"Authorization": "Bearer not-a-token"}
    assert client.get("/api/admin/jobs", headers=bad).status_code == 401


def test_job_lifecycle(client, auth):
    r = client.post(
        "/api/admin/jobs",
        headers=auth,
        json={"title": "Cloud Engineer", "location": "Remote", "is_published": False},
    )
    assert r.status_code == 201
    job_id = r.json()["id"]

    # Drafts stay off the public board.
    assert client.get("/api/jobs").json() == []
    assert client.get(f"/api/jobs/{job_id}").status_code == 404

    r = client.patch(f"/api/admin/jobs/{job_id}", headers=auth, json={"is_published": True})
    assert r.json()["is_published"] is True
    assert r.json()["title"] == "Cloud Engineer"

    public = client.get("/api/jobs").json()
    assert [j["id"] for j in public] == [job_id]
    assert client.get(f"/api/jobs/{job_id}").status_code == 200

    assert client.delete(f"/api/admin/jobs/{job_id}", headers=auth).status_code == 204
    assert client.get("/api/admin/jobs", headers=auth).json() == []


def test_add_video_from_link(client, auth, monkeypatch):
    async def fake_fetch(youtube_id):
        return VideoInfo(youtube_id, "Case Tech overview", f"https://i.ytimg.com/vi/{youtube_id}/hqdefault.jpg")

    monkeypatch.setattr(admin_videos, "fetch_video_info", fake_fetch)

    r = client.post("/api/admin/videos", headers=auth, json={"url": "https://youtu.be/dQw4w9WgXcQ"})
    assert r.status_code == 201
    assert r.json()["youtube_id"] == "dQw4w9WgXcQ"
    assert r.json()["title"] == "Case Tech overview"

    # Same video again is refused.
    r = client.post(
        "/api/admin/videos", headers=auth, json={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"}
    )
    assert r.status_code == 409

    assert len(client.get("/api/videos").json()) == 1


def test_add_video_rejects_bad_links(client, auth):
    r = client.post("/api/admin/videos", headers=auth, json={"url": "https://example.com/video"})
    assert r.status_code == 422


def test_add_video_when_youtube_unreachable(client, auth, monkeypatch):
    async def broken_fetch(youtube_id):
        raise ConnectionError("offline")

    monkeypatch.setattr(admin_videos, "fetch_video_info", broken_fetch)

    url = "https://youtu.be/aaaaaaaaaaa"
    assert client.post("/api/admin/videos", headers=auth, json={"url": url}).status_code == 502
    r = client.post("/api/admin/videos", headers=auth, json={"url": url, "title": "Typed title"})
    assert r.status_code == 201
    assert r.json()["title"] == "Typed title"


def test_unpublished_videos_are_hidden(client, auth, monkeypatch):
    async def fake_fetch(youtube_id):
        return VideoInfo(youtube_id, "Hidden", "https://i.ytimg.com/x.jpg")

    monkeypatch.setattr(admin_videos, "fetch_video_info", fake_fetch)
    r = client.post(
        "/api/admin/videos",
        headers=auth,
        json={"url": "https://youtu.be/bbbbbbbbbbb", "is_published": False},
    )
    assert r.status_code == 201
    assert client.get("/api/videos").json() == []
    assert len(client.get("/api/admin/videos", headers=auth).json()) == 1
