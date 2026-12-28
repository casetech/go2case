# --- base: runtime dependencies -------------------------------------------
FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
# Readable by the non-root runtime user whatever the host's file modes were.
RUN chmod -R a+rX /app

# --- test: runs the test suite; the build fails if any test fails ----------
# Used by CI:  docker build --target test backend
FROM base AS test
COPY requirements-dev.txt pytest.ini ./
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY tests ./tests
RUN pytest -q

# --- runtime: the image that gets deployed (default target) ----------------
FROM base AS runtime

RUN useradd --create-home appuser
USER appuser

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
