# Roast Battle League Grid

Immaculate Grid–style trivia game for Roast Battle League (RBL): each cell needs a
battler who matches both its row and column category. Product context and status
live in [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md); design docs in `grid/guides/` and
`server/GRIDSPEC.md`.

## Layout
- `grid/` — React 19 + Vite + Tailwind 4 frontend (React Router v7, import from `react-router-dom`).
  - `src/GameContext/GameContext.jsx` — all game state (grid, cellState, guesses, score). Score is derived from `cellState`, not stored.
  - `src/auth/AuthContext.jsx` — JWT token in memory (not persisted); `register`, `login`, `getAccount`, `logout`.
  - `src/api/grid_api.js` — fetch wrappers for the game API.
- `server/` — Express 5 + `pg` API. Routes in `api/`, SQL in `db/queries/`.
- `supabase/` — schema/seed SQL exported from RBL's Supabase.

## Running
- Frontend: `cd grid && npm run dev` (needs `VITE_API` in `grid/.env`, e.g. `http://localhost:3000`). Also `npm run lint`, `npm run build`.
- Server: `cd server && npm run dev` (needs `DATABASE_URL`, `JWT_SECRET` in `server/.env`). On Render, env comes from `/etc/secrets/.env`.
- DB scripts: `npm run db:grid-schema | db:user-schema | db:rb-schema` (psql) and `db:grid-categories-seed | db:user-seed`.
- No test suite yet. Verify with lint + build, and curl the API (`GET /grid`, `GET /battlers`, `POST /grid`).

## Server conventions
- Imports use the `#` alias from `server/package.json` (`#db/client`, `#api/grid`, `#middleware/...`); `.js` is implied.
- Express 5 forwards async errors to the error handler in `app.js`; use `next(err)` if you catch.
- Errors are sent as plain text, successes as JSON. Never return password hashes — user queries select `id, username` only.

## How categories work
- `categories` table rows have `category_type` + `target_id`/`parameter`.
- `generateSql` in `server/db/queries/grid-categories.js` maps each `category_type` to a SQL condition on battler `b`. **To add a category type, add an entry there** and seed rows via `db/grid-categories-seed.js`.
- `GET /grid` picks random row/col categories and rerolls until every cell has a valid battler (`isGridSolvable`). `POST /grid` checks one guess (`checkGuess`).

## Current state / known gaps
- Grid is **2x2** (`GRID_SIZE` in `server/api/grid.js`); target is a 3x3 daily grid shared by all players.
- Grids are generated per request, not saved per day (`saveGrid` exists but is unused).
- `users.username` has no UNIQUE constraint.
- A guess is consumed even if the request to `POST /grid` fails.
- "Rules" link in `Grid.jsx` has no target; score summary's "Your guesses"/"Solutions" sections are empty.
- Planned: rules modal, play history per user, persisting finished games.
