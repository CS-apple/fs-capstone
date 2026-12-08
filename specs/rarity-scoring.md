# Spec: Rarity Scoring (Phase 5)

**Status:** Done ·  **Date:** 2026-12-07 · **Area:** one read-only endpoint (`server/`) + score display (`grid/`)
**Depends on:** [`guess-recording.md`](guess-recording.md) (Phase 4a, `grid_guesses`),
[`score-summary.md`](score-summary.md) (Phase 4b, where the score is shown).

## 1. Summary
The placeholder score (+25 per correct cell) is replaced by a **rarity score**, the
same formula as the original Immaculate Grid:

- Each correct cell scores the **percentage of that cell's recorded correct answers
  that named the same battler**.
- Each wrong or blank cell scores **100**.
- The rarity score is the sum over all 9 cells. **Lower is better**: 0 is a perfect,
  very rare board; 900 is an empty one.

Scores are provisional while today's grid is live, since other players are still
answering, and final once the UTC day rolls over. The correct count (`7/9`) stays the
main result; rarity sits beside it.

## 2. Scope
**In scope**
- The formula and how the client works it out (section 3).
- Locking a grid's distribution at rollover (section 3.3, already implemented).
- `GET /grid/:id/rarity`: answer counts per cell (section 4).
- Showing the rarity score in the summary and the share text (section 5).
- Rules modal wording (section 5.3).

**Out of scope**
- Anonymous player identity and one count per player. Counts stay per guess
  (section 3.2).
- Games played today, average score, leaderboards, rarity history in stats.
- Storing a player's rarity score on the server or in `localStorage`. It is always
  worked out from current counts.
- Stopping players from seeing answers before finishing. Same accepted limitation as
  [`score-summary.md`](score-summary.md) §6.4.

## 3. Formula

### 3.1 Per cell and total
For a cell keyed `"rowCategoryId,colCategoryId"` (the key `scoredCells` and
`grid_guesses` already use):

```
cell score = 100 × (recorded guesses of this battler in this cell)
                 / (all recorded guesses in this cell)        if the cell is correct
cell score = 100                                              if wrong or blank

rarity score = round(sum of the 9 cell scores)
```

- Keep cell scores unrounded while summing, then round the total to a whole number.
- A correct cell whose battler has no recorded rows (the insert failed, or the game
  was finished on a past grid, section 3.3) scores **100**, the same as a cell with
  no data.
- The player's own correct guess is normally in the counts, so an early player with
  a unique answer scores 100 for that cell until others answer it too. That's the
  same as Immaculate Grid early in the day.

### 3.2 What counts
- Every row in `grid_guesses` counts. That table only holds correct guesses made
  during play (`scored === true`), so practice guesses are already excluded and there
  is nothing to filter.
- Counts are per guess, not per player. During play a player records at most one
  correct guess per cell, because only wrong cells can be retried. Replaying in a
  private window, or after clearing storage, can add more. That's accepted until
  player identity exists.

### 3.3 Locking at rollover
`POST /grid` only records a guess when the grid is today's (`grid.date === utcToday()`
in [`server/api/grid.js`](../server/api/grid.js)). A tab left open past midnight UTC
still gets its guesses checked, but they no longer change yesterday's distribution.
So:
- **Today's grid:** counts can still change. The score is provisional.
- **A past grid:** counts are fixed. The score is final.

No snapshot table or scheduled job is needed. The score is worked out on request from
`grid_guesses`, which stops changing at rollover.

## 4. `GET /grid/:id/rarity`
Returns how many correct, scored answers each battler got in each cell. The client
works out the score, because only the client knows the player's board (`scoredCells`
lives in `localStorage`).

```json
{
  "final": false,
  "cells": {
    "12,40": { "total": 142, "counts": { "pjr324fzi": 64, "xyz987abc": 54, "abc123xyz": 24 } },
    "12,41": { "total": 0, "counts": {} }
  }
}
```

- `final`: `true` when `grid.date` is before today (UTC).
- `cells`: all 9 keys, in the grid's row and column order. `total` is the sum of
  `counts`. A cell with no rows has `total: 0` and `counts: {}`.
- Validation and errors are the same as `GET /grid/:id/stats`: 404 for a non-integer
  or out-of-range id, a missing grid, or a grid dated after today. Plain text.
- Query: `answerCountsByCell(gridId)` in
  [`server/db/queries/grid-guesses.js`](../server/db/queries/grid-guesses.js), next to
  `mostPopularByCell`. One `GROUP BY row_category_id, col_category_id, battler_id`
  over the existing `grid_guesses_cell_idx` index.
- It's a separate route, not part of `/stats`, because `/stats` runs 9 answer-list
  queries the score doesn't need.

## 5. Display

### 5.1 Result view
In [`ScoreSummary.jsx`](../grid/src/scoreSummary/ScoreSummary.jsx), the result view
fetches `/rarity` each time it opens, then calls
`rarityScore(grid, scoredCells, data)`. Under the correct count,
[`Score.jsx`](../grid/src/scoreSummary/Score.jsx) shows:

- **Today's grid:** "Rarity: 247", with "Lower is rarer. Updates as others play
  today."
- **A past grid:** "Rarity: 247", with "Lower is rarer. Final."
- **While loading:** "Rarity: …". **If the fetch fails:** "Rarity unavailable".
  The rest of the summary still works.

The `+25` placeholder is removed: `POINTS_CORRECT` and `score` go out of
`GameContext.jsx`, and `Score.jsx` takes the rarity result as a prop.

### 5.2 Share text
In [`shareText.js`](../grid/src/scoreSummary/shareText.js), `buildShareText` takes an
optional rarity value and adds a line after `Score:`:

```
RBL Immaculate Grid 12/05/26
Score: 7/9
Rarity: 247
🟩🟥🟩
⬜🟩🟩
🟩🟩🟥
Play at: <game link>
```

- `Score: 7/9` stays as it is. Rarity gets its own labeled line, because "247" alone
  would read as a high score rather than a rare board.
- If rarity hasn't loaded or failed, the `Rarity:` line is left out.
- The shared value is whatever was showing when the player copied. It isn't updated
  afterwards.

### 5.3 Rules modal
In [`RulesModal.jsx`](../grid/src/grid/RulesModal.jsx), add one short paragraph: each
correct answer scores the percent of players who gave the same answer, each wrong or
blank cell scores 100, lower is better, and today's score can change until the next
grid.

## 6. Files
- **Done:** `server/api/grid.js`, where `POST /grid` records only on today's grid
  (section 3.3).
- **Edit:** `server/db/queries/grid-guesses.js` (`answerCountsByCell`) and
  `server/api/grid.js` (`GET /:id/rarity`).
- **Edit:** `grid/src/api/grid_api.js` (`getGridRarity(gridId)`, same shape as
  `getGridStats`).
- **New:** `grid/src/scoreSummary/rarity.js`, a pure
  `rarityScore(grid, scoredCells, data)` that returns a whole number.
- **Edit:** `GameContext.jsx` (drop the placeholder score), `ScoreSummary.jsx`,
  `Score.jsx`, `shareText.js`, `CopyResults.jsx`, `RulesModal.jsx`.
- **Docs:** `CLAUDE.md` (scoring line, `GET /grid/:id/rarity` in the curl list),
  `PROJECT_CONTEXT.md` progress log, `specs/roadmap.md` status.

## 7. Acceptance criteria
- [x] A correct, scored guess on today's grid adds a row. The same guess on a past
      grid returns `{ correct: true }` and adds no row.
- [x] `curl /grid/<id>/rarity` returns all 9 cells, with each `total` equal to the
      sum of its `counts`. Empty cells are `{ total: 0, counts: {} }`.
- [x] `final` is `false` for today's grid and `true` for a past one.
- [x] A bad id or a future-dated grid returns 404.
- [x] `rarityScore` against a hand-worked example: 7 correct cells at known
      percentages plus 2 wrong cells gives the hand-computed total. All blank gives
      900. A correct cell with no matching count scores 100.
- [x] The result view shows the rarity score with the provisional or final note, and
      "Rarity unavailable" when the API is down.
- [x] Practice guesses after END don't change the rarity counts or the score.
- [x] Share text matches section 5.2, and the `Rarity:` line is left out when rarity
      is unavailable.
- [x] No `+25` scoring is left in the UI.
- [x] `npm run lint` and `npm run build` pass in `grid/`.
- [x] Browser verification: layout and clipboard on desktop; multiple guesses in one
      cell recorded and scored correctly.

Checked in a rolled-back transaction, jsdom, and a real browser.

## 8. Open questions
None.

## 9. Decisions (2026-12-07)
- **Small samples:** the score shows from the first answer, with no minimum number
  of answers, as in Immaculate Grid. The "Updates as others play today" note covers
  the early noise.
- **Share wording:** `Rarity: 247` gets its own line under `Score: 7/9` (section 5.2).
- **Formula:** percentage share, as in Immaculate Grid. It replaces the standard
  deviation idea in the roadmap, because it's simpler to build and to explain to
  players.
- **Locking:** by not recording guesses on past grids, instead of a snapshot table or
  a midnight job.
- **Where the score is worked out:** on the client, from per-cell counts, because only
  the client has the player's board.
- **Identity:** counts per guess for now.
