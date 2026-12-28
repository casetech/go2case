"""sitemap.xml for search engines: the public pages plus every published job and course.
nginx serves it at /sitemap.xml."""

from datetime import datetime
from xml.sax.saxutils import escape

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import Course, Job

router = APIRouter(prefix="/api", tags=["seo"])

STATIC_PAGES = [
    ("/", "weekly", "1.0"),
    ("/courses", "weekly", "0.9"),
    ("/careers", "daily", "0.8"),
    ("/courses/register", "monthly", "0.6"),
    ("/videos", "monthly", "0.5"),
]


def _url(loc: str, lastmod: datetime | None = None, changefreq: str = "weekly", priority: str = "0.7") -> str:
    parts = [f"<loc>{escape(loc)}</loc>"]
    if lastmod is not None:
        parts.append(f"<lastmod>{lastmod.date().isoformat()}</lastmod>")
    parts.append(f"<changefreq>{changefreq}</changefreq>")
    parts.append(f"<priority>{priority}</priority>")
    return "  <url>" + "".join(parts) + "</url>"


def build_sitemap(base: str, jobs: list[Job], courses: list[Course]) -> str:
    base = base.rstrip("/")
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    lines += [_url(base + path, None, freq, prio) for path, freq, prio in STATIC_PAGES]
    lines += [_url(f"{base}/courses/{c.id}", c.updated_at, "weekly", "0.8") for c in courses]
    lines += [_url(f"{base}/careers/{j.id}", j.updated_at, "weekly", "0.7") for j in jobs]
    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


@router.get("/sitemap.xml", include_in_schema=False)
def sitemap(db: Session = Depends(get_db)):
    jobs = db.scalars(select(Job).where(Job.is_published.is_(True)).order_by(Job.id)).all()
    courses = db.scalars(select(Course).where(Course.is_published.is_(True)).order_by(Course.id)).all()
    xml = build_sitemap(get_settings().site_url, list(jobs), list(courses))
    return Response(xml, media_type="application/xml", headers={"Cache-Control": "public, max-age=3600"})
