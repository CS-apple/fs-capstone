# Spec: Guess Recording (Phase 4a)

**Status:** Implemented 2026-12-07 · **Date:** 2026-12-06 (revised 2026-12-07) · **Area:** server (`server/`), small frontend change (`grid/`)

## 1. Summary
Right now `POST /grid` checks a guess and forgets it. The **Most popular** section of
today's stats ([`score-summary.md`](score-summary.md), Phase 4b) and rarity
scoring (Phase 5) both need the **correct, scored** guesses kept per grid cell. Wrong
and practice guesses affect neither, so they aren't stored. This phase adds the
recording and nothing that reads it yet. It is split from 4b to keep each build small.

- A new `grid_guesses` table.
- `POST /grid` writes one row for each correct, scored guess.
- The client says whether a guess is scored.

## 2. Scope
**In scope**
- `grid_guesses` table: schema file and migration for existing DBs (section 3).
- `POST /grid` accepts `scored` and records correct, scored guesses (section 4).
- Frontend sends `scored` (section 5).

**Out of scope**
- Reading the data: the most-popular query and endpoint (Phase 4b), rarity (Phase 5).
- Wrong and practice guesses. They can't be recovered later if a stat ever needs them.
- Anonymous player identity and one count per player (Phase 5). Until then, replays
  (cleared storage, a second device) and scripted requests can inflate counts.
  Accepted for now.
- Backfilling guesses from players' `localStorage`.

## 3. Data model
```sql
CREATE TABLE grid_guesses (
  id              SERIAL PRIMARY KEY,
  grid_id         INTEGER NOT NULL REFERENCES daily_grids(id) ON DELETE CASCADE,
  row_category_id INTEGER NOT NULL,   -- ids from the grid's snapshots, not FKs:
  col_category_id INTEGER NOT NULL,   -- categories can change, snapshots don't
  battler_id      TEXT NOT NULL REFERENCES battlers(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Most popular / rarity read the guesses for one grid's cells.
CREATE INDEX grid_guesses_cell_idx
  ON grid_guesses (grid_id, row_category_id, col_category_id);
```

- Every row is a correct, scored guess, so there are no `correct` or `scored` columns.
- `battler_id` is `TEXT` to match `battlers.id` (e.g. `pjr324fzi`).
- `ON DELETE CASCADE` on `grid_id` keeps the "fix a bad grid" step in `CLAUDE.md`
  working: deleting a `daily_grids` row also removes its guesses.
- Add the table to `server/db/grid-game.sql`, and drop it there before
  `daily_grids`. Add `server/db/grid-guesses-migration.sql` (`CREATE ... IF NOT
  EXISTS`, safe to run twice) and an `npm run db:grid-guesses-migration` script.

## 4. `POST /grid`
**Request:** `{ gridId, rowCategoryId, colCategoryId, battlerId, scored }`

- `scored` is optional. **Only `true` counts as scored.** A missing or non-boolean
  value isn't recorded, so a client bug can't put practice guesses into the stats.
  The game client always sends it.

**Flow:** validate grid and categories (unchanged), then `checkGuess`, then insert a
row if the guess is correct, `scored === true` and the grid is today's (UTC), then respond.

- Guesses on a past grid (for example a tab left open past midnight UTC) are checked
  but not recorded, so a grid's distribution is final after rollover. Added in
  Phase 5 ([`rarity-scoring.md`](rarity-scoring.md) §3.3).

**Response:** `{ correct }` (unchanged).

- An unknown `battlerId` already returns `{ correct: false }`, so it needs no extra
  validation.
- If the insert fails (for example a DB hiccup), log it and still answer
  `{ correct }`. Checking the guess matters more to the player than recording it.

**Query:** `recordGuess({ gridId, rowCategoryId, colCategoryId, battlerId })` in a new
`server/db/queries/grid-guesses.js`. Phase 4b's read queries go in the same file.

## 5. Frontend
- In `grid_api.js`, `submitGuess` sends `scored`.
- In `GameContext.jsx`, `selectBattler` passes `scored: gameState === "PLAY"` (the
  value already written to the log entry).
- No local storage change. Phase 5 works out the rarity score from the grid, cell and
  battler, which the client already stores (`scoredCells`).

## 6. Files
- **New:** `server/db/grid-guesses-migration.sql`, `server/db/queries/grid-guesses.js`.
- **Edit:** `server/db/grid-game.sql`, `server/package.json` (script),
  `server/api/grid.js`, `grid/src/api/grid_api.js`,
  `grid/src/GameContext/GameContext.jsx`.
- **Docs:** `CLAUDE.md` (DB scripts list, `POST /grid` body), `PROJECT_CONTEXT.md`
  progress log, `specs/roadmap.md` status.

## 7. Acceptance criteria
- [x] `npm run db:grid-guesses-migration` creates the table, and running it again
      is a no-op.
- [x] A correct guess sent with `scored: true` returns `{ correct: true }` and adds
      one row.
- [x] No row is added for a wrong guess, an unknown battler, or a correct guess with
      `scored` false, missing or `"yes"`.
- [x] In the browser, correct guesses during play are recorded. Practice guesses after
      END are not.
- [x] Deleting the day's `daily_grids` row removes its guesses.
- [x] `npm run lint` and `npm run build` pass in `grid/`.

## 8. Open questions
None.
