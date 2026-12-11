from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=256)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str


# ---------- Jobs ----------

class JobBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    department: str = Field(default="", max_length=120)
    location: str = Field(default="", max_length=120)
    employment_type: str = Field(default="Full-time", max_length=60)
    clearance: str | None = Field(default=None, max_length=120)
    summary: str = Field(default="", max_length=500)
    description: str = ""
    apply_url: str | None = Field(default=None, max_length=500)
    apply_email: str | None = Field(default=None, max_length=255)
    is_published: bool = False


class JobCreate(JobBase):
    pass


class JobUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    department: str | None = Field(default=None, max_length=120)
    location: str | None = Field(default=None, max_length=120)
    employment_type: str | None = Field(default=None, max_length=60)
    clearance: str | None = Field(default=None, max_length=120)
    summary: str | None = Field(default=None, max_length=500)
    description: str | None = None
    apply_url: str | None = Field(default=None, max_length=500)
    apply_email: str | None = Field(default=None, max_length=255)
    is_published: bool | None = None


class JobOut(JobBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


# ---------- Videos ----------

class VideoCreate(BaseModel):
    url: str = Field(min_length=5, max_length=500, description="Any YouTube video link")
    title: str | None = Field(default=None, max_length=300, description="Overrides YouTube's title")
    description: str = ""
    is_published: bool = True


class VideoUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = None
    is_published: bool | None = None
    sort_order: int | None = None


class VideoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    youtube_id: str
    title: str
    description: str
    thumbnail_url: str
    is_published: bool
    sort_order: int
    created_at: datetime


# ---------- Courses ----------

class SessionIn(BaseModel):
    start_date: date
    end_date: date | None = None
    schedule: str = Field(default="", max_length=120)
    delivery: str = Field(default="Virtual", max_length=30)
    location: str = Field(default="", max_length=200)
    price_cents: int | None = Field(default=None, ge=0, description="Overrides the course price")
    seats: int | None = Field(default=None, ge=0)
    is_full: bool = False

    @model_validator(mode="after")
    def end_not_before_start(self):
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("A session's end date can't be before its start date")
        return self


class SessionOut(SessionIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class CourseBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: str = Field(default="", max_length=120)
    summary: str = Field(default="", max_length=500)
    description: str = ""
    duration: str = Field(default="", max_length=120)
    price_cents: int | None = Field(default=None, ge=0, description="Price in cents; null = contact us")
    price_note: str = Field(default="", max_length=120)
    register_url: str | None = Field(default=None, max_length=500)
    register_email: str | None = Field(default=None, max_length=255)
    is_published: bool = False
    sort_order: int = 0


class CourseCreate(CourseBase):
    sessions: list[SessionIn] = []


class CourseUpdate(BaseModel):
    """Only the fields sent are changed. Sending `sessions` replaces the whole schedule."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = Field(default=None, max_length=120)
    summary: str | None = Field(default=None, max_length=500)
    description: str | None = None
    duration: str | None = Field(default=None, max_length=120)
    price_cents: int | None = Field(default=None, ge=0)
    price_note: str | None = Field(default=None, max_length=120)
    register_url: str | None = Field(default=None, max_length=500)
    register_email: str | None = Field(default=None, max_length=255)
    is_published: bool | None = None
    sort_order: int | None = None
    sessions: list[SessionIn] | None = None


class CourseOut(CourseBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sessions: list[SessionOut]
    created_at: datetime
    updated_at: datetime
