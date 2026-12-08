# Spec: Daily Grid (Phase 2)

**Status:** Implemented 2026-12-05 · **Date:** 2026-12-04 (reviewed 2026-12-05) · **Area:** server (`server/`), small frontend change (`grid/`)

## 1. Summary
Right now `GET /grid` builds a new random grid on every request, so two players
(or one player after a refresh) see different boards. Phase 2 makes it **one
grid per UTC day, shared by everyone**. The grid is saved in a new `daily_grids`
table the first time someone asks for that day's grid. After that, every request
that day gets the saved grid back.

The saved row also stores the **resolved thresholds** for percentile categories
(for example "50+ lifetime points"). Guesses are checked against those saved
numbers, not against numbers recalculated from today's stats. This replaces the
in-memory `thresholdCache` in `grid-categories.js`, which only lasted until the
next server restart.

## 2. Scope
**In scope**
- A `daily_grids` table (schema file + migration for the existing local DB).
- `GET /grid` returns today's stored grid, generating and saving it on the first
  request of the day. Safe when several first requests arrive at once.
- `POST /grid` checks a guess against a stored grid, using its saved thresholds.
- The response includes the grid `id` and `date`, so Phase 3 can key local storage to them.
- Remove `thresholdCache`, the unused `grids` table and `saveGrid`.
- Frontend: send `gridId` with each guess.

**Out of scope**
- A scheduled job at UTC midnight (decided against; see section 4.3).
- Practice/random boards (decided against; see section 9).
- Replaying past grids. Past rows are kept, but no route serves them yet (section 10).
- Local storage, stats and the grid number on the share card (Phases 3 and 4).
- Recording guesses (Phase 4a) and rarity scoring (Phase 5).

## 3. Data model
New table, replacing `grids` (which is empty and never written to):

```sql
CREATE TABLE daily_grids (
  id          SERIAL PRIMARY KEY,
  grid_date   DATE NOT NULL UNIQUE,          -- the UTC day this grid is for
  row_categories JSONB NOT NULL,             -- array of category snapshots (section 3.1)
  col_categories JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 3.1 Category snapshot
Each entry in `row_categories` / `col_categories` is a frozen copy of what the
grid needs to show and check that category:

```json
{
  "id": 12,
  "category_type": "lifetime_points",
  "target_id": null,
  "threshold": 54,
  "displayName": "54+ Lifetime Points"
}
```

- `threshold` is the resolved cutoff: the percentile result for percentile rows,
  `parameter` for fixed rows, `null` for types that take no number.
- **Why a snapshot and not only category ids:** if someone later edits, reseeds or
  deactivates a category, today's grid (and any past grid) still shows the same
  headers and checks guesses the same way. It also means `POST /grid` never has to
  recalculate a percentile.
- `id` is kept so the client can still key cells by `${rowId},${colId}` as it does now.

### 3.2 Files
- `server/db/grid-game.sql`: replace the `grids` table with `daily_grids` (fresh installs).
- **New** `server/db/daily-grids-migration.sql`: `DROP TABLE IF EXISTS grids;` +
  `CREATE TABLE IF NOT EXISTS daily_grids …`. Separate from `grid-game.sql` because
  that file also drops and recreates `categories`.
- `server/package.json`: add `"db:daily-grids-migration"`, same pattern as
  `db:category-thresholds-migration`.

## 4. Behavior

### 4.1 `GET /grid`
1. `today` = current UTC date (`YYYY-MM-DD`).
2. `SELECT … FROM daily_grids WHERE grid_date = today`. If found, return it.
3. If not found, generate a solvable grid with the existing `generateSolvableGrid`
   logic (distinct types, reroll until solvable), build the snapshots, and:
   ```sql
   INSERT INTO daily_grids (grid_date, row_categories, col_categories)
   VALUES ($1, $2, $3)
   ON CONFLICT (grid_date) DO NOTHING
   RETURNING *;
   ```
   If nothing comes back, another request saved first: `SELECT` that row and return it.
   **The stored row is always the answer**, so every caller gets the same grid.
4. Inside one server process, share a single in-flight generation promise for
   `today` so a burst of first requests doesn't run the generator many times.
   The `ON CONFLICT` covers multiple processes or instances.

Response (200):
```json
{
  "id": 7,
  "date": "2026-12-04",
  "rowCategories": [ { "id": 12, "category_type": "...", "target_id": null, "threshold": 54, "displayName": "..." } ],
  "colCategories": [ ... ]
}
```
The frontend already reads `displayName ?? name`; the snapshot drops `name`,
so `displayName` must always be filled (it falls back to `name` when there's no
template, as `describeCategory` does now).

### 4.2 `POST /grid`
Body: `{ gridId, rowCategoryId, colCategoryId, battlerId }` (adds `gridId`).

1. Load the grid by `gridId`. Unknown id → **404** `grid not found`.
2. Find the row snapshot in `row_categories` with `id = rowCategoryId` and the
   column snapshot in `col_categories` with `id = colCategoryId`. Either missing →
   **400** `category is not part of this grid`. (Today any category id is accepted.)
3. Check the battler against the two snapshots: build each SQL condition from
   `category_type` + (`target_id` ?? `threshold`) via the existing `generateSql` map.
4. Return `{ correct: boolean }` as now.

Guesses against past grids are accepted: it's harmless, and a future replay
feature will need it.

### 4.3 When the grid is generated: on the first request of the day (decided 2026-12-05)
**In plain terms:** there is no timer that creates the grid at midnight. The first
person to open the game after 00:00 UTC causes the server to pick the categories
and save the grid, which takes about a second. Everyone else that day, including
that first player when they reload, gets the same saved grid.

**Considered and rejected:** a scheduled job (cron) that creates the grid at 00:00 UTC
before anyone visits. Players would see the same thing either way.

Why the first-request approach:
- No scheduler to run or monitor. A Render free instance sleeps, so a cron inside
  the server process wouldn't fire reliably, and an external cron is extra setup
  for RBL at handoff.
- Generation takes a few rerolls (~3 on average, measured in Phase 1), which is fast
  enough to do inside the first request.
- Idempotent by construction: `UNIQUE (grid_date)` + `ON CONFLICT`.
- Trade-off: the first visitor each day waits a little longer for the board to load.

**Recovery:** if generation fails (DB down, or `MAX_ATTEMPTS` reached), nothing is
saved and `GET /grid` returns **503** `today's grid isn't available yet`. The next
request tries again. The frontend already treats a failed grid fetch as `null`;
section 5 adds a visible message for that case.

**Fixing a bad grid by hand** (dev/admin): `DELETE FROM daily_grids WHERE grid_date = '…';`
and the next request regenerates it. Document this in the server README section of
`CLAUDE.md`. Only do this before anyone has played that grid.

### 4.4 Thresholds
- `resolveThreshold(category)` loses its cache and always computes (percentile →
  query, fixed → `parameter`). It's still used by the generator and by
  `db/threshold-report.js`.
- During one generation run, memoize thresholds in a local `Map` passed through
  generation, so rerolls don't recompute the same percentile. The map is discarded
  when generation ends.
- Delete `thresholdCache` and `utcDate()` from `grid-categories.js`. Move the UTC
  date helper to where `GET /grid` uses it.

### 4.5 Days and time zones
- The day is always the **server's UTC date**. The client never sends a date.
- A player with the tab open past UTC midnight keeps playing the grid they loaded
  (their guesses carry its `gridId`). They get the new grid when they reload.
  Phase 3 decides what local storage does in that case.

## 5. Frontend changes
- `grid_api.js`: `submitGuess` sends `gridId`. Rename `generateValidGrid` →
  `getTodaysGrid` (it no longer generates anything from the client's point of view).
- `GameContext.jsx`: pass `grid.id` into `submitGuess`. No other state changes in
  this phase.
- If the grid fails to load, show "Today's grid isn't available. Try again later."
  instead of a blank/loading board. Keep it a plain message (no new card, per the
  flat-UI preference).

## 6. Code layout (server)
- `server/api/grid.js`: route handlers + `getOrCreateTodaysGrid()`. Generation
  helpers (`shuffle`, `pickDistinctTypes`, `generateSolvableGrid`) stay here or move
  to `server/db/queries/daily-grids.js`; either is fine, but keep SQL in `db/queries/`.
- **New** `server/db/queries/daily-grids.js`: `getGridByDate(date)`,
  `getGridById(id)`, `insertGrid(date, rows, cols)` (the `ON CONFLICT` insert,
  returns the row or `null`).
- `server/db/queries/grid-categories.js`: `hasMatch`/`checkGuess` take category
  snapshots (`{ category_type, target_id, threshold }`) instead of looking up ids,
  so `isGridSolvable` (live categories with memoized thresholds) and `POST /grid`
  (stored snapshots) share one code path. Remove `saveGrid`.

## 7. Acceptance criteria
- [x] `npm run db:daily-grids-migration` creates `daily_grids` and drops `grids` on the existing local DB.
- [x] Two `GET /grid` calls on the same day return the same `id`, `date` and categories; the second makes no new row (`SELECT count(*) FROM daily_grids`).
- [x] 10 concurrent first requests (`DELETE` today's row, then fire them in parallel with curl) all return the same `id`, and exactly one row exists for today.
- [x] Stored snapshots contain resolved `threshold` values for percentile categories, and `displayName` matches the threshold.
- [x] After a server restart, `GET /grid` returns the same grid and `POST /grid` gives the same answer for the same guess.
- [x] Changing a category's `percentile` (or its underlying stats) does not change the result of `POST /grid` for an existing grid.
- [x] `POST /grid` with an unknown `gridId` → 404; with a category id not in that grid → 400; a missing field → 400 (existing `requireBody`).
- [x] A known-correct and a known-wrong guess return `correct: true` / `false`.
- [x] Changing the stored date by hand (e.g. `UPDATE daily_grids SET grid_date = grid_date - 1`) makes the next `GET /grid` generate a new grid for today; the old row stays.
- [x] `GET /grid` returns 503 (plain text) if generation fails, and the frontend shows the "not available" message.
- [x] `thresholdCache`, `saveGrid` and the `grids` table are gone; `npm run db:threshold-report` still works.
- [x] The full game still plays in the browser: headers show, guesses are checked, score updates.
- [x] `npm run lint` and `npm run build` pass in `grid/`.

## 8. Files touched
- **New:** `server/db/daily-grids-migration.sql`, `server/db/queries/daily-grids.js`
- **Edit:** `server/db/grid-game.sql`, `server/package.json`, `server/api/grid.js`,
  `server/db/queries/grid-categories.js`
- **Edit:** `grid/src/api/grid_api.js`, `grid/src/GameContext/GameContext.jsx`,
  `grid/src/grid/Grid.jsx` (or wherever the loading state renders)
- **Docs:** `CLAUDE.md` (daily grid, regenerate-by-delete note, remove "generated per
  request" gap), `PROJECT_CONTEXT.md` progress log, `specs/roadmap.md` status

## 9. Decisions (reviewed 2026-12-05)
1. **Practice mode: not built.** The design doc's one line about random practice
   boards ([design doc:33](../grid/guides/2026-10-10-immaculate-grid-game-design.md))
   is set aside. Extra play will instead come from **replaying previous daily grids**
   (a future feature). Past grids are kept, and `POST /grid` already accepts guesses
   against them.
2. **Share header uses the date, not a number.** The share card will read
   "RBL Grid mm/dd/yy" (Phase 4). `grid_date` is unique and in order, so it works as
   the public identifier. The serial `id` stays as an internal key (for the API and
   later the guesses table), and gaps in it don't matter.
3. **Avoiding repeated categories: not needed for now.** Nothing stops two days in a
   row from sharing categories.

## 10. Possible extensions
- **Curated holiday or theme boards.** Because a row already in `daily_grids` is
  served as-is, a hand-picked grid can be inserted ahead of time for a given date
  (by RBL or an admin tool) and it replaces the random one for that day. The same
  approach works if RBL would rather pre-generate grids with a nightly job.
- **Replaying previous grids:** a read-only `GET /grid/:date` that serves stored past
  grids (404 if none) and never generates one.
