# go2case.com

Website for **Case Technologies**, a software and cloud development company serving the public sector.
CAGE 8UCW9 · UEI F4C6EMMGLZG4

| Part | Stack | Folder |
|---|---|---|
| Public site + admin panel | Angular 19 (standalone components, signals) | `frontend/` |
| API | Python 3.12, FastAPI, SQLAlchemy 2 | `backend/` |
| Database | PostgreSQL 16 | Docker volume |

## What's in it

**Public site**
- `/`: home page (black and red design): capabilities, delivery approach, past performance, latest videos, contract vehicles, about, contact
- `/careers`: job board with search and a department filter; `/careers/:id` is the full posting with an apply button
- `/courses`: training catalog with category filter, next date and price; `/courses/:id` lists every upcoming class with its dates, format, price and a Register button
- `/videos`: videos from the company YouTube channel. Each loads YouTube's player only when clicked, via youtube-nocookie.com.

**Admin panel** (`/admin`)
- Sign in with email and password. The session lasts 8 hours and ends when the browser closes.
- **Job board**: create, edit, publish or unpublish, and delete openings. Drafts never appear on the public site.
- **Courses**: create courses with a category, length, description, price (or “Contact us”) and a registration link or email. Add as many dates as you like, each with its own time, format (virtual, in person or hybrid), location, optional price override, seats left and a “full” switch. Past dates disappear from the public site automatically.
- **Videos**: paste any YouTube link (watch, youtu.be, shorts, embed or live). The title and thumbnail are filled in automatically from YouTube; no API key is needed. You can rename, hide or show, reorder and remove videos.

## Quick start on Windows

With Docker Desktop running, double-click **`start-local.cmd`**. The first time, it creates `.env` with random passwords, builds and starts everything, and asks you to create an admin login. Then it opens http://localhost:8080. Double-click **`stop-local.cmd`** to stop; your data is kept.

## Run everything with Docker

```sh
cp .env.example .env          # then set POSTGRES_PASSWORD and JWT_SECRET
docker compose up --build -d
docker compose exec backend python -m app.create_admin you@go2case.com
```

Open http://localhost:8080 for the site and http://localhost:8080/admin for the admin panel.
Run `create_admin` again with the same email to reset that admin's password.

## Local development

**Backend** (needs a running Postgres, e.g. `docker compose up -d db`, then set the same password in `backend/.env`):

```sh
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
python -m app.create_admin you@go2case.com
uvicorn app.main:app --reload          # API docs: http://localhost:8000/docs
pytest                                 # tests run on SQLite and need no database
```

**Frontend:**

```sh
cd frontend
npm install
npm start                              # http://localhost:4200, proxies /api to :8000
```

## API

| Method | Path | Auth |
|---|---|---|
| GET | `/api/jobs`, `/api/jobs/{id}` | public (published only) |
| GET | `/api/videos` | public (published only) |
| GET | `/api/courses`, `/api/courses/{id}` | public (published, upcoming dates only) |
| POST | `/api/auth/login` | — |
| GET | `/api/auth/me` | admin |
| GET, POST | `/api/admin/jobs` | admin |
| GET, PATCH, DELETE | `/api/admin/jobs/{id}` | admin |
| GET, POST | `/api/admin/videos` | admin (POST takes `{ "url": "<YouTube link>" }`) |
| PATCH, DELETE | `/api/admin/videos/{id}` | admin |
| GET, POST | `/api/admin/courses` | admin |
| GET, PATCH, DELETE | `/api/admin/courses/{id}` | admin (sending `sessions` replaces the schedule) |

Interactive docs are at `/docs` when the backend is running.

## Before going live

- Set a long random `JWT_SECRET` and a strong `POSTGRES_PASSWORD`.
- Put the site behind HTTPS (a load balancer, Caddy, or Cloudflare in front of the `frontend` container).
- Set `CORS_ORIGINS` to `https://go2case.com`.
- Tables are created automatically on first start. Add Alembic migrations before you change the models.
- Consider rate-limiting `/api/auth/login` at the proxy.
- Fill in the yellow `[PLACEHOLDERS]` on the home page (`frontend/src/app/pages/home/home.component.html`): NAICS codes, socioeconomic status, clearance, contract vehicles, certifications, past performance, phone and contact email.
