<div align="center">
  <img src="public/logo.svg" alt="Friender logo" width="88" height="88" />
  <h1>Friender</h1>
  <p><strong>Plans, not matches.</strong> Post an activity, and the people around you can join in one tap.</p>
</div>

---

Friender is a location-aware social app built around real-world plans instead of
swiping. Create a walk, a run, a coffee, a game night, or anything else you feel
like doing. People within your discovery radius see it, join, and meet you there.

The project is a complete full-stack application: a React + TypeScript frontend
and a Django REST + WebSocket backend, backed by PostgreSQL/PostGIS and Redis.

## Features

- **Real accounts** — registration, JWT sign-in, token refresh, and sign-out.
- **Nearby discovery** — plans are filtered by distance from Warsaw or your GPS
  position, with a configurable discovery radius.
- **City browsing** — pick any city with upcoming plans to see what is happening
  there, even when it is far outside your discovery radius (holiday travel).
  Distances stay measured from your own location.
- **Map-picked meeting points** — hosts must drop a pin when creating a plan.
  Reverse geocoding turns GPS coordinates into a short estimated address instead
  of showing raw latitude/longitude; long geocoder text is clipped so it never
  blocks posting.
- **Location privacy** — public viewers only see city and country. Accepted
  members see a neighbourhood name and an approximate pin (140–260 m offset);
  the exact point and address stay host-only.
- **Join controls** — hosts choose *Open to everyone* or *Ask to join*. Pending
  applications appear under the hosted plan as “People asked to join”, with
  accept and decline actions.
- **Plans** — create, browse, join, leave, and cancel plans. Hosts can manage
  their own plans and capacity is enforced transactionally.
- **Group chat** — one real-time room per plan for the host and every joined
  member, over Django Channels and WebSockets. The host has a visible badge.
- **Friends** — open any member's profile and send a friend request. Requests
  can be accepted, declined, retried, or cancelled; accepted friends see each
  other's friend count and can message privately. Sending a request to someone
  who already asked you accepts it automatically.
- **Private messages** — a Discord-style Messages section next to Profile with
  Chats, Friends, and Requests tabs. Threads are real-time over Channels, show
  unread badges in the navigation, and keep their history if you unfriend (new
  messages are blocked until you are friends again).
- **Plan invites in DMs** — hosts and joined members can invite a friend to an
  active plan. The invite arrives as a rich plan card inside the private thread,
  with the time, city, capacity, and host — never the exact meeting point.
- **Profiles** — display name, handle, bio, interests, and a profile photo.
  Members upload their own picture (JPG, PNG, GIF or WebP, up to 5 MB); when no
  picture is set, a plain silhouette is shown. Any member's profile can be
  opened from a plan, liked once, and shows public like and distinct-view
  counts. A left-side nav on your own profile jumps to your details,
  achievements, and the people you have met.
- **CREWDER** — create a 4–12 member crew with a name, optional description,
  open or invite-only joining, and one of 12 badges (or no picture). Each member
  may be in only **one** CREWDER; owners cannot create or join another, and the
  invite or kick members, and only owners can send CREWDER invites in DMs.
  Invitations expire after **one week** and are removed as soon as the recipient
  joins or creates a crew. Deletion requires typing the crew name exactly
  (case sensitive). Creating, joining and leaving are spaced by a 1-hour
  cooldown — leaving itself is immediate, but rejoining right after is blocked.
  CREWDERs have their own real-time chat, excluded from achievements.
- **CREWDER notifications** — the CREWDER nav item shows a badge for pending
  invitations and unread crew messages, delivered live over the inbox socket.
- **Rankings** — a leaderboard of CREWDERs by rank points. Every member of a
  host-confirmed completed event adds +250 points to their crew. Members are
  asked about forming a CREWDER every fifth completed event; “No thanks” pushes
  the next prompt five completed events away.
- **People you've met** — a profile section listing everyone you shared a
  host-confirmed event with, how many events you were both at, and a one-tap
  like for their profile.
- **Achievements** — 30 milestones across six categories (messages sent,
  CREWDERs joined/created, events hosted, events joined, profile likes, profile
  views), each shown
  unlocked or locked with the exact target. Progress is computed from real
  activity — both plan group chat and private messages count towards the
  messages category — so existing accounts start with their history already
  counted. Hosted/joined events count only once the host confirms the event
  happened.
- **Host check-in** — when an event's meeting time passes, the host is asked
  whether it was completed, cancelled, or still ongoing. Confirming completion
  credits every participant; “still on” hides the question for 24 hours.
- **Poland-focused** — Warsaw is the default city and the copy is written around
  real neighbourhoods and activities.
- **Responsive UI** — mobile-first layout with a light palette and accessible
  form validation. Page content is read-only: text selection, copying and
  dragging are disabled (form fields remain editable).
- **Three themes** — switch between the original airy **Light**, a calm **Dark**
  palette, and **Friender** (deep olive, moss green, warm cream and sand) from
  the palette button in the header. The choice is remembered on the device.
  Each theme has its own subtle repeating background motif; Friender uses
  minimalistic tree leaves.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| API | Python 3.12, Django 5.2, Django REST Framework, GeoDjango |
| Auth | JWT access/refresh tokens (`djangorestframework-simplejwt`) |
| Real-time messaging | Django Channels, Daphne, Redis |
| Database | PostgreSQL 16 + PostGIS |
| Background jobs | Celery + Redis (worker kept warm; no scheduled jobs yet) |
| Maps | Leaflet / React-Leaflet + OpenStreetMap tiles |
| Geocoding | Nominatim reverse geocoding (cached, throttled) |

## Project structure

```text
src/                        React app (Vite)
  components/               AppShell, PlanCard, LocationMap, Avatar, Logo, Toast, UI primitives, InviteFriends
  lib/                      types, JWT API client, app store, geo + geocode helpers
  pages/                    Auth, Discover, CreatePlan, MyPlans, Messages, Crewder, Rankings, PlanDetail, Profile
backend/                    Django project
  friender/                 settings, ASGI, Celery, URL root
  apps/accounts/            custom user, registration, JWT login, profile, friendships
  apps/catalog/             activity categories
  apps/plans/               plans, join/leave, nearby feed, host check-in
  apps/chat/                plan group chat + private DMs over Channels + Redis
  apps/crewder/             CREWDER groups, invites, chat, rank points
db/                         reference SQL from the first prototype
docs/API_CONTRACT.md        HTTP + WebSocket API contract
public/logo.svg             replaceable brand mark (also the favicon)
```

## Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) with Docker
  Compose — recommended way to run the backend.
- **Node.js 20.19+** and npm — required by Vite 8.
- Ports `5173`, `8000`, `5432`, and `6379` free.

Running the backend without Docker additionally requires Python 3.12,
PostgreSQL with PostGIS, Redis, and GDAL/GEOS/PROJ.

## Run locally

### 1. Start the backend

From the project root:

```bash
docker compose up -d --build
```

This starts:

- PostgreSQL + PostGIS
- Redis
- the Django/Daphne API (runs migrations automatically on boot)
- a Celery worker
- Celery beat

Check that the API is healthy:

```bash
curl http://localhost:8000/api/health/
```

Expected response:

```json
{"status":"ok","service":"friender-api"}
```

### 2. Start the frontend

In a second terminal:

```bash
npm install
npm run dev
```

Open **http://localhost:5173** and create an account from the sign-in screen.
The backend starts with no users or plans.

> On Windows PowerShell, use `npm.cmd install` / `npm.cmd run dev` if scripts are
> blocked by the execution policy.

The Vite dev server proxies `/api` and `/ws` to `http://localhost:8000`, so the
browser talks to Django on the same origin.

### 3. Optional: Django admin

```bash
docker compose exec api python manage.py createsuperuser
```

Then open **http://localhost:8000/admin/**.

## Useful URLs

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| API | http://localhost:8000/api |
| API health | http://localhost:8000/api/health/ |
| Django admin | http://localhost:8000/admin/ |
| WebSocket example | `ws://localhost:8000/ws/plans/{id}/?token=<access>` |
| Private-message socket | `ws://localhost:8000/ws/dm/{conversationId}/?token=<access>` |
| Inbox socket | `ws://localhost:8000/ws/inbox/?token=<access>` |

## Environment variables

Docker Compose ships with development defaults, so no `.env` file is required
for the normal local setup. To override them, create a root `.env` file or set
environment variables before starting Compose.

For a non-Docker backend, copy the documented template:

```bash
cd backend
cp .env.example .env        # Windows: Copy-Item .env.example .env
```

`backend/.env.example` contains every supported setting. Never commit a real
`.env` file.

## Backend without Docker

Requires local PostgreSQL/PostGIS and Redis, plus GDAL/GEOS for GeoDjango. On
Windows, point `GDAL_LIBRARY_PATH` and `GEOS_LIBRARY_PATH` at the installed
DLLs.

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # adjust database and Redis values
python manage.py migrate
python manage.py runserver    # Daphne serves HTTP + WebSockets
```

## API overview

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register/` | Create an account and return a JWT pair |
| `POST` | `/api/auth/login/` | Sign in with email or handle + password |
| `POST` | `/api/auth/refresh/` | Rotate a refresh token |
| `POST` | `/api/auth/logout/` | Blacklist a refresh token |
| `GET/PATCH` | `/api/me/` | Read or update the current profile |
| `POST/DELETE` | `/api/me/avatar/` | Upload or clear your profile photo (`multipart/form-data`) |
| `GET` | `/api/me/achievements/` | All achievements with live progress |
| `GET` | `/api/users/{id}/` | Public profile (records a distinct view, includes friendship state) |
| `POST` | `/api/users/{id}/like/` | Toggle a like on another profile |
| `POST/DELETE` | `/api/users/{id}/friend-request/` | Send/auto-accept a request, or cancel/remove the relationship |
| `GET` | `/api/me/friend-requests/` | Incoming and outgoing pending requests |
| `POST` | `/api/friend-requests/{id}/` | Accept or decline an incoming request (`action`) |
| `GET` | `/api/me/friends/` | Accepted friends |
| `GET` | `/api/me/people/` | People you shared a confirmed event with |
| `GET` | `/api/categories/` | Activity catalogue |
| `GET` | `/api/plans/nearby/` | Radius feed, or `?city=&country=` for city browsing |
| `GET` | `/api/plans/cities/` | Upcoming plan counts per city |
| `POST` | `/api/plans/` | Create a plan |
| `GET/DELETE` | `/api/plans/{id}/` | Plan detail / host cancels |
| `POST/DELETE` | `/api/plans/{id}/join/` | Join, ask to join, leave or cancel a request |
| `POST` | `/api/plans/{id}/requests/{user_id}/` | Host approves or declines an applicant |
| `POST` | `/api/plans/{id}/outcome/` | Host marks a started event completed/cancelled/ongoing |
| `GET` | `/api/me/plans/prompt/` | Next hosted event that needs a host check-in |
| `GET` | `/api/me/plans/?role=going\|requested\|hosting` | Plans for the current user |
| `GET/POST` | `/api/plans/{id}/messages/` | Chat history / fallback send |
| `WS` | `/ws/plans/{id}/?token=<access>` | Real-time plan chat |
| `GET/POST` | `/api/me/conversations/` | Private threads / start one with a friend |
| `GET/POST` | `/api/conversations/{id}/messages/` | DM history (marks read) / fallback send; accepts `planId` or owner-only `crewderId` |
| `POST` | `/api/conversations/{id}/read/` | Clear a thread's unread badge |
| `WS` | `/ws/dm/{id}/?token=<access>` | Real-time private thread |
| `WS` | `/ws/inbox/?token=<access>` | Live unread badges for all threads |
| `GET/POST` | `/api/crewders/` | Browse/filter CREWDERs / create one |
| `GET/PATCH/DELETE` | `/api/crewders/{id}/` | CREWDER detail / owner-only edits |
| `POST/DELETE` | `/api/crewders/{id}/join/` | Join / leave a CREWDER |
| `POST` | `/api/crewders/{id}/invite/` | Owner invites a friend by user id |
| `POST/DELETE` | `/api/crewders/{id}/invites/{invite_id}/` | Accept/decline / cancel an invite |
| `DELETE` | `/api/crewders/{id}/members/{user_id}/` | Owner removes a member |
| `GET/POST` | `/api/crewders/{id}/messages/` | CREWDER chat history / fallback send |
| `WS` | `/ws/crewder/{id}/?token=<access>` | Real-time CREWDER chat |
| `GET` | `/api/me/crewder-invites/` | Pending invitations |
| `GET` | `/api/me/crewder-notifications/` | Invite + unread crew message counts |
| `GET` | `/api/crewder-suggestions/` | Post-event CREWDER suggestions |
| `POST` | `/api/crewder-suggestions/{plan_id}/dismiss/` | “No thanks”, remembered |
| `GET` | `/api/rankings/crewders/` | CREWDER leaderboard by rank points |

Failed sign-ins return specific, formal messages:

| Code | Meaning |
| --- | --- |
| `invalid_identifier` | The identifier is not a well-formed email address |
| `account_not_found` | No account matches the email address or handle |
| `invalid_password` | The account exists but the password is incorrect |
| `account_disabled` | The account exists but has been disabled |

See [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) for request and response
examples.

## Data model

```text
users (custom account + PostGIS point + discovery radius + uploaded avatar)
  ├─ user_interests
  ├─ friendships (one row per pair: pending / accepted / declined)
  ├─ direct_conversations (one 1:1 thread per pair)
  │    ├─ direct_messages (text or plan-invite embeds)
  │    └─ conversation_reads (per-person last-read timestamp → unread badges)
  ├─ crewders (4–12 members, open/invite-only, one of 12 badges, owner)
  │    ├─ crewder_members (role + rank points, +250 per completed event)
  │    ├─ crewder_invites (owner-issued invitations)
  │    ├─ crewder_messages (chat, excluded from achievements)
  │    ├─ crewder_cooldowns (1-hour gap after create/join/leave)
  │    └─ crewder_prompt_dismissals ("no thanks" + completed-event count)
plans (host, category, exact point, city/country, join policy, time, capacity, status)
  ├─ plan_members (host/member, pending/joined/declined state)
  └─ plan_messages (group chat)
categories (fixed catalogue seeded by a data migration)
```

The Django migrations in `backend/apps/*/migrations/` are the source of truth.
Files in `db/` are kept as reference from the original SQL prototype.

## Auth and sessions

The frontend talks to Django through `src/lib/api.ts`. Access and refresh tokens
are stored in `localStorage`, refreshed automatically, and cleared on sign-out
or when the refresh token becomes invalid. Since `localStorage` is shared by
every tab in the browser, signing in or out in one tab makes the other open tabs
adopt the same account, so the visible name always matches the requests being
sent.

- Access tokens last 60 minutes.
- Refresh tokens last 14 days and rotate on refresh.
- Profile photos are uploaded only by their owner. Accepted image types are
  JPG, PNG, GIF and WebP up to 5 MB; replacing a photo deletes the old file, and
  clearing it restores the plain silhouette in `public/default-avatar.svg`.
- A host counts as a member of their own plan.
- Capacity is checked inside a row-locked transaction, so the last spot cannot be
  oversold.
- The exact meeting point never leaves the server for anyone but the host.
  Accepted members receive a deterministic point 140–260 m away and the
  neighbourhood name; public viewers and pending applicants receive `lat`/`lng`
  as `null` and only `city`/`country`. DM invite cards use the same viewer-safe
  summary — no exact coordinates are ever put into a private message.
- Only accepted friends can open or write to a private conversation. Existing
  threads stay readable after unfriending, but sending is blocked until the
  friendship is restored. Only a plan's host or a joined member may send an
  invite, and only while the plan is open or full.
- CREWDER messages are intentionally excluded from the messages achievement.
  Rank points are only awarded when the host marks a plan as completed.
- Map tiles and reverse geocoding use OpenStreetMap/Nominatim, so those screens
  need an internet connection. Address lookups are cached for about 10 m and
  throttled to roughly one request per second.
- A host may have at most three open plans. Plans whose end time has passed
  stop counting against the limit while they wait for a host check-in.
- Nothing is completed automatically. After the meeting time, the host confirms
  the event as completed, cancelled, or still ongoing; “still on” snoozes the
  question for 24 hours. Only host-confirmed completed events count towards
  achievements and the “People you've met” list.

## Development checks

```bash
npm run build     # TypeScript + production bundle
npm run lint      # oxlint
docker compose exec api python manage.py check
```

## Branding

`public/logo.svg` is the single replaceable logo file. It is used by:

- the header,
- the splash screen,
- the sign-in screen,
- and the browser tab icon.

Replace that file with your own square artwork (for example,
`viewBox="0 0 64 64"`) and it will scale cleanly everywhere. In the app the
file is used as a mask, so it automatically takes the active theme's brand
colour; keep the artwork as a solid silhouette for the best result.

CREWDER badges are the twelve icons in `src/lib/crewder.ts`; when no badge is
chosen, `public/no-crewder-pfp.svg` is shown as the neutral group picture.

## License

This is a private project. All rights reserved.
