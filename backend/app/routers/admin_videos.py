"""Video management. Admins add a video by pasting any YouTube link."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Video
from ..schemas import VideoCreate, VideoOut, VideoUpdate
from ..security import get_current_admin
from ..youtube import extract_video_id, fetch_video_info, thumbnail_for

router = APIRouter(
    prefix="/api/admin/videos",
    tags=["admin: videos"],
    dependencies=[Depends(get_current_admin)],
)


def _get_or_404(db: Session, video_id: int) -> Video:
    video = db.get(Video, video_id)
    if video is None:
        raise HTTPException(status_code=404, detail="Video not found")
    return video


@router.get("", response_model=list[VideoOut])
def list_all_videos(db: Session = Depends(get_db)):
    stmt = select(Video).order_by(Video.sort_order.asc(), Video.created_at.desc())
    return db.scalars(stmt).all()


@router.post("", response_model=VideoOut, status_code=status.HTTP_201_CREATED)
async def add_video(body: VideoCreate, db: Session = Depends(get_db)):
    youtube_id = extract_video_id(body.url)
    if youtube_id is None:
        raise HTTPException(status_code=422, detail="That doesn't look like a YouTube video link")
    if db.scalar(select(Video).where(Video.youtube_id == youtube_id)):
        raise HTTPException(status_code=409, detail="That video is already on the site")

    title = body.title
    thumbnail = thumbnail_for(youtube_id)
    try:
        info = await fetch_video_info(youtube_id)
    except Exception:
        info = None
        if not title:
            raise HTTPException(
                status_code=502,
                detail="Couldn't reach YouTube to look up the title. Enter a title and try again.",
            )
    else:
        if info is None:
            raise HTTPException(
                status_code=422,
                detail="YouTube couldn't find that video. Check it's public or unlisted.",
            )
    if info is not None:
        title = title or info.title
        thumbnail = info.thumbnail_url

    video = Video(
        youtube_id=youtube_id,
        title=title,
        description=body.description,
        thumbnail_url=thumbnail,
        is_published=body.is_published,
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    return video


@router.patch("/{video_id}", response_model=VideoOut)
def update_video(video_id: int, body: VideoUpdate, db: Session = Depends(get_db)):
    video = _get_or_404(db, video_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(video, field, value)
    db.commit()
    db.refresh(video)
    return video


@router.delete("/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(video_id: int, db: Session = Depends(get_db)):
    video = _get_or_404(db, video_id)
    db.delete(video)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
