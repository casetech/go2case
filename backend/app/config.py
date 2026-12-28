from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://case:case@localhost:5432/go2case"
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 480
    # Comma-separated list of origins allowed to call the API from a browser.
    cors_origins: str = "http://localhost:4200"
    # Public address of the site, used for links in sitemap.xml.
    site_url: str = "https://go2case.com"
    # Add the standard course catalog when a site has no courses yet.
    seed_default_courses: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
