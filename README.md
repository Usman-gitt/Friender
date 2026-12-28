<div align="center">
  <img src="public/logo.svg" alt="Friender logo" width="88" height="88" />
  <h1>Friender</h1>
  <p><strong>Plans, not matches.</strong> A location-aware social app where people post real-world plans — a hike, a coffee, a game night — and nearby people join in one tap.</p>

  ![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
  ![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
  ![Django](https://img.shields.io/badge/Django-5.2-092e20?logo=django&logoColor=white)
  ![PostGIS](https://img.shields.io/badge/PostgreSQL-PostGIS-4169e1?logo=postgresql&logoColor=white)
  ![Channels](https://img.shields.io/badge/Channels-WebSockets-ff6f61)
  ![Docker](https://img.shields.io/badge/Docker-Compose-2496ed?logo=docker&logoColor=white)
  ![License](https://img.shields.io/badge/License-All_rights_reserved-1f6b45)
</div>

---

## What is Friender?

Friender is a full-stack social app built around **doing things together** instead of
swiping on profiles. You post a plan (when, where, how many people), people
near you discover it, join, chat, and meet up.

It is a working product, not a prototype: real JWT accounts, PostGIS distance
queries, privacy-aware meeting points, real-time chat over WebSockets, and a
complete Docker setup.

> **Team project.** The base application (accounts, plans, chat, friends,
> initial CREWDER, achievements, themes) was built by my teammate
> ([T4XE](https://github.com/t4xe), 21 commits). I designed and shipped the
> features in the next section on top of that base (2 commits, ~1,800 lines
> added). Both parts are in the git history.

## Screenshots

<p align="center">
  <img src="docs/screenshots/discover-friender.png" alt="Friender Discover — photo-first swipe deck in the Friender theme" width="900" />
</p>
<p align="center"><em>Discover — photo-first swipe deck. Drag or use the buttons: right saves to favourites, left passes, tap opens the plan.</em></p>

| | |
|:---:|:---:|
| <img src="docs/screenshots/plan-detail.png" alt="Plan detail with the host photo gallery" /> | <img src="docs/screenshots/crewder.png" alt="CREWDER — My crews tab" /> |
| **Plan detail** — host-uploaded photos, details, members and chat | **CREWDER** — Discover / My crews / Invitations tabs, several crews per member |
| <img src="docs/screenshots/discover-dark.png" alt="Discover in dark theme" /> | <img src="docs/screenshots/discover-light.png" alt="Discover in light theme" /> |
| **Dark theme** | **Light theme** |
| <img src="docs/screenshots/profile.png" alt="Profile page with achievements and people met" /> | <img src="docs/screenshots/my-plans.png" alt="My plans page" /> |
| **Profile** — details, achievements, people met | **My plans** — hosted, going and requested plans |

<p align="center">
  <img src="docs/screenshots/discover-mobile.png" alt="Discover on mobile" width="300" />
</p>
<p align="center"><em>Mobile layout (390 × 844)</em></p>

> Screenshots were captured from the running app with locally seeded demo data
> and Unsplash stock photos. Demo data is not part of the repository.

## Highlights

- **Photo-first swipe deck** — Discover shows plans as a swipeable card stack
  with the host's photos, capacity bar, distance and category. Right swipe (or
  →) saves a plan to your favourites, left (or ←) passes, tap opens the plan.
  Undo, keyboard shortcuts, a saved list, and a "show them again" reset.
- **Host photo galleries** — hosts upload up to 5 photos (JPG/PNG/WebP, 8 MB
  each) per plan; everyone sees them on the swipe cards and on the plan page.
  Photos are public and separate from the private meeting point.
- **Nearby & city discovery** — PostGIS distance search from your location and
  radius, plus city browsing with live plan counts for upcoming travel.
- **Privacy-first meeting points** — hosts pick the exact point on a map.
  Non-members only see city/country; accepted members see a neighbourhood and
  an approximate pin (140–260 m offset); the exact pin stays host-only.
- **Join controls & capacity** — open or approval-based plans with row-locked
  capacity checks, host accept/decline, and a limit of 3 open plans per host.
- **Real-time chat** — a WebSocket room per plan, private DMs between friends
  (with rich plan-invite cards), and live unread badges over a shared inbox
  socket.
- **CREWDER crews** — small groups (4–12 members) with badges, open or
  invite-only joining, owner controls, real-time crew chat, one-week invites,
  and membership in multiple crews at once.
- **Achievements & host check-in** — 30 milestones computed from real activity;
  hosts confirm after the event whether it happened, was cancelled, or is still
  on, and only confirmed events count.
- **Three themes, responsive UI** — Light, Dark, and Friender (olive & cream)
  palettes that are remembered per device.

## What I built (my contributions)

My feature work is in two commits on top of the team base (`9f9fd24`):

| Commit | Scope | What changed |
| --- | --- | --- |
| `a110b74` | Full-stack | Swipe deck for Discover, rankings removed end-to-end, multi-crew CREWDER (backend rules, tabs, full-page crew view, members dialog) |
| `a361700` | Full-stack | Plan photos (model, migration, API, gallery) and photo-first swipe cards |

### 1. Discover swipe deck (`PlanSwipeDeck.tsx`)

- Built a reusable pointer-driven card stack: drag with mouse or touch, fly-out
  animation, rotation and Save/Pass stamps that respond to drag distance.
- **Right = save to favourites**, **left = pass**, **tap = open plan**, with
  Undo, arrow keys (←/→) and Backspace, plus explicit Pass / Undo / Save buttons
  for keyboard and accessibility users.
- Favourites and skipped plans persist in `localStorage` per signed-in user
  (`friender.swipe.v1.<userId>.saved` / `.skipped`); nothing is sent to the
  server. A "Saved" panel lists favourites with Open/Remove actions, and the
  deck can be reset when you run out of plans.
- Integrated it with the existing nearby/city Discover feed.

### 2. Plan photos — backend to UI

- **Model:** new `PlanPhoto` model (UUID pk, plan FK, image, position,
  created_at, index on `(plan, position)`) with migration
  `plans/0004_planphoto.py`; files are stored per plan under
  `media/plans/<plan_id>/`.
- **API:** `POST /api/plans/{id}/photos/` (host-only, multipart, max 5 photos,
  8 MB, JPG/PNG/WebP with extension + MIME checks, `409 plan_photo_limit` on
  the sixth) and `DELETE /api/plans/{id}/photos/{photo_id}/` (host-only, deletes
  the file). Plan cards and plan detail now include a `photos` array, with the
  files prefetched to avoid N+1 queries.
- **UI:** `PlanPhotoGallery` on the plan page — host can upload and remove
  photos, everyone gets a main image with thumbnails/dots; the swipe card shows
  the first photo as a full-bleed image with photo dots, prev/next arrows and a
  `1/3` counter, falling back to the category gradient when a plan has no
  photos.
- Updated TypeScript types, the API client and `docs/API_CONTRACT.md`.

### 3. CREWDER restructure & multi-crew backend

- Removed the "one crew per member" rule: members can join and own several
  crews; only **creating** a crew keeps the 1-hour cooldown. DM invites are
  checked against the specific crew instead of "any crew".
- Rebuilt the CREWDER page into **Discover / My crews / Invitations** tabs with
  search, a full-page crew view, a single **Members** dialog for invites and
  removals, and an owner-only badge picker.
- Deleted the rankings feature completely — API fields, `rank_points` column
  (migration `crewder/0004`), `ranks.py`, the Rankings page, and docs — so the
  data model and UI stay consistent.

### 4. Documentation

- Rewrote this README for reviewers, added app screenshots, added a GitHub
  Actions CI workflow (frontend build + lint, Django system checks), and
  documented the plan-photo endpoints in the API contract (in a separate
  presentation commit on top of the two feature commits).

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, React Router 7, Lucide icons |
| Maps | Leaflet + React-Leaflet, OpenStreetMap tiles, Nominatim reverse geocoding |
| API | Python 3.12, Django 5.2, Django REST Framework, GeoDjango |
| Auth | JWT access/refresh tokens (`djangorestframework-simplejwt`) |
| Real-time | Django Channels 4, Daphne, Redis channel layer, WebSockets |
| Database | PostgreSQL 16 + PostGIS |
| Background jobs | Celery + Redis (worker and beat running; no scheduled jobs yet) |
| Infrastructure | Docker Compose (db, redis, api, worker, beat), GitHub Actions CI |

## Architecture

```text
Browser (React 19 SPA, HashRouter)
  ├── REST  /api/*  ──► Vite dev proxy ──► Django REST Framework (Daphne, :8000)
  │                                          ├── accounts  (JWT, profiles, friends, achievements)
  │                                          ├── catalog   (activity categories)
  │                                          ├── plans     (PostGIS feed, joins, photos)
  │                                          ├── chat      (plan rooms, DMs, invites)
  │                                          └── crewder   (crews, members, invites)
  ├── WS    /ws/*   ──► Django Channels ──► Redis channel layer
  └── media /media/* ──► uploaded avatars and plan photos

PostgreSQL 16 + PostGIS   ·   Redis   ·   Celery worker + beat
```

- The frontend lives in `src/` and talks to Django through `src/lib/api.ts`,
  which stores the JWT pair in `localStorage`, refreshes expired access tokens
  once automatically, and clears the session when the refresh token is rejected.
- Real-time messages go through Channels consumers (`apps/chat/consumers.py`);
  REST endpoints remain the fallback send path.
- Uploaded files (avatars, plan photos) are written to the git-ignored
  `backend/media/` directory and served from `/media/` by Django.

## Project structure

```text
src/                              React app (Vite)
  components/                     AppShell, PlanSwipeDeck, PlanPhotoGallery, PlanCard,
                                  LocationMap, Avatar, CrewderPrompt, UI primitives, …
  lib/                            types, JWT API client, app store, categories, geo/geocode helpers
  pages/                          Auth, Discover, CreatePlan, MyPlans, Messages, Crewder,
                                  PlanDetail, Profile, UserProfile
docs/
  API_CONTRACT.md                 HTTP + WebSocket API contract
  screenshots/                    app screenshots used in this README
backend/                          Django project
  friender/                       settings, ASGI, Celery, URL root
  apps/accounts/                  custom user, registration, JWT, profile, friendships, achievements
  apps/catalog/                   activity categories
  apps/plans/                     plans, join/leave, nearby feed, plan photos, host check-in
  apps/chat/                      plan group chat, private DMs, plan invites over Channels
  apps/crewder/                   CREWDER groups, invites, crew chat, suggestions
db/                               reference SQL from the first prototype
.github/workflows/ci.yml          CI: frontend build + lint, Django check
docker-compose.yml                db + redis + api + celery worker + celery beat
```

## Run locally

### Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Docker Compose
- **Node.js 20.19+** and npm (Vite 8)
- Free ports: `5173`, `8000`, `5432`, `6379`

### 1. Start the backend

```bash
docker compose up -d --build
```

This starts PostgreSQL + PostGIS, Redis, the Django/Daphne API (migrations run
automatically), a Celery worker and Celery beat. Check it is healthy:

```bash
curl http://localhost:8000/api/health/
# {"status":"ok","service":"friender-api"}
```

### 2. Start the frontend

In a second terminal:

```bash
npm install
npm run dev
```

Open **http://localhost:5173** and create an account. The database starts empty.

> On Windows PowerShell, use `npm.cmd install` / `npm.cmd run dev` if scripts are
> blocked by the execution policy.

### Useful URLs

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:8000/api |
| API health | http://localhost:8000/api/health/ |
| Django admin | http://localhost:8000/admin/ (create a login with `docker compose exec api python manage.py createsuperuser`) |

### Backend without Docker

Requires Python 3.12, PostgreSQL/PostGIS, Redis and GDAL/GEOS. Copy
`backend/.env.example` to `backend/.env`, install `backend/requirements.txt`,
then run `python manage.py migrate` and `python manage.py runserver` (Daphne).

## API overview

All REST endpoints are under `/api/`; WebSocket endpoints are under `/ws/` and
take `?token=<access>`.

| Area | Endpoints |
| --- | --- |
| Auth & profile | `POST /api/auth/register/`, `/auth/login/`, `/auth/refresh/`, `/auth/logout/` · `GET/PATCH /api/me/` · `POST/DELETE /api/me/avatar/` · `GET /api/me/achievements/` |
| People & friends | `GET /api/users/{id}/` · `POST /api/users/{id}/like/` · `POST/DELETE /api/users/{id}/friend-request/` · `GET /api/me/friend-requests/` · `POST /api/friend-requests/{id}/` · `GET /api/me/friends/` · `GET /api/me/people/` |
| Catalog | `GET /api/categories/` |
| Plans | `GET /api/plans/nearby/` · `GET /api/plans/cities/` · `POST /api/plans/` · `GET/DELETE /api/plans/{id}/` · `POST/DELETE /api/plans/{id}/join/` · `POST /api/plans/{id}/requests/{user_id}/` · `POST /api/plans/{id}/outcome/` · `GET /api/me/plans/` · `GET /api/me/plans/prompt/` |
| **Plan photos** | `POST /api/plans/{id}/photos/` *(host, multipart field `photo`)* · `DELETE /api/plans/{id}/photos/{photo_id}/` *(host)* |
| Plan chat | `GET/POST /api/plans/{id}/messages/` · `WS /ws/plans/{id}/` |
| Private messages | `GET/POST /api/me/conversations/` · `GET/POST /api/conversations/{id}/messages/` · `POST /api/conversations/{id}/read/` · `WS /ws/dm/{id}/` · `WS /ws/inbox/` |
| CREWDER | `GET/POST /api/crewders/` · `GET/PATCH/DELETE /api/crewders/{id}/` · `POST/DELETE /api/crewders/{id}/join/` · `POST /api/crewders/{id}/invite/` · `POST/DELETE /api/crewders/{id}/invites/{invite_id}/` · `DELETE /api/crewders/{id}/members/{user_id}/` · `GET/POST /api/crewders/{id}/messages/` · `WS /ws/crewder/{id}/` · `GET /api/me/crewder-invites/` · `GET /api/me/crewder-notifications/` · `GET /api/crewder-suggestions/` · `POST /api/crewder-suggestions/{plan_id}/dismiss/` |

Request/response examples and error codes are in
[`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

## How it works (selected rules)

- **Location privacy** — the exact meeting point never leaves the server for
  anyone but the host. Accepted members get a deterministic point 140–260 m
  away and the neighbourhood name; public viewers and pending applicants get
  `lat`/`lng` as `null` and only city/country. DM invite cards use the same
  viewer-safe summary.
- **Capacity** — checked inside a row-locked transaction, so the last spot
  cannot be oversold. A host counts as a member of their own plan.
- **Plan photos** — public, host-managed, max 5 per plan, JPG/PNG/WebP up to
  8 MB. Upload/remove is rejected for anyone but the host.
- **Swipe favourites** — stored only in the browser's `localStorage`, scoped to
  the signed-in user; clearing site data resets them.
- **Friends & DMs** — only accepted friends can open or write to a private
  thread; history stays readable after unfriending, sending is blocked until
  you are friends again. Only a plan's host or a joined member can send a plan
  invite, and only while the plan is open or full.
- **CREWDER** — 4–12 members, open or invite-only; owners manage members,
  invites (expire after 7 days) and deletion (requires typing the crew name).
  Creating is spaced by a 1-hour cooldown; joining and leaving are instant.
  Crew chat is excluded from the messages achievement.
- **Events & achievements** — nothing completes automatically. After the
  meeting time the host confirms completed / cancelled / still ongoing ("still
  on" snoozes for 24 hours). Only confirmed completed events count towards
  achievements and "People you've met".
- **Auth** — access tokens last 60 minutes; refresh tokens last 14 days and
  rotate on refresh. Signing in or out in one tab updates other tabs.
- **Uploads** — avatars accept JPG/PNG/GIF/WebP up to 5 MB and are owner-only.
  Map tiles and geocoding use OpenStreetMap/Nominatim, so those screens need an
  internet connection.

## Development checks & CI

```bash
npm run build     # TypeScript + production bundle
npm run lint      # oxlint
docker compose exec api python manage.py check
```

GitHub Actions runs the same frontend checks plus Django system checks on every
push and pull request (`.github/workflows/ci.yml`).

## Branding

`public/logo.svg` is the single replaceable logo (header, splash, sign-in and
favicon). CREWDER badges are the twelve icons in `src/lib/crewder.ts`; without
a badge, `public/no-crewder-pfp.svg` is shown.

## License

Copyright (c) 2026 Usman Ali Aslam and contributors. **All rights reserved.**

Friender is proprietary software. It is public for viewing only. No one may use, copy, modify, distribute, host, or sell any part of it without written permission from the copyright holders. See [`LICENSE`](LICENSE).
