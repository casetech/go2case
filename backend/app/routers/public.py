"""Read-only endpoints the public site uses. Only published items are returned."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Job, Video
from ..schemas import JobOut, VideoOut

router = APIRouter(prefix="/api", tags=["public"])


@router.get("/jobs", response_model=list[JobOut])
def list_jobs(db: Session = Depends(get_db)):
    stmt = select(Job).where(Job.is_published.is_(True)).order_by(Job.created_at.desc())
    return db.scalars(stmt).all()


@router.get("/jobs/{job_id}", response_model=JobOut)
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is None or not job.is_published:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.get("/videos", response_model=list[VideoOut])
def list_videos(db: Session = Depends(get_db)):
    stmt = (
        select(Video)
        .where(Video.is_published.is_(True))
        .order_by(Video.sort_order.asc(), Video.created_at.desc())
    )
    return db.scalars(stmt).all()
