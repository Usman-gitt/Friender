-- ============================================================================
--  Friender — reference seed
--  Categories only. There are no placeholder users or plans: the app starts
--  with an empty neighbourhood and fills up from real sign-ups.
--
--  psql "$DATABASE_URL" -f db/seed.sql
-- ============================================================================

INSERT INTO categories (id, label, emoji, accent, sort_order) VALUES
  ('hiking', 'Hiking', '🥾', '#34d399', 1),
  ('run',    'Running', '🏃', '#fb923c', 2),
  ('sports', 'Sports', '🏀', '#38bdf8', 3),
  ('coffee', 'Coffee', '☕', '#fbbf24', 4),
  ('food',   'Food',   '🍜', '#fb7185', 5),
  ('gaming', 'Gaming', '🎮', '#a78bfa', 6),
  ('music',  'Music',  '🎧', '#e879f9', 7),
  ('study',  'Study',  '📚', '#22d3ee', 8),
  ('arts',   'Arts',   '🎨', '#f9a8d4', 9)
ON CONFLICT (id) DO UPDATE
  SET label = excluded.label,
      emoji = excluded.emoji,
      accent = excluded.accent,
      sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------
-- Nothing else is seeded. A real deployment fills users/plans through the API.
-- ---------------------------------------------------------------------------
