# Friender backend

Django 5.2 + Django REST Framework + GeoDjango + Channels + Redis + Celery.

## Local setup

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
copy .env.example .env        # Windows
# cp .env.example .env        # macOS/Linux
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Django needs PostgreSQL + PostGIS, Redis and the native GDAL/GEOS libraries.
Docker (`docker compose up --build` from the repository root) installs and wires
all of them.

## Useful commands

```bash
python manage.py migrate
python manage.py makemigrations
python manage.py check
python manage.py test
python manage.py shell
celery -A friender worker -l info
celery -A friender beat -l info
```

## Apps

| App | Responsibility |
| --- | --- |
| `apps.catalog` | Activity categories and the seed data migration |
| `apps.accounts` | Custom user, JWT register/login, profile patch |
| `apps.plans` | Plans, nearby feed, join/leave/cancel, Celery completion task |
| `apps.chat` | Plan messages, JWT WebSocket auth, Channels consumer |

## Endpoints

See [../docs/API_CONTRACT.md](../docs/API_CONTRACT.md). Health check:
`GET /api/health/`.

## Notes

- `DJANGO_SECRET_KEY` must be replaced outside local development.
- `backend/.env` is optional and git-ignored; real environment variables win.
- The custom user model is `accounts.User` with `email` as the login field and
  a public `handle`.
- GeoDjango uses the PostGIS backend and `geography(Point, 4326)` columns, so
  distances are metres.
- Channels uses Redis as the channel layer. In tests you can override
  `CHANNEL_LAYERS` with `InMemoryChannelLayer`.
