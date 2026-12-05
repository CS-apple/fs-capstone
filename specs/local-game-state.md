# Spec: Local Game State and Stats (Phase 3)

**Status:** Draft · **Date:** 2026-12-05 · **Area:** frontend only (`grid/`)

## 1. Summary
Today a refresh throws away the player's game: `cellState`, `guesses` and
`gameState` live only in memory in
[`GameContext.jsx`](../grid/src/GameContext/GameContext.jsx). With this phase:
- refreshing or coming back later the same day restores today's game,
- a wrong cell can be guessed again, and the game ends when guesses run out or
  every cell is correct,
- career stats build up across days in the browser,
- the rules modal opens by itself the first time a browser loads the grid.

Everything is stored in one `localStorage` key. There are no server changes.

## 2. Scope
**In scope**
- One storage key, `rbl_immaculate_grid_v1`, with a versioned shape (section 3).
- Restoring today's game on load, and starting fresh when the grid changes.
- Recording stats: played, completed, correct cells, current and max streak.
- Auto-opening the rules modal on the first visit (deferred from
  [`rules-modal.md`](rules-modal.md) §2 and §9).
- A `useGridGameState` hook that owns reading and writing storage.
- Unlocking wrong cells so they can be guessed again, and ending the game when
  every cell is correct (section 4.3). This changes the storage shape, so it lands
  in this phase.

**Out of scope**
- Showing stats anywhere. Phase 4's score summary displays them.
- Sending guesses to the server, guess ids, and rarity points (Phase 5).
- Syncing across devices or to a user account (RBL handoff).
- Replaying past grids.

## 3. Storage shape
Key: `rbl_immaculate_grid_v1`. Value: JSON.

```json
{
  "version": 1,
  "rulesSeen": true,
  "game": {
    "gridId": 7,
    "gridDate": "2026-12-05",
    "guessesRemaining": 6,
    "completed": false,
    "cells": {
      "12,40": {
        "battler": { "id": 3, "name": "Kyle Adams", "image_url": "https://…" },
        "correct": true
      }
    },
    "guesses": [
      { "cell": "12,40", "battlerId": 9, "correct": false, "guessedAt": "2026-12-05T14:02:40.000Z" },
      { "cell": "12,40", "battlerId": 3, "correct": true,  "guessedAt": "2026-12-05T14:03:11.000Z" }
    ]
  },
  "stats": {
    "gamesPlayed": 12,
    "gamesCompleted": 10,
    "totalCorrectCells": 61,
    "currentStreak": 4,
    "maxStreak": 7,
    "lastCompletedDate": "2026-12-05"
  }
}
```

- `game` is `null` until the player does something on a grid.
- `gridId` and `gridDate` come from the `GET /grid` response (`id`, `date`). `date`
  is the server's UTC day. Use it for "today" and for all streak math, never the
  device clock.
- `cells` is what the board shows: the **latest** guess per cell, keyed
  `"rowId,colId"` like `cellState`. `battler` holds only the fields the board renders
  (`id`, `name`, `image_url`), not the full battler row.
- `guesses` is every submitted guess in order, including wrong guesses later
  replaced by a retry. Phase 5 sends these to the server and can add a guess id to
  each one.
- `guessesRemaining` is stored for simplicity. It must equal
  `9 - guesses.length`. On restore, if they disagree, trust `guesses`.
- **Score is not stored.** It is derived (section 4.4).
- Changes to the design doc's schema
  ([§3.1](../grid/guides/2026-10-10-immaculate-grid-game-design.md)): cells are keyed
  by category ids instead of `"0-0"`, `score` is dropped, `rulesSeen` and
  a `guesses` list is added, and `lastPlayedDate` becomes `lastCompletedDate` to match
  the streak rule.

## 4. Behavior

### 4.1 Load and restore
1. `initialize()` fetches the grid as it does now.
2. Read the stored value (section 4.5 covers bad data).
3. If `game.gridId === grid.id`, restore it:
   - `cellState` ← `game.cells` (as `{ correct, battler }`),
   - the guess list ← `game.guesses`,
   - `guesses` ← `game.guessesRemaining`,
   - `gameState` ← `"END"` if `game.completed`, else `"PLAY"`.
4. Otherwise start fresh (9 guesses, empty cells, `PLAY`) and keep `stats` and
   `rulesSeen`. The old `game` is replaced on the next write.
5. Restoring does not wait for the battler list. Cells have everything they need
   to render.

A grid that was deleted and regenerated for the same date gets a new `id`, so a
stored game from the old grid is discarded. This is intended.

### 4.2 Writes
- After each recorded guess (the success path in `selectBattler`), append to
  `guesses`, set the cell to that guess and write `game`.
- When the game reaches END (out of guesses, every cell correct, or **Give up?**), set
  `game.completed = true`, update stats (section 5) and write.
- Write the whole value each time. It is small.

### 4.3 Retrying wrong cells and ending the game
Today a wrong cell locks: [`GridCell.jsx`](../grid/src/grid/GridCell.jsx) only renders
a button while the cell is empty. Change this:
- **A wrong cell stays clickable.** It still shows the wrong battler's name in red.
  Clicking it opens the search modal, and a new guess replaces it, right or wrong.
  Each retry spends a guess.
- **A correct cell locks**, as it does now.
- **The game ends** when any of these happens:
  - guesses reach 0 (the existing effect in
    [`RemainingGuesses.jsx`](../grid/src/grid/RemainingGuesses.jsx)),
  - all 9 cells are correct (new: the board is solved, so there is nothing left to guess),
  - the player presses **Give up?**.
- The single-use rule doesn't change: `isBattlerUsed` blocks only battlers placed
  **correctly**, so a battler from a wrong guess can be tried in another cell.
- **The same wrong battler can't be guessed twice in the same cell.** If the guess
  list already has a wrong guess of that battler for that cell, `selectBattler`
  rejects it with a message ("You already tried this battler here") and spends no
  guess, the same way a used battler is blocked. Check this before the request is sent.
- The rules copy in [`RulesModal.jsx`](../grid/src/grid/RulesModal.jsx) gains one line:
  "Wrong squares can be guessed again, which uses another guess." It also adds the
  solved-board end to the "game ends" line.

### 4.4 Score
Score stays derived, never stored. Derive it from the guess list, not `cellState`,
so a fixed cell keeps its earlier penalty: +25 per correct cell, −10 per wrong
**guess**, floored at 0. This matches the rules text "−10 for each wrong one" now
that a cell can take several guesses. Phase 5 replaces this formula with rarity.

### 4.5 Bad or missing storage
- No key → empty state (`rulesSeen: false`, `game: null`, zeroed stats).
- `JSON.parse` fails, or `version !== 1` → treat as empty and overwrite on the
  next write.
- `localStorage` is unavailable or throws (private mode, storage full, blocked):
  wrap reads and writes in try/catch. The game plays normally and nothing is saved.
  No alert or error message.

## 5. Stats
Updated in the hook, once per grid, using `grid.date`.

| Field | When it changes |
| --- | --- |
| `gamesPlayed` | +1 on the first recorded guess of a grid, or at END if the player gave up without guessing. |
| `gamesCompleted` | +1 when the grid reaches END. |
| `totalCorrectCells` | += cells that are correct at END. |
| `currentStreak` | At END: +1 if `lastCompletedDate` is the day before `grid.date`; otherwise 1. |
| `maxStreak` | At END: `max(maxStreak, currentStreak)`. |
| `lastCompletedDate` | At END: `grid.date`. |

- **A streak day is a finished grid.** Reaching END counts, whether by running out
  of guesses, solving the board or pressing **Give up?**. A grid opened but left unfinished does not count.
- **Once per grid:** the END update runs only when `game.completed` changes from
  false to true. Restoring a completed game must not count it again.
- **Missed days:** the stored `currentStreak` is not reset until the next
  completion. Whatever displays it (Phase 4) shows 0 when `lastCompletedDate` is
  earlier than the day before today's `grid.date`.
- Day comparisons use the `YYYY-MM-DD` strings from the server. Parse them as
  UTC (for example `Date.UTC`) when computing "the day before", so the player's
  time zone can't shift the result.

## 6. Rules modal on first visit
- When `rulesSeen` is false and the grid has loaded, `Grid.jsx` opens the rules
  modal (the existing `rulesOpen` state).
- Closing it, by any of the existing ways, sets `rulesSeen = true` and writes.
- If storage is unavailable, the modal opens on every load. This is acceptable.

## 7. Edge cases
- **Midnight passes with the tab open:** keep playing the loaded grid. Guesses
  still send that `gridId`, and the server checks them against that grid's
  snapshot. A reload loads the new grid.
- **Two tabs open:** the last write wins. Acceptable for this version.
- **Server down on load:** no grid, so nothing is restored or written. The stored
  value stays untouched until the next successful load.

## 8. Implementation shape
- **New:** `grid/src/GameContext/useGridGameState.js`. It reads storage once, and
  exposes the stored value, `saveGame(game)`, `completeGame(grid, cells)` (applies
  section 5 and writes) and `markRulesSeen()`. It has no React UI and no fetches.
- **Edit:** `GameContext.jsx`:
  - restore in `initialize()`,
  - save after a successful guess,
  - `gameOver()` calls `completeGame` once,
  - expose `rulesSeen` and `markRulesSeen` (for `Grid.jsx`).
- **Edit:** `GameContext.jsx` also keeps a `guessLog` array, derives `score` from
  it, and ends the game when all cells are correct.
- **Edit:** `GridCell.jsx`: a wrong cell renders as a button that opens the search
  modal (keeping its red name). A correct cell stays a non-button.
- **Edit:** `RulesModal.jsx`: retry and solved-board lines (section 4.3).
- **Edit:** `Grid.jsx`: auto-open the rules modal and call `markRulesSeen` on close.
- **Check:** `RemainingGuesses.jsx`. No change expected, because its effect skips
  when `gameState` is already `END`.

## 9. Acceptance criteria
- [ ] Clicking a wrong cell opens the search modal. A retry spends a guess and
      replaces the cell. A correct cell can't be clicked.
- [ ] Filling all 9 cells correctly ends the game with guesses left.
- [ ] Guessing a battler already tried wrong in that cell is blocked with a message
      and spends no guess. The same battler can still be tried in another cell.
- [ ] Score counts −10 for every wrong guess, including ones later fixed.
- [ ] After a refresh mid-game, cells, the guess list, guesses left and score are
      unchanged.
- [ ] A finished game reloads as END with the **Score Summary** button, and the
      cells can't be clicked.
- [ ] Reloading a finished game doesn't change `gamesCompleted` or the streak.
- [ ] A new grid id (another day, or `DELETE FROM daily_grids …` then reload) starts
      a fresh board and keeps the stats.
- [ ] Streaks: setting `lastCompletedDate` to yesterday in devtools and finishing
      gives `currentStreak + 1`. An older date resets it to 1. `maxStreak` follows.
- [ ] **Give up?** with no guesses counts as played and completed.
- [ ] A corrupt value (for example `"{"`) or `version: 2` doesn't crash and is
      replaced on the next write.
- [ ] With storage blocked (Safari private mode, or `localStorage.setItem` stubbed
      to throw), the game plays normally.
- [ ] The rules modal opens by itself on the first visit only.
- [ ] `npm run lint` and `npm run build` pass in `grid/`.

## 10. Open questions / notes for later phases
- Phase 4: show stats in the score summary, displaying the streak as 0 after missed
  days (section 5). "Your guesses" can list the full guess list.
- Phase 5: send each guess to the server and store the returned guess id on its
  entry in `guesses`. It will also need an anonymous player id, and storing that id under the
  same key is the natural place.
