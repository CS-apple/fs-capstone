-- Adds percentile-based thresholds to an existing categories table.
-- See specs/category-thresholds.md §4. Safe to run more than once.
ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS threshold_mode VARCHAR(20) NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS percentile NUMERIC(4,3) NULL,
  ADD COLUMN IF NOT EXISTS min_value INT NULL,
  ADD COLUMN IF NOT EXISTS name_template VARCHAR(255) NULL;

ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_threshold_mode_check;
ALTER TABLE categories ADD CONSTRAINT categories_threshold_mode_check
  CHECK (threshold_mode IN ('fixed', 'percentile'));

ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_percentile_check;
ALTER TABLE categories ADD CONSTRAINT categories_percentile_check
  CHECK (threshold_mode <> 'percentile' OR percentile BETWEEN 0 AND 1);
