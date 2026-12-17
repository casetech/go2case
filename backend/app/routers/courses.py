"""Courses: a public catalog plus admin management of courses, dates and prices."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Course, CourseSession
from ..schemas import CourseCreate, CourseOut, CourseUpdate, SessionIn
from ..security import get_current_admin

public_router = APIRouter(prefix="/api/courses", tags=["public"])
admin_router = APIRouter(
    prefix="/api/admin/courses",
    tags=["admin: courses"],
    dependencies=[Depends(get_current_admin)],
)


def _ordered(stmt):
    return stmt.options(selectinload(Course.sessions)).order_by(
        Course.sort_order.asc(), Course.title.asc()
    )


def _public_view(course: Course) -> CourseOut:
    """The public only sees sessions that haven't finished yet."""
    out = CourseOut.model_validate(course)
    today = date.today()
    out.sessions = [s for s in out.sessions if (s.end_date or s.start_date) >= today]
    return out


def _session_models(sessions: list[SessionIn]) -> list[CourseSession]:
    return [CourseSession(**s.model_dump(exclude={"id"})) for s in sessions]


def _apply_sessions(course: Course, sessions: list[SessionIn]) -> None:
    """Make the course's schedule match `sessions`, keeping the ids of dates that already exist
    (so registrations stay linked to their class). Dates not sent are removed."""
    existing = {s.id: s for s in course.sessions}
    result: list[CourseSession] = []
    for item in sessions:
        data = item.model_dump(exclude={"id"})
        current = existing.get(item.id) if item.id is not None else None
        if current is not None:
            for field, value in data.items():
                setattr(current, field, value)
            result.append(current)
        else:
            result.append(CourseSession(**data))
    course.sessions = result


# ---------- Public ----------

@public_router.get("", response_model=list[CourseOut])
def list_courses(db: Session = Depends(get_db)):
    courses = db.scalars(_ordered(select(Course).where(Course.is_published.is_(True)))).all()
    return [_public_view(c) for c in courses]


@public_router.get("/{course_id}", response_model=CourseOut)
def get_course(course_id: int, db: Session = Depends(get_db)):
    course = db.get(Course, course_id)
    if course is None or not course.is_published:
        raise HTTPException(status_code=404, detail="Course not found")
    return _public_view(course)


# ---------- Admin ----------

def _get_or_404(db: Session, course_id: int) -> Course:
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    return course


@admin_router.get("", response_model=list[CourseOut])
def admin_list_courses(db: Session = Depends(get_db)):
    return db.scalars(_ordered(select(Course))).all()


@admin_router.post("", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
def create_course(body: CourseCreate, db: Session = Depends(get_db)):
    data = body.model_dump(exclude={"sessions"})
    course = Course(**data, sessions=_session_models(body.sessions))
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


@admin_router.get("/{course_id}", response_model=CourseOut)
def admin_get_course(course_id: int, db: Session = Depends(get_db)):
    return _get_or_404(db, course_id)


@admin_router.patch("/{course_id}", response_model=CourseOut)
def update_course(course_id: int, body: CourseUpdate, db: Session = Depends(get_db)):
    course = _get_or_404(db, course_id)
    changes = body.model_dump(exclude_unset=True, exclude={"sessions"})
    if "title" in changes and changes["title"] is None:
        raise HTTPException(status_code=422, detail="A course needs a title")
    for field, value in changes.items():
        setattr(course, field, value)
    if body.sessions is not None:
        _apply_sessions(course, body.sessions)
    db.commit()
    db.refresh(course)
    return course


@admin_router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: int, db: Session = Depends(get_db)):
    course = _get_or_404(db, course_id)
    db.delete(course)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
