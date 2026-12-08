# Project Context and Polish Log

This document is the shared working record for polishing the Roast Battle League
Grid project. Keep it current as the product direction, implementation, and
validation status change.

## Project at a glance

**Roast Battle League Grid** is a web trivia game inspired by Immaculate Grid.
For each cell, a player chooses a Roast Battle League battler who satisfies
both its row and column category.

This began as a bootcamp capstone project built by the author. The intended
handoff is to Roast Battle League (RBL) for integration into
[rblhq.com](https://rblhq.com/) as a daily trivia game that encourages users to
return to the site.

The repository currently has three main areas:

- `grid/` — React 19 and Vite frontend, using React Router and Tailwind CSS.
- `server/` — Node.js and Express API, with PostgreSQL queries and schema.
- `supabase/` — SQL files related to Supabase and database setup.

The root `package.json` includes the Supabase JavaScript client. The frontend
and server have their own package manifests and scripts.

## Current implementation snapshot

The frontend has routes for the home page, grid, account, registration, and
login. Its game context loads a grid and battler list, manages cell selections and guesses; the score summary works out a rarity score. The search modal filters battlers by name.
The API has endpoints for grids, battlers, and users; the user endpoints
include registration, login, and a current-user route.

The server generates category combinations and checks that the grid is
solvable, then stores it as the shared 3x3 grid for the UTC day (`daily_grids`);
every request that day gets the stored grid.

This is an initial code-reading snapshot, not a claim that every flow has been run or verified. Update it after implementation or testing changes.

## Intended production handoff

RBL will connect the game to its live database and handle authentication through
its existing user-account platform. The project should integrate with those
systems rather than create replacements for RBL's production database or
authentication. The current authentication implementation is for local testing;
RBL will own production API and authentication integration. This is an informal
collaboration with RBL, and the project is also intended as a portfolio piece.
Keep the integration boundary in mind while developing, without assuming
production ownership or post-launch maintenance.

Assume RBL's existing source database schema remains substantially like the
local database used for development, while its data may be refreshed. New
application-specific tables can be added for game features. The local
PostgreSQL database is available for schema and data inspection; connection
credentials should not be recorded in this document.

### Handover checklist

- [ ] Replace the placeholder `GAME_URL` in the share text (marked `// HANDOVER:`
  in `grid/src/scoreSummary/CopyResults.jsx`) with the deployed game URL.
- [ ] Tell RBL that answers can be reached before finishing (stats endpoint,
  unlimited practice checks). Enforcing it needs RBL accounts
  (`specs/score-summary.md` §6.4).

## Product direction

### Intended direction

- Make the playable game a 3x3 grid with enough categories to support valid
  grid generation.
- Do not repeat a `category_type` across the six row and column headers.
- Generate a daily puzzle so all users see the same board for that day.
- Store each generated daily grid in a dedicated database table with a stable
  unique ID, and have the game load the puzzle for the current UTC day.
- Retain past daily grids; offering previous puzzles is a possible future
  feature, not a launch requirement.
- Save board state and guesses in local storage.
- Score guesses by comparing correct answers against the distribution of
  correct guesses. Incorrect guesses do not contribute to that distribution.
- Finalize and lock scores when the next daily grid is generated. Formula
  (percentage share, lower is better): `specs/rarity-scoring.md`.
- Provide a rules modal that players can open at the beginning of the game.
- At game completion, show a score summary modal with the user's guesses,
  score, and potential solutions.
- Offer users the option to log in through RBL's existing account system to
  save grid results to their profile.
- Offer social-media and email sharing options for scores.

### Current implementation

- The game is themed around Roast Battle League battlers.
- A cell answer is checked against its row and column categories.
- The frontend includes battler search, account-related pages, and a score
  summary component.

### Details to clarify in the forthcoming spec

- ~~The exact scoring curve/formula and guess limit/game-over behavior.~~ Resolved:
  `specs/rarity-scoring.md` and `specs/local-game-state.md`.
- ~~How daily generation at UTC midnight is scheduled, made idempotent, and
  recovered if generation fails.~~ Resolved 2026-12-05: generated on the first
  request of each UTC day (no cron), protected by a unique date; a failed attempt
  saves nothing and the next request retries. See `specs/daily-grid.md` §4.3.
- Whether the active category pool has enough distinct, viable types to support
  six unique header types and solvable intersections.
- The specific RBL API and production integration/deployment contracts.
- Which results are stored locally versus saved to the user's RBL profile.
- Exact rules, potential-solution presentation, and share formats/channels.
- UI, accessibility, mobile, and performance requirements for release.
- How category data refreshes are validated against the assumed source schema.

## Decision log

| Date | Decision | Status | Notes |
| --- | --- | --- | --- |
| 2026-11-17 | Use this file as the ongoing context, decisions, and progress record. | Adopted | Update it as work proceeds. |
| 2026-11-17 | Target a shared daily 3x3 RBL trivia grid. | Intended direction | Supersedes the current 2x2 implementation; detailed behavior will be specified later. |
| 2026-11-17 | Do not repeat a category_type across all six grid headers. | Intended direction | The generator must also preserve solvability and have enough distinct active types available. |
| 2026-11-17 | Integrate with RBL's live database and existing user accounts for production. | Handoff direction | RBL owns those production integrations; do not assume this project replaces them. |
| 2026-11-18 | Keep the source database schema stable; add separate application tables as needed. | Working assumption | Source data may be updated; verify the assumption against the local DB and RBL before launch. |
| 2026-11-18 | Persist each daily grid with a stable ID and retain prior grids. | Intended direction | Load today's stored grid; replaying previous grids may be considered later. |
| 2026-11-18 | Base rarity scoring on the distribution of correct guesses; exclude incorrect guesses. | Intended direction | Finalize and lock the score when the next daily grid is generated; formula remains open. |
| 2026-11-18 | Treat local authentication as testing-only; RBL owns production API/auth integration. | Handoff direction | The collaboration is informal, and this is also a portfolio project. |
| 2026-12-05 | Store one grid per UTC day in `daily_grids`, generated on the first request, with category snapshots and resolved thresholds. | Adopted | Spec: `specs/daily-grid.md` §4.3. No midnight cron job: Render's free tier sleeps, and it's one less task for RBL; first visitor each day waits ~1s. |
| 2026-12-05 | No random practice boards; extra play will come from replaying past daily grids. | Adopted | Replaces the design doc's practice-board line. |
| 2026-12-05 | Share cards are labeled by date ("RBL Grid mm/dd/yy"), not by a grid number. | Adopted | `grid_date` is unique and in order; the serial `id` stays internal. |
| 2026-12-05 | Curated holiday/theme boards are a possible extension. | Idea | Insert a hand-picked `daily_grids` row ahead of its date. |
| 2026-12-05 | A streak day is a finished grid (out of guesses or Give up), counted on the server's grid date. | Adopted | Spec: `specs/local-game-state.md` §5. |
| 2026-12-05 | Wrong cells can be guessed again (each retry spends a guess); correct cells lock. Game ends at 0 guesses or Give up. | Adopted | A solved board needs all 9 guesses, so it isn't a separate end. A battler already tried wrong in a cell can't be guessed there again (no guess spent). Spec: `specs/local-game-state.md` §4.3. |
| 2026-12-05 | No penalty for wrong guesses; placeholder score is +25 per correct cell until scoring is rewritten (Phase 5). | Adopted | Replaces the earlier −10 per wrong guess. |
| 2026-12-05 | At END the board is captured (`scoredCells`) and scored; the player can then keep guessing for practice without limit. | Adopted | Practice guesses are logged `scored: false`, never change score, stats, the share or rarity. Correct practice cells show grey with a white outline and glow. |
| 2026-12-05 | The score summary opens at END, shows the captured board (correct/wrong/blank), offers share, Keep guessing and a today's stats view. | Adopted | Spec: `specs/score-summary.md`. Answers are shown openly after END. Server-recorded daily stats wait for Phase 5. |
| 2026-12-05 | Phase 3 records stats only; Phase 4's score summary shows them. Rules modal auto-opens on first visit only. | Adopted | Keeps Phase 3 to persistence. |
| 2026-12-07 | The share link is a placeholder until the deployed URL is known. | Adopted | On the handover checklist. |
| 2026-12-07 | Results and today's stats aren't viewable before finishing; this is gated in the UI only. | Adopted | Server enforcement needs player identity. Spec: `specs/score-summary.md` §6.4. |
| 2026-12-07 | The score is a rarity score: percent of a cell's recorded answers naming the same battler, 100 for wrong or blank, lower is better. | Adopted | Replaces the +25 placeholder. Spec: `specs/rarity-scoring.md`. |

Add decisions here when they are made. Record the reasoning and any
consequences that affect implementation.

## Progress log

### 2026-11-17 — Initial project review

- Reviewed the repository layout and representative frontend, API, and database
  files.
- Identified the discrepancy between the runtime 2x2 grid and the roadmap's
  3x3 daily-grid design; the intended product direction is now 3x3 daily.
- No implementation changes or automated validation were performed as part of
  this initial review.

### 2026-11-17 — Product and handoff direction

- Recorded that this project began as a bootcamp capstone and is intended to be
  handed off to RBL for launch on rblhq.com to encourage recurring visits.
- Recorded RBL's responsibility for connecting the live database and existing
  account/authentication platform.
- Captured the intended daily 3x3 game, local game-state persistence, revised
  scoring, rules and score-summary modals, profile saving, and score sharing.
- Exact requirements and integration details are pending a forthcoming spec.

### 2026-11-17 — Category diversity requirement

- Recorded the intended rule that all six row and column headers in a 3x3 grid
  have distinct `category_type` values.
- The category pool must contain enough viable types, and generated grids must
  still have valid answers at every intersection.

### 2026-11-18 — Database, daily puzzle, scoring, and handoff assumptions

- Recorded the assumption that the existing source schema remains similar to
  the local database while its data can be refreshed; game-specific tables may
  be added.
- Recorded that daily grids are stored by UTC day with stable IDs and that
  prior grids should be retained for possible future replay.
- Recorded that rarity scores use correct-guess distributions, exclude
  incorrect guesses, and are finalized/locked at the next grid generation.
- Clarified that current auth is for testing and RBL owns production API/auth
  integration; this is also an informal collaboration and portfolio project.

### 2026-11-30 — Rules modal spec

- Added `specs/rules-modal.md` (frontend-only rules modal; first of a set of
  small per-feature specs in `specs/`). No code changes yet.

### 2026-11-30 — Category revamp specs and top-8 fix

- Fixed `current_top_8` in `server/db/queries/grid-categories.js`: it filtered on
  a nonexistent `v.rank` column (SQL error, category never usable); now uses
  `v.in_season_rank`. Verified with psql (9 battlers match).
- Added `specs/category-thresholds.md` (percentile-based thresholds; current
  fixed thresholds sit above the 95th percentile) and
  `specs/categories-expansion.md` (8 new types with measured coverage; judge,
  badge and ranking tables are empty locally). No other code changes.

### 2026-12-04 — 3x3 grid (phase 1)

- `GRID_SIZE` 2→3 in `server/api/grid.js`; `STARTING_GUESSES` 4→9 in
  `GameContext.jsx`; `GridBoard.jsx` column count now follows the grid instead of
  a hardcoded `grid-cols-4`. Rules modal text follows automatically.
- Verified: lint and build pass; 10 `GET /grid` calls all returned 3x3 with six
  distinct category types, ~3 rerolls on average.
- Board layout fix: row headers get their own column, header text wraps instead
  of truncating, playable cells stay square, board widened; removed global
  `article` rules in `grid.css` that overrode Tailwind. Needs a browser check.
- Added `specs/roadmap.md`: gap analysis and phased plan; one spec per phase.

### 2026-12-05 — Daily grid spec (phase 2)

- Added `specs/daily-grid.md` and reviewed it: lazy per-day generation, category
  snapshots with saved thresholds, `gridId` on guesses, no practice mode, date-based
  share header. No code changes yet.

### 2026-12-05 — Daily grid implemented (phase 2)

- New `daily_grids` table (`server/db/daily-grids-migration.sql`,
  `npm run db:daily-grids-migration`) replaces the unused `grids` table; queries in
  `server/db/queries/daily-grids.js`.
- `GET /grid` returns today's stored grid, generating it on the first request of
  the UTC day (one in-flight generation per process plus `ON CONFLICT`); 503 if it
  can't. `POST /grid` takes `gridId` and checks against the stored category snapshots.
- Removed `thresholdCache` and `saveGrid`; thresholds are memoized only within one
  generation run. `threshold-report.js` uses `snapshotCategory`.
- Frontend: `getTodaysGrid`, `gridId` sent with guesses, "Today's grid isn't
  available" message when loading fails.
- Verified on the local DB: migration; 10 concurrent first requests → one row, one
  generation, same id; same grid after restart; stored threshold survives a
  percentile change; 404/400 error cases; date shift creates a new grid and keeps the
  old one; 503 when the table is unreachable; threshold report; `grid` lint + build.
  Browser-tested: full game plays.

### 2026-12-05 — Local game state spec (phase 3)

- Added `specs/local-game-state.md`: one `rbl_immaculate_grid_v1` key, restore by
  grid id, stats (finished-grid streaks), first-visit rules modal. Wrong cells become
  retryable (each retry spends a guess); the game also ends when all 9 cells are
  correct. Saved data keeps a full guess list. No code changes.

### 2026-12-05 — Local game state (phase 3) implemented; score summary spec (phase 4)

- Added `grid/src/GameContext/useGridGameState.js` (localStorage, stats, rules seen)
  and wired it into `GameContext`, `GridCell`, `Grid`, `RulesModal`, `RemainingGuesses`.
- Changed course from the phase 3 spec draft: no wrong-guess penalty, no solved-board
  end, and post-game practice guesses with a captured scored board.
- Added `specs/score-summary.md`. No phase 4 code yet.
- Verified: `grid` lint + build. Browser-tested 10 of 12 §9 checks (all passed);
  streaks and bad saved data remain (steps in `local-game-state.md` §9.1).
  Streaks tested and passed, 
  bad saved data tested and passed
   Nothing
  committed yet.

### 2026-12-07 — Guess recording (phase 4a) implemented

- New `grid_guesses` table (`server/db/grid-guesses-migration.sql`,
  `npm run db:grid-guesses-migration`; also in `grid-game.sql`), `recordGuess` in
  `server/db/queries/grid-guesses.js`.
- `POST /grid` accepts `scored` and records correct guesses only when `scored === true`;
  a failed insert is logged and the player still gets `{ correct }`. Category ids are
  taken from the grid's snapshots. Client sends `scored: gameState === "PLAY"`.
- Verified on the local DB: migration runs twice cleanly; a correct `scored: true` guess adds one
  row; no row for wrong, unknown battler, or `scored` false/missing/`"yes"`/`"true"`;
  renamed table → `{ correct: true }` plus a logged error; deleting the grid
  cascades (in a rolled-back transaction); `grid` lint + build. Browser-verified: correct guesses
  during play recorded; practice guesses after END not recorded. Test rows removed.

### 2026-12-07 — Score summary spec (phase 4b) finalized

- `specs/score-summary.md` marked Ready: placeholder share link, early-access
  limitation recorded, stats endpoint to refuse future-dated grids. No code changes.

### 2026-12-07 — Score summary and share (phase 4b) implemented

- Summary opens at END with the captured board, correct count, score, personal stats,
  **Copy results**, **Keep guessing** and a today's stats view (`grid/src/scoreSummary/`,
  `grid/src/dates.js`). Rules text updated to match.
- New `GET /grid/:id/stats` (possible and most popular answers per cell).
- Verified: `grid` lint + build; endpoint returns 9 cells, 404 for bad and future-dated
  ids; answers agree with `checkGuess`; most popular percent and name tie-break
  (rolled-back transaction); UI behavior in jsdom against the local API.
- Not yet verified: real clipboard, and layout on desktop and mobile.

### 2026-12-07 — Rarity scoring (phase 5) implemented and verified

- New `GET /grid/:id/rarity` (answer counts per cell, `final` for past grids);
  `POST /grid` records only on today's grid.
- Summary and share text show the rarity score (`grid/src/scoreSummary/rarity.js`);
  the +25 placeholder is gone and the rules and game-over text match.
- Verified: `grid` lint + build; endpoint and recording rules (rolled-back
  transaction); formula and share text against hand-worked values; summary states
  in jsdom against the local API; real browser layout, clipboard, and multiple
  guesses per cell with correct recording and scoring updates.
- Not yet verified: real browser layout and clipboard.

Add dated entries for meaningful changes and checks. Note the files or
components affected, what was verified, and any remaining caveats.

## Working checklist

- [x] Define the 3x3 daily-puzzle generation and publishing behavior.
- [ ] Inspect local source schema and category data; validate the schema
  assumption with RBL before production.
- [ ] Map the intended player flow from landing page through game completion.
- [ ] Define the exact scoring curve, guess limits, and potential-solution
  behavior.
- [ ] Define local persistence and the RBL profile-save flow.
- [ ] Confirm RBL production API, authentication, and deployment integration
  requirements.
- [ ] Polish responsive layout, visual consistency, and accessibility.
- [ ] Define and implement score-sharing options.
- [ ] Add or update focused tests for agreed behavior.
- [ ] Run the relevant frontend and server checks and record their results.

## Useful starting points

- Frontend routes: [`grid/src/App.jsx`](grid/src/App.jsx)
- Game state: [`grid/src/GameContext/GameContext.jsx`](grid/src/GameContext/GameContext.jsx)
- Grid UI: [`grid/src/grid/Grid.jsx`](grid/src/grid/Grid.jsx) and
  [`grid/src/grid/GridBoard.jsx`](grid/src/grid/GridBoard.jsx)
- Frontend API calls: [`grid/src/api/grid_api.js`](grid/src/api/grid_api.js)
- Express app: [`server/app.js`](server/app.js)
- Grid generation and validation: [`server/api/grid.js`](server/api/grid.js)
- Game database schema: [`server/db/grid-game.sql`](server/db/grid-game.sql)
- Existing design roadmap: [`grid/guides/rbl_immaculate_grid_game_implementation_roadmap.md`](grid/guides/rbl_immaculate_grid_game_implementation_roadmap.md)
