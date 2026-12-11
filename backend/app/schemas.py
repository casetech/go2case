from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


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
