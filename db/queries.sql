-- ============================================================================
--  Friender — reference queries
--  These are the exact reads/writes the Django REST Framework endpoints will use.
--  Run with: psql "$DATABASE_URL" -f db/queries.sql
-- ============================================================================

-- ---------------------------------------------------------------- 1. feed ---
-- GET /api/plans/nearby?lat=52.2297&lng=21.0122&radius=5000&category=hiking
SELECT *
FROM nearby_plans(
  p_lat      => 52.2297,
  p_lng      => 21.0122,
  p_radius_m => 5000,
  p_category => NULL,             -- or 'hiking'
  p_viewer_id => NULL,            -- uuid of the authenticated user
  p_limit    => 50
);

-- Counts per category, used for the filter chips.
SELECT p.category_id, count(*) AS plans
FROM plans p
WHERE p.status IN ('open', 'full')
  AND p.starts_at + make_interval(mins => p.duration_min) > now()
  AND ST_DWithin(
        p.location,
        ST_SetSRID(ST_MakePoint(21.0122, 52.2297), 4326)::geography,
        5000
      )
GROUP BY p.category_id;

-- ---------------------------------------------------------- 2. create plan ---
-- POST /api/plans
-- The host is added to plan_members automatically by a trigger.
INSERT INTO plans (
  host_id, category_id, title, description, location, place_label,
  starts_at, duration_min, max_people
) VALUES (
  '11111111-1111-4111-8111-111111111111',
  'hiking',
  'Sunrise walk along the Vistula',
  'Bring water; we meet by the fountains.',
  ST_SetSRID(ST_MakePoint(21.0122, 52.2297), 4326)::geography,
  'Bulwary Wiślane',
  now() + interval '3 hours',
  120,
  6
)
RETURNING id, title, status, created_at;

-- --------------------------------------------------------------- 3. detail ---
SELECT plan_detail('a0000000-0000-4000-8000-000000000001');

-- ------------------------------------------------------- 4. join / leave ---
-- Both are safe under concurrency (FOR UPDATE on the plan row).
SELECT join_plan(
  'a0000000-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111111'
);

SELECT leave_plan(
  'a0000000-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111111'
);

-- ------------------------------------------------------------ 5. my plans ---
-- GET /api/me/plans?role=going|hosting
SELECT p.id, p.title, p.starts_at, p.status, pm.role, pm.joined_at
FROM plans p
JOIN plan_members pm ON pm.plan_id = p.id
WHERE pm.user_id = '11111111-1111-4111-8111-111111111111'
  AND pm.status = 'joined'
  AND p.starts_at + make_interval(mins => p.duration_min) > now()
ORDER BY p.starts_at;

-- --------------------------------------------------------- 6. profile edits ---
UPDATE users
SET display_name = 'Zofia',
    radius_m     = 8000,
    location     = ST_SetSRID(ST_MakePoint(21.0122, 52.2297), 4326)::geography,
    location_label = 'Warsaw, Poland'
WHERE id = '11111111-1111-4111-8111-111111111111';

-- Save onboarding interests in one shot.
INSERT INTO user_interests (user_id, category_id)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'hiking'),
  ('11111111-1111-4111-8111-111111111111', 'coffee')
ON CONFLICT DO NOTHING;

-- --------------------------------------------------------------- 7. cancel ---
-- Host-only, enforced by the API. Cancelling keeps the row for history and
-- removes it from every feed.
UPDATE plans
SET status = 'cancelled'
WHERE id = 'a0000000-0000-4000-8000-000000000001'
  AND host_id = '88888888-8888-4888-8888-888888888888'
RETURNING id, status;

-- ---------------------------------------------------------- 8. housekeeping ---
-- Mark finished plans (run from a cron / Django REST Framework background task).
UPDATE plans
SET status = 'completed'
WHERE status IN ('open', 'full')
  AND starts_at + make_interval(mins => duration_min) < now();

-- Demo data cleanup:
-- DELETE FROM plans WHERE is_demo;
