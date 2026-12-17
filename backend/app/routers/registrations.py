"""Course registration: a public sign-up form and the admin inbox that follows up on it.

Payment is not taken yet. Each registration stores the amount due and Stripe fields, so a later
step can create a Stripe Checkout Session for it and mark it paid from a webhook.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import registrations as reg
from ..database import get_db
from ..models import Course, CourseSession, Registration
from ..schemas import (
    RegistrationCounts,
    RegistrationCreate,
    RegistrationOut,
    RegistrationReceipt,
    RegistrationUpdate,
)
from ..security import get_current_admin

public_router = APIRouter(prefix="/api/courses", tags=["public"])
admin_router = APIRouter(
    prefix="/api/admin/registrations",
    tags=["admin: registrations"],
    dependencies=[Depends(get_current_admin)],
)


def _client_address(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")


@public_router.post(
    "/{course_id}/registrations",
    response_model=RegistrationReceipt,
    status_code=status.HTTP_201_CREATED,
)
def register(course_id: int, body: RegistrationCreate, request: Request, db: Session = Depends(get_db)):
    course = db.get(Course, course_id)
    if course is None or not course.is_published:
        raise HTTPException(status_code=404, detail="Course not found")

    session: CourseSession | None = None
    if body.session_id is not None:
        session = db.get(CourseSession, body.session_id)
        if session is None or session.course_id != course.id:
            raise HTTPException(status_code=422, detail="That class date isn't available. Please pick another.")
        if (session.end_date or session.start_date) < date.today():
            raise HTTPException(status_code=422, detail="That class has already taken place. Please pick another date.")
        if session.is_full:
            raise HTTPException(status_code=422, detail="That class is full. Please pick another date.")
        if session.seats is not None and body.seats > session.seats:
            raise HTTPException(
                status_code=422,
                detail=f"Only {session.seats} seat{'s' if session.seats != 1 else ''} left in that class.",
            )
    elif course.sessions and any((s.end_date or s.start_date) >= date.today() and not s.is_full for s in course.sessions):
        raise HTTPException(status_code=422, detail="Please choose a class date.")

    receipt_message = (
        "Thanks! Your registration has been received. We'll email you within one business day "
        "to confirm your seat and next steps."
    )

    # Bots fill in hidden fields; pretend it worked and store nothing.
    if body.website.strip():
        return RegistrationReceipt(
            id=0, course_title=course.title, session_label="", seats=body.seats,
            amount_cents=None, payment_required=False, message=receipt_message,
        )

    if not reg.overall.allow("all") or not reg.per_client.allow(_client_address(request)):
        raise HTTPException(status_code=429, detail="Too many registrations from here. Please try again in a few minutes.")

    price = reg.unit_price(course, session)
    record = Registration(
        course_id=course.id,
        session_id=session.id if session else None,
        course_title=course.title,
        session_label=reg.session_label(session) if session else "Date to be arranged",
        name=body.name.strip(),
        email=body.email.strip().lower(),
        phone=body.phone.strip(),
        organization=body.organization.strip(),
        seats=body.seats,
        note=body.note.strip(),
        amount_cents=price * body.seats if price is not None else None,
        payment_status="not_started" if price else "not_required",
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return RegistrationReceipt(
        id=record.id,
        course_title=record.course_title,
        session_label=record.session_label,
        seats=record.seats,
        amount_cents=record.amount_cents,
        payment_required=False,  # becomes True once Stripe Checkout is connected
        message=receipt_message,
    )


# ---------- Admin ----------

def _get_or_404(db: Session, registration_id: int) -> Registration:
    record = db.get(Registration, registration_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Registration not found")
    return record


@admin_router.get("", response_model=list[RegistrationOut])
def list_registrations(
    status_filter: str | None = None,
    course_id: int | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(Registration).order_by(Registration.created_at.desc())
    if status_filter:
        stmt = stmt.where(Registration.status == status_filter)
    if course_id is not None:
        stmt = stmt.where(Registration.course_id == course_id)
    return db.scalars(stmt).all()


@admin_router.get("/counts", response_model=RegistrationCounts)
def registration_counts(db: Session = Depends(get_db)):
    total = db.scalar(select(func.count()).select_from(Registration)) or 0
    new = db.scalar(select(func.count()).select_from(Registration).where(Registration.status == "new")) or 0
    return RegistrationCounts(new=new, total=total)


@admin_router.get("/{registration_id}", response_model=RegistrationOut)
def get_registration(registration_id: int, db: Session = Depends(get_db)):
    return _get_or_404(db, registration_id)


@admin_router.patch("/{registration_id}", response_model=RegistrationOut)
def update_registration(registration_id: int, body: RegistrationUpdate, db: Session = Depends(get_db)):
    record = _get_or_404(db, registration_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(record, field, value)
    db.commit()
    db.refresh(record)
    return record


@admin_router.delete("/{registration_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_registration(registration_id: int, db: Session = Depends(get_db)):
    record = _get_or_404(db, registration_id)
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
