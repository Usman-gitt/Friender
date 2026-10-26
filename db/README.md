# Friender database reference

PostgreSQL 16 + PostGIS. The Django migrations in
`backend/apps/*/migrations/` are now the source of truth for the database; the
SQL files in this folder are the original schema, seed and query reference from
the frontend-first prototype.

```
backend/apps/accounts/models.py   <->  users, user_interests
backend/apps/plans/models.py      <->  plans, plan_members
backend/apps/chat/models.py       <->  plan_messages
backend/apps/catalog/models.py    <->  categories (+ data migration)
```

## Run it

Docker Compose starts a PostGIS database and runs `python manage.py migrate` in
the API container:

```bash
docker compose up -d db
docker compose exec api python manage.py migrate
psql postgresql://friender:friender@localhost:5432/friender
```

The old standalone SQL path is still here for reference:

```bash
createdb friender
psql postgresql://localhost/friender -f db/schema.sql
psql postgresql://localhost/friender -f db/seed.sql
```

If your PostGIS extension lives in a custom schema, keep that schema on the
search path: `ALTER DATABASE friender SET search_path = public, postgis;`.

## Model

```
users ──────< user_interests >────── categories
  │                                    │
  │ 1                                  │ 1
  │                                    │
  └────< plans >───────────────────────┘
           │ 1
           │
           └────< plan_members >──── users
           │
           └────< plan_messages
```

| Table            | Purpose                                                              |
| ---------------- | -------------------------------------------------------------------- |
| `users`          | One row per person, with a PostGIS point + discovery radius          |
| `categories`     | Fixed activity list (`hiking`, `run`, `coffee`, …) used by both UIs  |
| `user_interests` | Onboarding chips, many-to-many                                       |
| `plans`          | The activity itself: title, time, place, capacity, host              |
| `plan_members`   | Join table + `role` (host/member) and `status` (joined/left)          |
| `plan_messages`  | Group chat delivered over Django Channels                            |

### Design decisions worth knowing

- **Geography, not geometry.** `geography(Point, 4326)` gives distances in
  metres with no projection maths. Indexed with GiST, so `ST_DWithin` stays fast.
- **The host is a member row.** The Django `post_save` signal adds it, so
  "who's going" is one query instead of a union.
- **Capacity is enforced in a transaction.** The API locks the plan row
  (`SELECT ... FOR UPDATE`) before counting, so two simultaneous taps cannot
  oversell the last spot. Plan status is flipped between open/full explicitly.
- **Leaving keeps history.** Members are marked `left` instead of deleted, and
  rejoining flips the same row back to `joined`.
- **Cancelling keeps the row.** `status = 'cancelled'` removes it from feeds but
  preserves the audit trail.
- **Finished plans** are moved to `completed` by a Celery beat task.

### Feed query

The live API uses Django's GeoDjango `Distance` and `dwithin` lookups in
`backend/apps/plans/services.py`. The SQL function `nearby_plans()` is retained
here as a reference for the same logic:

```sql
SELECT * FROM nearby_plans(52.2297, 21.0122, 5000, NULL, NULL, 50);
```

## Seed data

`db/seed.sql` inserts the category catalogue for the standalone SQL setup. In
Django, `backend/apps/catalog/migrations/0002_seed_categories.py` does the same.
There are no demo users or plans — a fresh install is intentionally empty.

## Production checklist

- Add `user_blocks` and `plan_reports` before any public launch.
- Enable and review PostgreSQL RLS policies if you connect with per-user roles.
- Keep plan creation capped (the DRF view allows 3 open plans per host).
- Run Celery beat/worker for the completed-plan sweep.
- Back up `friender_pgdata`; the whole product is in this one database.
