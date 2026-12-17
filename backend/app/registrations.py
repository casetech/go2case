"""Helpers for course registrations: labels, pricing and a small in-memory rate limit."""

import time
from collections import defaultdict, deque
from datetime import date

from .models import Course, CourseSession


def format_date_range(start: date, end: date | None) -> str:
    """Jan 12, 2027 / Jan 12-14, 2027 / Jan 30 - Feb 2, 2027 / Dec 30, 2026 - Jan 2, 2027"""
    def md(d: date) -> str:
        return f"{d.strftime('%b')} {d.day}"

    if end is None or end == start:
        return f"{md(start)}, {start.year}"
    if start.year != end.year:
        return f"{md(start)}, {start.year} – {md(end)}, {end.year}"
    if start.month != end.month:
        return f"{md(start)} – {md(end)}, {end.year}"
    return f"{md(start)}–{end.day}, {end.year}"


def session_label(session: CourseSession) -> str:
    parts = [format_date_range(session.start_date, session.end_date)]
    if session.schedule:
        parts.append(session.schedule)
    parts.append(" · ".join(p for p in [session.delivery, session.location] if p))
    return " · ".join(p for p in parts if p)


def unit_price(course: Course, session: CourseSession | None) -> int | None:
    if session is not None and session.price_cents is not None:
        return session.price_cents
    return course.price_cents


class RateLimiter:
    """Allows `limit` events per `window` seconds per key. In memory, per process: enough to
    stop a script hammering the form; use a proxy-level limit for anything stronger."""

    def __init__(self, limit: int, window: float):
        self.limit = limit
        self.window = window
        self._events: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        q = self._events[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True

    def reset(self) -> None:
        self._events.clear()


# 5 registrations per 10 minutes from one address, 200 per 10 minutes overall.
per_client = RateLimiter(limit=5, window=600)
overall = RateLimiter(limit=200, window=600)
