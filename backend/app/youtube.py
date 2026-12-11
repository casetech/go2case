"""Helpers for turning a pasted YouTube link into video details.

No API key is needed: titles come from YouTube's public oEmbed endpoint and
thumbnails from i.ytimg.com.
"""

import re
from dataclasses import dataclass
from urllib.parse import parse_qs, urlparse

_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
}


@dataclass
class VideoInfo:
    youtube_id: str
    title: str
    thumbnail_url: str


def extract_video_id(url: str) -> str | None:
    """Return the 11-character video id from any common YouTube link, or None."""
    url = url.strip()
    if _ID_RE.match(url):
        return url
    if "://" not in url:
        url = "https://" + url
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    parts = [p for p in parsed.path.split("/") if p]

    candidate: str | None = None
    if host in {"youtu.be", "www.youtu.be"}:
        candidate = parts[0] if parts else None
    elif host in _YOUTUBE_HOSTS:
        if parsed.path == "/watch":
            candidate = parse_qs(parsed.query).get("v", [None])[0]
        elif len(parts) >= 2 and parts[0] in {"embed", "shorts", "live", "v"}:
            candidate = parts[1]

    if candidate and _ID_RE.match(candidate):
        return candidate
    return None


def thumbnail_for(youtube_id: str) -> str:
    return f"https://i.ytimg.com/vi/{youtube_id}/hqdefault.jpg"


async def fetch_video_info(youtube_id: str) -> VideoInfo | None:
    """Look the video up on YouTube. Returns None if YouTube doesn't know it
    (private, deleted or a bad id)."""
    import httpx  # imported here so the id helpers work without httpx installed

    watch_url = f"https://www.youtube.com/watch?v={youtube_id}"
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(
            "https://www.youtube.com/oembed", params={"url": watch_url, "format": "json"}
        )
    if resp.status_code != 200:
        return None
    data = resp.json()
    return VideoInfo(
        youtube_id=youtube_id,
        title=(data.get("title") or "").strip() or "Untitled video",
        thumbnail_url=thumbnail_for(youtube_id),
    )
