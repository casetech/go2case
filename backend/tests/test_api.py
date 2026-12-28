import os
import tempfile

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("sqlalchemy")

_db_file = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["DATABASE_URL"] = f"sqlite:///{_db_file}"
os.environ["JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256"
os.environ["SEED_DEFAULT_COURSES"] = "false"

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
    from app import registrations as reg_helpers

    reg_helpers.per_client.reset()
    reg_helpers.overall.reset()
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


# ---------- Courses ----------

def _future(days: int) -> str:
    from datetime import date, timedelta

    return (date.today() + timedelta(days=days)).isoformat()


def test_course_lifecycle(client, auth):
    body = {
        "title": "AWS for Federal Teams",
        "category": "Cloud",
        "duration": "3 days",
        "price_cents": 149500,
        "price_note": "per person",
        "sessions": [
            {"start_date": _future(30), "end_date": _future(32), "delivery": "Virtual"},
            {"start_date": _future(-40), "end_date": _future(-38), "delivery": "In person", "location": "Washington, DC"},
        ],
    }
    r = client.post("/api/admin/courses", headers=auth, json=body)
    assert r.status_code == 201, r.text
    course = r.json()
    assert course["price_cents"] == 149500
    assert len(course["sessions"]) == 2
    cid = course["id"]

    # Drafts stay off the public catalog.
    assert client.get("/api/courses").json() == []
    assert client.get(f"/api/courses/{cid}").status_code == 404

    r = client.patch(f"/api/admin/courses/{cid}", headers=auth, json={"is_published": True})
    assert r.json()["is_published"] is True
    assert len(r.json()["sessions"]) == 2  # sessions untouched when not sent

    # The public sees only sessions that haven't ended.
    public = client.get("/api/courses").json()
    assert len(public) == 1
    assert [s["start_date"] for s in public[0]["sessions"]] == [_future(30)]

    # Admin still sees past sessions.
    admin_view = client.get(f"/api/admin/courses/{cid}", headers=auth).json()
    assert len(admin_view["sessions"]) == 2

    # Replacing the schedule and switching to "contact us" pricing.
    r = client.patch(
        f"/api/admin/courses/{cid}",
        headers=auth,
        json={"price_cents": None, "sessions": [{"start_date": _future(60), "price_cents": 99900, "is_full": True}]},
    )
    assert r.status_code == 200
    assert r.json()["price_cents"] is None
    assert [(s["price_cents"], s["is_full"]) for s in r.json()["sessions"]] == [(99900, True)]

    assert client.delete(f"/api/admin/courses/{cid}", headers=auth).status_code == 204
    assert client.get("/api/admin/courses", headers=auth).json() == []


def test_course_validation(client, auth):
    r = client.post(
        "/api/admin/courses",
        headers=auth,
        json={"title": "Bad dates", "sessions": [{"start_date": _future(10), "end_date": _future(5)}]},
    )
    assert r.status_code == 422
    r = client.post("/api/admin/courses", headers=auth, json={"title": "Negative", "price_cents": -1})
    assert r.status_code == 422


def test_course_admin_needs_token(client):
    assert client.get("/api/admin/courses").status_code == 401
    assert client.post("/api/admin/courses", json={"title": "x"}).status_code == 401


# ---------- Registrations ----------

def _published_course(client, auth, **extra):
    body = {
        "title": "Intro to AWS",
        "price_cents": 49500,
        "is_published": True,
        "sessions": [
            {"start_date": _future(20), "end_date": _future(21), "delivery": "Virtual", "seats": 10},
            {"start_date": _future(40), "delivery": "In person", "location": "Washington, DC", "is_full": True},
            {"start_date": _future(-30), "delivery": "Virtual"},
        ],
    }
    body.update(extra)
    r = client.post("/api/admin/courses", headers=auth, json=body)
    assert r.status_code == 201, r.text
    course = r.json()
    by_delivery = {s["delivery"] + ("-past" if s["start_date"] < _future(0) else ""): s["id"] for s in course["sessions"]}
    return course, by_delivery


def _person(**extra):
    data = {"name": "Dana Lee", "email": "Dana@Agency.gov", "organization": "DHS", "note": "Can we pay by PO?"}
    data.update(extra)
    return data


def test_register_for_a_class(client, auth):
    course, ids = _published_course(client, auth)
    r = client.post(f"/api/courses/{course['id']}/registrations", json=_person(session_id=ids["Virtual"], seats=2))
    assert r.status_code == 201, r.text
    receipt = r.json()
    assert receipt["amount_cents"] == 99000
    assert receipt["payment_required"] is False
    assert receipt["session_label"].endswith("Virtual")

    regs = client.get("/api/admin/registrations", headers=auth).json()
    assert len(regs) == 1
    rec = regs[0]
    assert rec["email"] == "dana@agency.gov"
    assert rec["status"] == "new"
    assert rec["payment_status"] == "not_started"
    assert rec["note"] == "Can we pay by PO?"
    assert rec["course_title"] == "Intro to AWS"
    assert client.get("/api/admin/registrations/counts", headers=auth).json() == {"new": 1, "total": 1}


def test_register_validation(client, auth):
    course, ids = _published_course(client, auth)
    url = f"/api/courses/{course['id']}/registrations"
    assert client.post(url, json=_person(session_id=ids["In person"])).status_code == 422       # full
    assert client.post(url, json=_person(session_id=ids["Virtual-past"])).status_code == 422    # past
    assert client.post(url, json=_person(session_id=ids["Virtual"], seats=11)).status_code == 422  # too many
    assert client.post(url, json=_person()).status_code == 422                                  # date needed
    assert client.post(url, json=_person(session_id=ids["Virtual"], email="not-an-email")).status_code == 422
    assert client.post(url, json=_person(session_id=ids["Virtual"], name="")).status_code == 422
    assert client.post("/api/courses/999/registrations", json=_person()).status_code == 404
    assert client.get("/api/admin/registrations", headers=auth).json() == []


def test_register_interest_when_no_dates(client, auth):
    course, _ = _published_course(client, auth, sessions=[])
    r = client.post(f"/api/courses/{course['id']}/registrations", json=_person())
    assert r.status_code == 201
    assert r.json()["session_label"] == "Date to be arranged"


def test_session_from_other_course_is_rejected(client, auth):
    a, ids = _published_course(client, auth)
    b, _ = _published_course(client, auth, title="Other")
    r = client.post(f"/api/courses/{b['id']}/registrations", json=_person(session_id=ids["Virtual"]))
    assert r.status_code == 422


def test_honeypot_stores_nothing(client, auth):
    course, ids = _published_course(client, auth)
    r = client.post(f"/api/courses/{course['id']}/registrations",
                    json=_person(session_id=ids["Virtual"], website="http://spam.example"))
    assert r.status_code == 201
    assert client.get("/api/admin/registrations", headers=auth).json() == []


def test_rate_limit(client, auth):
    course, ids = _published_course(client, auth)
    url = f"/api/courses/{course['id']}/registrations"
    codes = [client.post(url, json=_person(session_id=ids["Virtual"])).status_code for _ in range(6)]
    assert codes[:5] == [201] * 5 and codes[5] == 429


def test_admin_follow_up(client, auth):
    course, ids = _published_course(client, auth)
    rid = client.post(f"/api/courses/{course['id']}/registrations", json=_person(session_id=ids["Virtual"])).json()["id"]
    r = client.patch(f"/api/admin/registrations/{rid}", headers=auth,
                     json={"status": "contacted", "admin_notes": "Emailed invoice details"})
    assert r.status_code == 200
    assert r.json()["status"] == "contacted"
    assert r.json()["admin_notes"] == "Emailed invoice details"
    assert client.patch(f"/api/admin/registrations/{rid}", headers=auth, json={"status": "bogus"}).status_code == 422
    assert client.get("/api/admin/registrations?status_filter=contacted", headers=auth).json()[0]["id"] == rid
    assert client.get("/api/admin/registrations?status_filter=new", headers=auth).json() == []
    assert client.delete(f"/api/admin/registrations/{rid}", headers=auth).status_code == 204
    assert client.get("/api/admin/registrations", headers=auth).json() == []


def test_registrations_admin_needs_login(client):
    assert client.get("/api/admin/registrations").status_code == 401
    assert client.get("/api/admin/registrations/counts").status_code == 401


def test_editing_course_keeps_session_ids(client, auth):
    course, ids = _published_course(client, auth)
    sessions = client.get(f"/api/admin/courses/{course['id']}", headers=auth).json()["sessions"]
    keep = [s for s in sessions if s["id"] == ids["Virtual"]][0]
    keep["location"] = "Zoom"
    r = client.patch(f"/api/admin/courses/{course['id']}", headers=auth,
                     json={"sessions": [keep, {"start_date": _future(90), "delivery": "Hybrid"}]})
    assert r.status_code == 200
    new_sessions = r.json()["sessions"]
    assert ids["Virtual"] in [s["id"] for s in new_sessions]
    assert [s for s in new_sessions if s["id"] == ids["Virtual"]][0]["location"] == "Zoom"
    assert len(new_sessions) == 2


def test_new_site_has_default_courses(client):
    from app.seed_courses import DEFAULT_COURSES, seed_if_empty

    with SessionLocal() as db:
        seed_if_empty(db)
    titles = [c["title"] for c in client.get("/api/courses").json()]
    assert titles == [c["title"] for c in DEFAULT_COURSES]


def test_seed_adds_only_missing(client, auth):
    from app.seed_courses import add_missing_courses

    client.post("/api/admin/courses", headers=auth, json={"title": "Linux", "is_published": True})
    with SessionLocal() as db:
        added = add_missing_courses(db)
    assert "Linux" not in added and len(added) == 4
    with SessionLocal() as db:
        assert add_missing_courses(db) == []


def test_sitemap_lists_published_jobs_and_courses(client):
    from app.database import SessionLocal
    from app.models import Course, Job

    with SessionLocal() as db:
        db.add_all([
            Job(title="Cloud Engineer", department="", location="Remote", employment_type="Full-time",
                summary="", description="x", is_published=True),
            Job(title="Draft", department="", location="", employment_type="Full-time",
                summary="", description="x", is_published=False),
            Course(title="Terraform", category="", summary="", description="", duration="",
                   price_note="", is_published=True, sort_order=0),
        ])
        db.commit()
        published_job = db.query(Job).filter_by(title="Cloud Engineer").one().id
        draft_job = db.query(Job).filter_by(title="Draft").one().id
        course = db.query(Course).one().id

    r = client.get("/api/sitemap.xml")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/xml")
    body = r.text
    assert "<loc>https://go2case.com/</loc>" in body
    assert f"https://go2case.com/careers/{published_job}<" in body
    assert f"https://go2case.com/careers/{draft_job}<" not in body
    assert f"https://go2case.com/courses/{course}<" in body
    assert "/admin" not in body
