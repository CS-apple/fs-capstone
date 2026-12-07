DROP TABLE IF EXISTS categories; 
DROP TABLE IF EXISTS grids;
DROP TABLE IF EXISTS grid_guesses;
DROP TABLE IF EXISTS daily_grids;

CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,              
  category_type VARCHAR(50) NOT NULL,      
  target_id VARCHAR(255) NULL,                 
  parameter INT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  threshold_mode VARCHAR(20) NOT NULL DEFAULT 'fixed',
  percentile NUMERIC(4,3) NULL,
  min_value INT NULL,
  name_template VARCHAR(255) NULL,
  CONSTRAINT categories_threshold_mode_check
    CHECK (threshold_mode IN ('fixed', 'percentile')),
  CONSTRAINT categories_percentile_check
    CHECK (threshold_mode <> 'percentile' OR percentile BETWEEN 0 AND 1)
);

-- One stored grid per UTC day (specs/daily-grid.md §3)
CREATE TABLE daily_grids (
  id             SERIAL PRIMARY KEY,
  grid_date      DATE NOT NULL UNIQUE,
  row_categories JSONB NOT NULL,
  col_categories JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per correct, scored guess (specs/guess-recording.md §3)
CREATE TABLE grid_guesses (
  id              SERIAL PRIMARY KEY,
  grid_id         INTEGER NOT NULL REFERENCES daily_grids(id) ON DELETE CASCADE,
  row_category_id INTEGER NOT NULL,   -- ids from the grid's snapshots, not FKs:
  col_category_id INTEGER NOT NULL,   -- categories can change, snapshots don't
  battler_id      TEXT NOT NULL REFERENCES battlers(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX grid_guesses_cell_idx
  ON grid_guesses (grid_id, row_category_id, col_category_id);
