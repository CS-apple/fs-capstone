-- Adds grid_guesses: one row per correct, scored guess (specs/guess-recording.md §3).
-- Safe to run more than once.
CREATE TABLE IF NOT EXISTS grid_guesses (
  id              SERIAL PRIMARY KEY,
  grid_id         INTEGER NOT NULL REFERENCES daily_grids(id) ON DELETE CASCADE,
  row_category_id INTEGER NOT NULL,   -- ids from the grid's snapshots, not FKs:
  col_category_id INTEGER NOT NULL,   -- categories can change, snapshots don't
  battler_id      TEXT NOT NULL REFERENCES battlers(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Most popular / rarity read the guesses for one grid's cells.
CREATE INDEX IF NOT EXISTS grid_guesses_cell_idx
  ON grid_guesses (grid_id, row_category_id, col_category_id);
