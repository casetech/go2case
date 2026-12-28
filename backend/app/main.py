import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, engine
from .routers import admin_jobs, admin_videos, auth, courses, public, registrations, seo

log = logging.getLogger("go2case")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if settings.jwt_secret == "change-me-in-production":
        log.warning("JWT_SECRET is the default value. Set a long random JWT_SECRET before going live.")
    # Creates any missing tables. For later schema changes, add Alembic migrations.
    Base.metadata.create_all(bind=engine)
    # A brand-new site starts with the standard course catalog.
    from .database import SessionLocal
    from .seed_courses import seed_if_empty

    added = []
    if settings.seed_default_courses:
        with SessionLocal() as db:
            added = seed_if_empty(db)
    if added:
        log.info("Added default courses: %s", ", ".join(added))
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Case Technologies API", version="1.0.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(public.router)
    app.include_router(auth.router)
    app.include_router(admin_jobs.router)
    app.include_router(admin_videos.router)
    app.include_router(courses.public_router)
    app.include_router(courses.admin_router)
    app.include_router(registrations.public_router)
    app.include_router(registrations.admin_router)
    app.include_router(seo.router)

    @app.get("/api/health", tags=["health"])
    def health():
        return {"status": "ok"}

    return app


app = create_app()
