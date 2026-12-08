# Roast Battle League Grid

Immaculate Grid–style trivia game for Roast Battle League (RBL): each cell needs a
battler who matches both its row and column category. Product context and status
live in [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md); design docs in `grid/guides/` and
`server/GRIDSPEC.md`.

## Layout
- `grid/` — React 19 + Vite + Tailwind 4 frontend (React Router v7, import from `react-router-dom`).
  - `src/GameContext/GameContext.jsx` — all game state (grid, cellState, guesses, score). The rarity score is worked out in `src/scoreSummary/rarity.js`, not stored.
  - `src/auth/AuthContext.jsx` — JWT token in memory (not persisted); `register`, `login`, `getAccount`, `logout`.
  - `src/api/grid_api.js` — fetch wrappers for the game API.
- `server/` — Express 5 + `pg` API. Routes in `api/`, SQL in `db/queries/`.
- `supabase/` — schema/seed SQL exported from RBL's Supabase.

## Running
- Frontend: `cd grid && npm run dev` (needs `VITE_API` in `grid/.env`, e.g. `http://localhost:3000`). Also `npm run lint`, `npm run build`.
- Server: `cd server && npm run dev` (needs `DATABASE_URL`, `JWT_SECRET` in `server/.env`). On Render, env comes from `/etc/secrets/.env`.
- DB scripts: `npm run db:grid-schema | db:user-schema | db:daily-grids-migration | db:grid-guesses-migration` (psql) and `db:grid-categories-seed | db:user-seed`.
- No test suite yet. Verify with lint + build, and curl the API (`GET /grid`, `GET /grid/:id/stats`, `GET /grid/:id/rarity`, `GET /battlers`, `POST /grid`).

## Server conventions
- Imports use the `#` alias from `server/package.json` (`#db/client`, `#api/grid`, `#middleware/...`); `.js` is implied.
- Express 5 forwards async errors to the error handler in `app.js`; use `next(err)` if you catch.
- Errors are sent as plain text, successes as JSON. Never return password hashes — user queries select `id, username` only.

## How categories work
- `categories` table rows have `category_type` + `target_id`/`parameter`.
- `generateSql` in `server/db/queries/grid-categories.js` maps each `category_type` to a SQL condition on battler `b`. **To add a category type, add an entry there** and seed rows via `db/grid-categories-seed.js`.
- `GET /grid` returns today's grid (UTC day) from `daily_grids`. On the first request of the day it picks random row/col categories, rerolls until every cell has a valid battler (`isGridSolvable`), and saves the result (`ON CONFLICT (grid_date)`, so every caller gets the same row).
- Grids store category **snapshots** (`id, category_type, target_id, threshold, displayName`) with percentile thresholds already resolved. `POST /grid` (`gridId, rowCategoryId, colCategoryId, battlerId, scored`) checks the guess against those snapshots (`checkGuess`), so later category edits don't change existing grids.
- Correct guesses with `scored === true` (made during play, not post-END practice) on today's grid are recorded in `grid_guesses` (`db/queries/grid-guesses.js`) for Most popular/rarity. A failed insert is logged and still answered. No player identity yet, so counts are per guess.
- Fix a bad grid (dev/admin, only before anyone has played it): `DELETE FROM daily_grids WHERE grid_date = 'YYYY-MM-DD';` and the next `GET /grid` regenerates it (its `grid_guesses` cascade-delete). Existing DBs get the table via `npm run db:daily-grids-migration`.

## Current state / known gaps
- Grid is 3x3 with 9 guesses (`GRID_SIZE` in `server/api/grid.js`, `STARTING_GUESSES` in `GameContext.jsx`), one daily grid shared by all players.
- Game progress and stats live in `localStorage` (`rbl_immaculate_grid_v1`, via `src/GameContext/useGridGameState.js`); nothing is synced to the server or an account. Wrong cells can be retried. At END the board is snapshotted (`scoredCells`) and scored; later guesses are unscored practice.
- Rarity score (`specs/rarity-scoring.md`): each correct cell scores the percent of that cell's recorded answers naming the same battler, wrong or blank cells score 100, lower is better. The client computes it from `GET /grid/:id/rarity` counts (`final` once the UTC day is over) and `scoredCells`.
- `users.username` has no UNIQUE constraint.
- The score summary (`src/scoreSummary/`) opens at END. `GET /grid/:id/stats` and `/rarity` reveal answers and are gated in the UI only (`specs/score-summary.md` §6.4).
- Planned: play history per user, persisting finished games.
