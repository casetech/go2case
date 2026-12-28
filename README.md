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
- `/courses/register`: registration form where visitors choose a course (and class date, if any), seats, contact details and a note. No payment yet (see below).
- `/videos`: videos from the company YouTube channel. Each loads YouTube's player only when clicked, via youtube-nocookie.com.

**Admin panel** (`/admin`)
- Sign in with email and password. The session lasts 8 hours and ends when the browser closes.
- **Job board**: create, edit, publish or unpublish, and delete openings. Drafts never appear on the public site.
- **Courses**: create courses with a category, length, description, price (or “Contact us”) and a registration link or email. Add as many dates as you like, each with its own time, format (virtual, in person or hybrid), location, optional price override, seats left and a “full” switch. Past dates disappear from the public site automatically.
- **Registrations**: an inbox of course sign-ups, with a red count of new ones in the menu. Reply by email (which marks it *Contacted*), set a status (new, contacted, confirmed, waitlisted or cancelled), keep internal notes, or delete.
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


## CI/CD with Jenkins (local)

A local Jenkins in Docker builds the site once and promotes the same images through three environments:

| Pipeline | What it does | Environment |
|---|---|---|
| `go2case-dev` | Runs automatically when `main` changes (checked every 5 min), or on demand. Runs the backend tests, compiles the Angular app, builds both images, deploys them and runs smoke checks. If that all passes, it starts `go2case-test`. | DEV, http://localhost:8081 |
| `go2case-test` | Deploys the images that passed DEV (nothing is rebuilt) and runs end-to-end checks on every page and API. If they pass, the images are marked `tested`. | TEST, http://localhost:8082 |
| `go2case-prod` | Releases the `tested` images after you click **Release to PROD**. Tick **ROLLBACK** to restore the previous release. | PROD, http://localhost:8083 |

Each environment has its own database and its own secrets.

**Start Jenkins (Windows):** with Docker Desktop running, double-click **`start-jenkins.cmd`**. On first run it:
- creates `jenkins/.env` with an admin password and per-environment secrets (this file is never committed);
- builds the Jenkins image, which downloads plugins and takes a few minutes;
- opens http://localhost:8090 and prints your login.

Then open `go2case-dev` and click **Build Now**. Stop Jenkins with `stop-jenkins.cmd`; your jobs and build history are kept.

**Other systems:**

```sh
cp jenkins/.env.example jenkins/.env   # fill in the values
docker compose -f jenkins/docker-compose.yml --env-file jenkins/.env up -d --build
```

**Admin login for an environment:** each environment has its own database, so create an admin in each one you use:

```sh
docker exec -it go2case-dev-backend-1 python -m app.create_admin you@go2case.com
```

For TEST and PROD, use `go2case-test-backend-1` or `go2case-prod-backend-1` instead.

**How it's built:**
- Jenkins is configured entirely as code (`jenkins/casc.yaml`): the admin user, the credentials and the three jobs.
- The pipeline definitions are in `jenkins/pipelines/`.
- Deploys use `deploy/docker-compose.yml`, through `jenkins/scripts/deploy.sh`.
- The checks are in `jenkins/scripts/smoke.sh`.
- Jenkins talks to Docker Desktop through the Docker socket, so the images and environments live alongside your other containers.

## Server (go2case.com)

go2case.com runs on its own server (Ubuntu 26.04), with nothing else on it:
- Docker runs the database, backend and frontend.
- **Caddy** (also in Docker) is the only public service. It serves https://go2case.com, redirects www.go2case.com there, and gets and renews the Let's Encrypt certificates by itself.
- The firewall (ufw) allows only SSH, HTTP and HTTPS.

From Windows, with Docker Desktop running and `CASETECH_HOST` (the server's IP), `CASETECH_USER` and `CASETECH_PASSWORD` set in `.env`:

1. **`server-check.cmd`** (one time): creates the deploy key `%USERPROFILE%\.ssh\go2case_deploy` and adds it to the server, logging in once with the password. It then writes a read-only report to `deploy/server/server-report.txt`.
2. **`deploy-server.cmd`**: deploys `main`. Run it again whenever you want to update the site.
   - **First run:** installs Docker, adds a swap file on small servers, turns on the firewall, clones the repo to `~/go2case`, and creates `~/go2case/deploy/server/.env` with new secrets.
   - **Every run:** builds and starts the site and checks DNS and HTTPS.
3. **Switch DNS:** at your DNS provider, point the `A` (and `AAAA`) records for `go2case.com` and `www` at the new server. The deploy prints the exact values. Leave the mail (MX/TXT) records alone. Then run `deploy-server.cmd` once more, and the certificate arrives within a minute.

**Create an admin on the server:**

```sh
ssh -i ~/.ssh/go2case_deploy <user>@<server IP>
sudo docker compose -p go2case -f ~/go2case/deploy/server/docker-compose.yml exec backend python -m app.create_admin you@go2case.com
```

The old Linode (WordPress, fairweatherrentals.com, djlevels) is left unchanged. `upgrade-ubuntu.cmd` and `deploy/server/upgrade/` were for that old server.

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
| POST | `/api/courses/{id}/registrations` | public (honeypot + rate limit) |
| GET | `/api/admin/registrations`, `/api/admin/registrations/counts` | admin |
| GET, PATCH, DELETE | `/api/admin/registrations/{id}` | admin |
| GET, POST | `/api/admin/courses` | admin |
| GET, PATCH, DELETE | `/api/admin/courses/{id}` | admin (sending `sessions` replaces the schedule) |

Interactive docs are at `/docs` when the backend is running.

## Default courses

A site with no courses starts with five published courses: CompTIA Security+, AWS Cloud, Building Projects with Claude, Terraform and Linux. They have no price or dates, so they show "Contact us" and "Date to be arranged". Set those in Admin → Courses.

To add any of the five that are missing on a site that already has courses:

```sh
docker compose exec backend python -m app.seed_courses
```

Set `SEED_DEFAULT_COURSES=false` to turn the automatic seeding off.

## Adding Stripe later

Each registration already stores `amount_cents` (the price at sign-up × seats), `currency`, `payment_status` (`not_started`, `pending`, `paid`, `refunded`, `failed`, `not_required`) and empty `stripe_checkout_session_id`, `stripe_payment_intent_id` and `paid_at` fields. Connecting Stripe means:
1. After `POST /api/courses/{id}/registrations`, create a Stripe Checkout Session for `amount_cents` and store its id.
2. Return its URL with `payment_required: true`. The registration page then redirects to it.
3. Add a `/api/stripe/webhook` endpoint that sets `payment_status` and `paid_at` from `checkout.session.completed`.

## Before going live

- Set a long random `JWT_SECRET` and a strong `POSTGRES_PASSWORD`.
- Put the site behind HTTPS (a load balancer, Caddy, or Cloudflare in front of the `frontend` container).
- Set `CORS_ORIGINS` to `https://go2case.com`.
- Tables are created automatically on first start. Add Alembic migrations before you change the models.
- Consider rate-limiting `/api/auth/login` at the proxy.
- Home page content comes from the capability statement (`frontend/public/case-technologies-capability-statement.pdf`). Edit `frontend/src/app/pages/home/home.component.ts` when it changes.
