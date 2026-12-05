-- Replaces the unused `grids` table with `daily_grids`: one stored grid per UTC day.
-- See specs/daily-grid.md §3. Safe to run more than once.
DROP TABLE IF EXISTS grids;

CREATE TABLE IF NOT EXISTS daily_grids (
  id             SERIAL PRIMARY KEY,
  grid_date      DATE NOT NULL UNIQUE,   -- the UTC day this grid is for
  row_categories JSONB NOT NULL,         -- category snapshots: { id, category_type, target_id, threshold, displayName }
  col_categories JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
