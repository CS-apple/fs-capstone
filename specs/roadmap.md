# Roadmap: Design Spec → Implementation

**Status:** Active · **Created:** 2026-12-04 · **Source:** gap analysis of
[`grid/guides/2026-10-10-immaculate-grid-game-design.md`](../grid/guides/2026-10-10-immaculate-grid-game-design.md)
(same content as [`server/GRIDSPEC.md`](../server/GRIDSPEC.md)) against
[`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md) and the code.

## How we work through this

- Each phase (and any sizeable sub-requirement) gets its own spec in `specs/`
  **before** implementation, following the format of
  [`rules-modal.md`](rules-modal.md): summary, scope, behavior, files, acceptance
  criteria, open questions.
- Start each phase in a fresh context window: read this roadmap, the phase's spec,
  `CLAUDE.md` and `PROJECT_CONTEXT.md`, then implement.
- When a phase lands: tick its acceptance criteria, add a dated entry to the
  `PROJECT_CONTEXT.md` progress log, and update the status column below.
- The codebase is **JavaScript** (`.js`/`.jsx`). The design doc's TypeScript paths,
  `src/components/grid/*.tsx` layout and `npm test`/`tsc` gates do not apply; adapt
  them to the existing structure.

## Phase status

| Phase | Spec | Status |
| --- | --- | --- |
| 0. Category pool audit | — | Skipped: ~51 active categories; `pickDistinctTypes()` already enforces six distinct types |
| 1. 3x3 grid, 9 guesses | (this doc) | Done 2026-12-04; browser-verified (desktop, iPad mini, iPhone 17) |
| 2. Daily puzzle | [`specs/daily-grid.md`](daily-grid.md) | Done 2026-12-05; API- and browser-verified |
| 3. Local storage + stats | [`specs/local-game-state.md`](local-game-state.md) | Spec written 2026-12-05 |
| 4. Score summary + share card | `specs/score-summary-share.md` (to write) | Not started |
| 5. Rarity scoring | `specs/rarity-scoring.md` (to write) | Needs formula discussion |

## Gap analysis

### Already in place (matches or exceeds the design)
- Row × column intersection check: `checkGuess` in
  `server/db/queries/grid-categories.js`, called by `POST /grid`.
- Solvability check: `isGridSolvable` with reroll loop in `server/api/grid.js`.
- Six distinct `category_type`s per grid (`pickDistinctTypes`). The design doc does
  not require this; PROJECT_CONTEXT does.
- Single-use rule: `isBattlerUsed` in `GameContext.jsx` (correctly placed battlers only).
- Search modal, rules modal (`RulesModal.jsx`, text driven by constants), score summary shell.
- Category engine is broader than the design doc's six types (percentile thresholds,
  season and lifetime stats, locations, rankings). Validation stays **server-side**;
  the design doc's client-side `gridValidation.ts` is not needed.

### Missing or different
| Area | Design doc | Current | Plan |
| --- | --- | --- | --- |
| Grid size | 3x3 | 3x3 (was 2x2) | Phase 1 ✅ |
| Guesses | 9 | 9 (was 4) | Phase 1 ✅ |
| Daily grid | Same board per day, deterministic from date | Stored per UTC day in `daily_grids` | Phase 2 ✅ |
| Practice boards | Random practice grids | Every grid is random today | Dropped (2026-12-05): replaying past daily grids later instead |
| Persistence | `localStorage` key `rbl_immaculate_grid_v1` | None (refresh loses game) | Phase 3 |
| Stats | Played, completed, streaks, correct cells | None | Phase 3 |
| Game over | When guesses = 0 or all cells filled | Guesses = 0 or "Give up?" | Phase 3: wrong cells become retryable; board is scored at END, then unscored practice guesses are allowed (`local-game-state.md` §4.3) |
| Score summary | Score + share | Score only; "Your guesses"/"Solutions" empty | Phase 4 |
| Share | Emoji scorecard to clipboard | None | Phase 4; social/email deferred |
| Scoring | Correct count (`8/9`), rarity optional | +25 / −10 points | Phase 5 (rarity); share card shows correct count until then |
| Search results | Headshot + W–L record, debounced | Name filter, 5 results | Small polish item, can join Phase 4 |
| Auth / profile save | Not required | Local auth for testing | Out of scope: RBL adapts it to their existing accounts at handoff |

## Phase 1: 3x3 grid (done)

- `GRID_SIZE` 2 → 3 in `server/api/grid.js`; `STARTING_GUESSES` 4 → 9 in `GameContext.jsx`.
- `GridBoard.jsx`: row headers in their own column, column headers grow to fit
  their text, playable cells stay square, board widened to `max-w-3xl`. Removed the
  global `article` grid rules in `grid.css` that overrode Tailwind's gap.
- Verified: lint, build, 10× `GET /grid` all 3x3 with six types (~3 rerolls each).
- Follow-up polish: removed nested background cards (flat layout), removed the
  60% body width and global button rule, mobile padding reduced, rem-based small
  text, larger "Guesses remaining" counter.
- Verified in browser at desktop, iPad mini (744px) and iPhone 17 (402px).

## Phase 2: Daily puzzle (spec: `specs/daily-grid.md`)

Requirements to cover:
- `daily_grids` table: stable id, `grid_date` (UTC, unique), row and column
  category ids, and the **resolved thresholds** for percentile categories (replaces
  the in-memory `thresholdCache` in `grid-categories.js`).
- `GET /grid` returns today's stored grid; creates it on first request if missing.
  Must be safe under concurrent first requests (unique constraint + `ON CONFLICT`).
- `POST /grid` validates against the stored grid's thresholds, not today's recomputed ones.
- Response includes the grid id and date, so the client can key local storage to them.
- Decide: generate lazily on first request vs. a scheduled job at UTC midnight;
  recovery if generation fails; whether a practice (random) mode stays.
- Retain past grids (replay is a possible future feature).

## Phase 3: Local storage and stats (spec: `specs/local-game-state.md`)

Requirements to cover:
- One `localStorage` key, `rbl_immaculate_grid_v1`, holding the active grid id,
  guesses left, cells (battler id/name/image, correct or not), completed flag and stats.
- Restore on load when the stored grid id matches today's; start fresh otherwise.
- Stats: games played, completed, total correct cells, current and max streak,
  last played date. Define exactly what counts as a streak day.
- Keep score derived from cell state (as `GameContext` does now), not stored.
- Store each guess with its grid id and cell, ready for Phase 5 to send to the server.
- First-visit auto-open of the rules modal (deferred from `rules-modal.md`).
- Likely shape: a `useGridGameState` hook (`.jsx`) used by `GameContext`.

## Phase 4: Score summary and share (spec: `specs/score-summary.md`)

Requirements to cover:
- Summary opens at END and shows the captured board (`scoredCells`): correct, wrong,
  blank. Practice guesses never appear in it or in the share.
- **Keep guessing** (unscored practice) and **See today's stats** (same modal, second view).
- Today's stats in this phase: possible answers per cell (`GET /grid/:id/answers`).
- ~~End the game when all cells are correct~~: dropped. Filling 9 cells takes all 9 guesses, so guesses = 0 already covers it (`local-game-state.md` §4.3).
- Show the stats recorded in Phase 3 (streak shows 0 after missed days).
- "Copy scorecard" emoji grid (🟩 correct, 🟥 wrong, ⬜ unused) with an "RBL Grid mm/dd/yy" header,
  score and link; clipboard API with a fallback message.
- Share: Web Share where available, Copy, Post to X. Other targets are open.

## Phase 5: Rarity scoring (formula discussion first)

Agreed direction (2026-12-04):
- Record every guess per grid cell in a server table; only correct guesses count
  toward the distribution.
- A correct guess scores by how far it sits from the middle of that cell's
  distribution (rarer answer → more points), e.g. using the standard deviation.
- Scores are provisional during the day and **finalized when the grid rolls over**.
- The client keeps the guess (guess id, grid, cell) in local storage; the point value
  is calculated server-side and shown when available.
- Practice guesses (`scored: false`) never count toward the distribution.
- The rest of today's stats (games, average score, most popular, accuracy, score
  distribution) build on the same server-side guess table (`score-summary.md` §6.2).
- To define in the spec: exact formula, small-sample behavior early in the day,
  anonymous user identity for counting guesses, what the client shows before finalization.

## Out of scope for this roadmap
- RBL account integration and saving results to profiles (RBL handoff).
- Production deployment contracts with RBL.
