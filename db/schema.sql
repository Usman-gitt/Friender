-- ============================================================================
--  Friender — PostgreSQL schema
--  Requires PostgreSQL 15+ with PostGIS 3.3+
--
--  psql "$DATABASE_URL" -f db/schema.sql
--
--  Notes
--   * Geography (not geometry) is used for user/plan locations, so all
--     distances are metres on the WGS84 spheroid.
--   * The frontend prototype mirrors these tables 1:1 in src/lib/types.ts.
--   * Django migrations are the source of truth now; this file is the original
--     reference schema. Auth is implemented in Django/DRF, not RLS roles.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ------------------------------------------------------------------ enums ---

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'plan_status') THEN
    CREATE TYPE plan_status AS ENUM ('open', 'full', 'cancelled', 'completed');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'member_role') THEN
    CREATE TYPE member_role AS ENUM ('host', 'member');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'member_status') THEN
    CREATE TYPE member_status AS ENUM ('joined', 'waitlisted', 'left');
  END IF;
END $$;

-- --------------------------------------------------------------- categories ---
-- Small lookup table. Ids match CategoryId in src/lib/types.ts.

CREATE TABLE IF NOT EXISTS categories (
  id          text PRIMARY KEY,
  label       text        NOT NULL,
  emoji       text        NOT NULL,
  accent      text        NOT NULL,           -- hex colour used by the map pins
  sort_order  integer     NOT NULL DEFAULT 0
);

-- -------------------------------------------------------------------- users ---

CREATE TABLE IF NOT EXISTS users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handle          citext      NOT NULL UNIQUE
                  CHECK (handle ~ '^[a-z0-9._]{3,24}$'),
  display_name    text        NOT NULL
                  CHECK (char_length(display_name) BETWEEN 1 AND 28),
  avatar_emoji    text        NOT NULL DEFAULT 'ðŸ™‚',
  avatar_color    text        NOT NULL DEFAULT 'from-violet-500 to-fuchsia-500',
  bio             text        NOT NULL DEFAULT ''
                  CHECK (char_length(bio) <= 120),
  birth_date      date,
  location        geography(Point, 4326) NOT NULL,
  location_label  text        NOT NULL DEFAULT 'Your area',
  radius_m        integer     NOT NULL DEFAULT 5000
                  CHECK (radius_m BETWEEN 500 AND 20000),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_location_gix
  ON users USING gist (location);

CREATE TABLE IF NOT EXISTS user_interests (
  user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  category_id  text NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, category_id)
);

-- -------------------------------------------------------------------- plans ---

CREATE TABLE IF NOT EXISTS plans (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id       uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  category_id   text        NOT NULL REFERENCES categories (id),
  title         text        NOT NULL
                CHECK (char_length(title) BETWEEN 3 AND 70),
  description   text        NOT NULL DEFAULT ''
                CHECK (char_length(description) <= 240),
  location      geography(Point, 4326) NOT NULL,
  place_label   text        NOT NULL DEFAULT 'Near you'
                CHECK (char_length(place_label) <= 60),
  starts_at     timestamptz NOT NULL,
  duration_min  integer     NOT NULL DEFAULT 120
                CHECK (duration_min BETWEEN 15 AND 720),
  max_people    integer     NOT NULL DEFAULT 6
                CHECK (max_people BETWEEN 2 AND 50),
  status        plan_status NOT NULL DEFAULT 'open',
  is_demo       boolean     NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS plans_location_gix
  ON plans USING gist (location);

CREATE INDEX IF NOT EXISTS plans_upcoming_idx
  ON plans (starts_at)
  WHERE status IN ('open', 'full');

CREATE INDEX IF NOT EXISTS plans_host_idx
  ON plans (host_id, starts_at DESC);

CREATE INDEX IF NOT EXISTS plans_category_idx
  ON plans (category_id, starts_at)
  WHERE status IN ('open', 'full');

-- ------------------------------------------------------------- plan members ---

CREATE TABLE IF NOT EXISTS plan_members (
  plan_id    uuid          NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  user_id    uuid          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role       member_role   NOT NULL DEFAULT 'member',
  status     member_status NOT NULL DEFAULT 'joined',
  joined_at  timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (plan_id, user_id)
);

CREATE INDEX IF NOT EXISTS plan_members_user_idx
  ON plan_members (user_id, status);

-- Exactly one host row per plan.
CREATE UNIQUE INDEX IF NOT EXISTS plan_members_one_host_idx
  ON plan_members (plan_id)
  WHERE role = 'host';

-- ------------------------------------------------------- plan chat (phase 2) ---

CREATE TABLE IF NOT EXISTS plan_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id    uuid        NOT NULL REFERENCES plans (id) ON DELETE CASCADE,
  author_id  uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body       text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS plan_messages_plan_idx
  ON plan_messages (plan_id, created_at);

-- ---------------------------------------------------------------- functions ---

-- Keep updated_at honest.
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS users_touch ON users;
CREATE TRIGGER users_touch
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

DROP TRIGGER IF EXISTS plans_touch ON plans;
CREATE TRIGGER plans_touch
  BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- The host is always a member.
CREATE OR REPLACE FUNCTION add_host_as_member()
RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO plan_members (plan_id, user_id, role, status)
  VALUES (NEW.id, NEW.host_id, 'host', 'joined')
  ON CONFLICT (plan_id, user_id) DO UPDATE
    SET role = 'host', status = 'joined';
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS plans_add_host ON plans;
CREATE TRIGGER plans_add_host
  AFTER INSERT ON plans
  FOR EACH ROW EXECUTE FUNCTION add_host_as_member();

-- Flip a plan between 'open' and 'full' as people join/leave.
CREATE OR REPLACE FUNCTION sync_plan_status()
RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_plan_id uuid := COALESCE(NEW.plan_id, OLD.plan_id);
  v_max     integer;
  v_status  plan_status;
  v_count   integer;
BEGIN
  SELECT max_people, status INTO v_max, v_status
  FROM plans WHERE id = v_plan_id
  FOR UPDATE;

  IF NOT FOUND OR v_status NOT IN ('open', 'full') THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_count
  FROM plan_members
  WHERE plan_id = v_plan_id AND status = 'joined';

  IF v_count >= v_max THEN
    UPDATE plans SET status = 'full' WHERE id = v_plan_id AND status = 'open';
  ELSE
    UPDATE plans SET status = 'open' WHERE id = v_plan_id AND status = 'full';
  END IF;

  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS plan_members_sync ON plan_members;
CREATE TRIGGER plan_members_sync
  AFTER INSERT OR UPDATE OF status OR DELETE ON plan_members
  FOR EACH ROW EXECUTE FUNCTION sync_plan_status();

-- Join with row-level locking so two people cannot grab the last spot.
CREATE OR REPLACE FUNCTION join_plan(p_plan_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  v_plan    plans;
  v_count   integer;
BEGIN
  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'plan_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_plan.status NOT IN ('open', 'full') THEN
    RAISE EXCEPTION 'plan_not_joinable' USING ERRCODE = 'P0001';
  END IF;

  IF v_plan.host_id = p_user_id THEN
    RETURN jsonb_build_object('ok', true, 'already_member', true, 'role', 'host');
  END IF;

  IF EXISTS (
    SELECT 1 FROM plan_members
    WHERE plan_id = p_plan_id AND user_id = p_user_id AND status = 'joined'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'already_member', true);
  END IF;

  SELECT count(*) INTO v_count
  FROM plan_members
  WHERE plan_id = p_plan_id AND status = 'joined';

  IF v_count >= v_plan.max_people THEN
    RAISE EXCEPTION 'plan_full' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO plan_members (plan_id, user_id, role, status)
  VALUES (p_plan_id, p_user_id, 'member', 'joined')
  ON CONFLICT (plan_id, user_id) DO UPDATE
    SET status = 'joined', joined_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'already_member', false,
    'spots_left', greatest(0, v_plan.max_people - v_count - 1)
  );
END $$;

CREATE OR REPLACE FUNCTION leave_plan(p_plan_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
  v_plan plans;
BEGIN
  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'plan_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_plan.host_id = p_user_id THEN
    RAISE EXCEPTION 'host_must_cancel' USING ERRCODE = 'P0001';
  END IF;

  UPDATE plan_members
  SET status = 'left'
  WHERE plan_id = p_plan_id AND user_id = p_user_id AND status = 'joined';

  RETURN jsonb_build_object('ok', true);
END $$;

-- ----------------------------------------------------------------- feed API ---

-- Mirrors GET /api/plans/nearby.
--   SELECT * FROM nearby_plans(52.2297, 21.0122, 5000, NULL, 50);
CREATE OR REPLACE FUNCTION nearby_plans(
  p_lat        double precision,
  p_lng        double precision,
  p_radius_m   integer  DEFAULT 5000,
  p_category   text     DEFAULT NULL,
  p_viewer_id  uuid     DEFAULT NULL,
  p_limit      integer  DEFAULT 50,
  p_offset     integer  DEFAULT 0
)
RETURNS TABLE (
  id             uuid,
  host_id        uuid,
  category_id    text,
  title          text,
  description    text,
  place_label    text,
  lat            double precision,
  lng            double precision,
  distance_m     double precision,
  starts_at      timestamptz,
  duration_min   integer,
  max_people     integer,
  member_count   integer,
  spots_left     integer,
  status         plan_status,
  is_demo        boolean,
  created_at     timestamptz,
  host_name      text,
  host_handle    citext,
  host_emoji     text,
  host_color     text,
  joined         boolean,
  hosting        boolean
)
LANGUAGE sql
STABLE
AS $$
  WITH origin AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography AS g
  )
  SELECT
    p.id,
    p.host_id,
    p.category_id,
    p.title,
    p.description,
    p.place_label,
    ST_Y(p.location::geometry) AS lat,
    ST_X(p.location::geometry) AS lng,
    ST_Distance(p.location, o.g) AS distance_m,
    p.starts_at,
    p.duration_min,
    p.max_people,
    c.member_count,
    greatest(0, p.max_people - c.member_count) AS spots_left,
    p.status,
    p.is_demo,
    p.created_at,
    u.display_name,
    u.handle,
    u.avatar_emoji,
    u.avatar_color,
    COALESCE(m.status = 'joined', false) AS joined,
    p.host_id = p_viewer_id AS hosting
  FROM plans p
  CROSS JOIN origin o
  JOIN users u ON u.id = p.host_id
  CROSS JOIN LATERAL (
    SELECT count(*)::integer AS member_count
    FROM plan_members pm
    WHERE pm.plan_id = p.id AND pm.status = 'joined'
  ) c
  LEFT JOIN plan_members m
    ON m.plan_id = p.id AND m.user_id = p_viewer_id
  WHERE p.status IN ('open', 'full')
    AND p.starts_at + make_interval(mins => p.duration_min) > now()
    AND ST_DWithin(p.location, o.g, p_radius_m)
    AND (p_category IS NULL OR p.category_id = p_category)
  ORDER BY p.starts_at
  LIMIT p_limit OFFSET p_offset;
$$;

-- Mirrors GET /api/plans/:id, including the participant list.
CREATE OR REPLACE FUNCTION plan_detail(p_plan_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  SELECT jsonb_build_object(
    'id', p.id,
    'hostId', p.host_id,
    'title', p.title,
    'description', p.description,
    'categoryId', p.category_id,
    'placeLabel', p.place_label,
    'lat', ST_Y(p.location::geometry),
    'lng', ST_X(p.location::geometry),
    'startsAt', p.starts_at,
    'durationMin', p.duration_min,
    'maxPeople', p.max_people,
    'status', p.status,
    'isDemo', p.is_demo,
    'members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', u.id,
        'displayName', u.display_name,
        'handle', u.handle,
        'avatarEmoji', u.avatar_emoji,
        'avatarColor', u.avatar_color,
        'role', pm.role
      ) ORDER BY pm.joined_at)
      FROM plan_members pm
      JOIN users u ON u.id = pm.user_id
      WHERE pm.plan_id = p.id AND pm.status = 'joined'
    ), '[]'::jsonb)
  )
  FROM plans p
  WHERE p.id = p_plan_id;
$$;

-- ------------------------------------------------------------------ phase 2 ---
-- Enable when auth is wired up:
--
-- ALTER TABLE users ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE plan_members ENABLE ROW LEVEL SECURITY;
--
-- CREATE POLICY plans_read_within_radius ON plans FOR SELECT
--   USING (auth.uid() IN (SELECT user_id FROM plan_members WHERE plan_id = plans.id));
-- ...
--
-- Also worth adding before launch: user_blocks, plan_reports, push tokens,
-- and a rate limit on plan creation (max 3 open plans per host).
