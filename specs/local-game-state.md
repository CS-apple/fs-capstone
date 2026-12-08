# Spec: Local Game State and Stats (Phase 3)

**Status:** Implemented, browser testing in progress (2 checks left) · **Date:** 2026-12-05 · **Area:** frontend only (`grid/`)

## 1. Summary
Today a refresh throws away the player's game: `cellState`, `guesses` and
`gameState` live only in memory in
[`GameContext.jsx`](../grid/src/GameContext/GameContext.jsx). With this phase:
- refreshing or coming back later the same day restores today's game,
- a wrong cell can be guessed again, and after the game ends the player can keep
  guessing for practice without changing the score,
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
- Unlocking wrong cells so they can be guessed again, scoring only correct cells,
  and unscored practice guesses after END (sections 4.3, 4.4). This changes the
  storage shape, so it lands in this phase.

**Out of scope**
- Showing stats anywhere. Phase 4's score summary displays them.
- Sending guesses to the server (Phase 4a) and rarity points (Phase 5,
  [`rarity-scoring.md`](rarity-scoring.md)).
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
    "scoredCells": null,
    "cells": {
      "12,40": {
        "battler": { "id": 3, "name": "Kyle Adams", "image_url": "https://…" },
        "correct": true
      }
    },
    "guesses": [
      { "cell": "12,40", "battlerId": 9, "correct": false, "scored": true, "guessedAt": "2026-12-05T14:02:40.000Z" },
      { "cell": "12,40", "battlerId": 3, "correct": true,  "scored": true, "guessedAt": "2026-12-05T14:03:11.000Z" }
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
- `scoredCells` is `null` until END, then a copy of `cells` taken at END. Score
  and stats use it, so practice guesses after END don't change them.
- `guesses` is every submitted guess in order, including wrong guesses later
  replaced by a retry. `scored` is `false` for practice guesses made after END.
  Scored guesses are already sent with `POST /grid` (Phase 4a). No guess ids are stored.
- `guessesRemaining` is stored for simplicity. It must equal
  `9 -` the number of scored guesses. On restore, if they disagree, trust `guesses`.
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
- When the game reaches END (out of guesses or **Give up?**), copy `cells` to
  `scoredCells`, set `game.completed = true`, update stats (section 5) and write.
- Practice guesses after END are appended with `scored: false` and update `cells`
  only. `scoredCells` and stats don't change.
- Write the whole value each time. It is small.

### 4.3 Retrying wrong cells and ending the game
Today a wrong cell locks: [`GridCell.jsx`](../grid/src/grid/GridCell.jsx) only renders
a button while the cell is empty. Change this:
- **A wrong cell stays clickable.** It still shows the wrong battler's name in red.
  Clicking it opens the search modal, and a new guess replaces it, right or wrong.
  Each retry spends a guess.
- **A correct cell locks**, as it does now.
- **The game ends** when guesses reach 0 (the existing effect in
  [`RemainingGuesses.jsx`](../grid/src/grid/RemainingGuesses.jsx)) or the player
  presses **Give up?**. A solved board is not a separate end condition: filling 9
  cells takes 9 correct guesses, which is every guess.
- **Practice after END:** the board is captured for scoring, then empty and wrong
  cells stay clickable. Practice guesses are checked by the server as usual but
  never change the score or stats. A line under the guess counter says so.
- **Practice styling:** a correct practice guess (a cell correct on the live board but
  not in `scoredCells`) is shown in grey: white outline, slight white glow, greyed
  image (`.cell-practice`). A wrong practice guess looks like any wrong guess (red).
  Wrong guesses stay visible on the board during play.
- The single-use rule doesn't change: `isBattlerUsed` blocks only battlers placed
  **correctly**, so a battler from a wrong guess can be tried in another cell.
- **The same wrong battler can't be guessed twice in the same cell.** If the guess
  list already has a wrong guess of that battler for that cell, `selectBattler`
  rejects it with a message ("You already tried this battler here") and spends no
  guess, the same way a used battler is blocked. Check this before the request is sent.
- The rules copy in [`RulesModal.jsx`](../grid/src/grid/RulesModal.jsx) gains one line:
  "Wrong squares can be guessed again, which uses another guess." The scoring line
  drops the −10 penalty, and a new line explains practice guesses after END.

### 4.4 Score
Score stays derived, never stored: +25 per correct cell, counted from `cellState`
during play and from `scoredCells` after END. Wrong guesses cost nothing, as in a
standard immaculate grid (the earlier −10 penalty is dropped). Phase 5 replaces
this formula with a rarity score worked out from `scoredCells` and server counts
([`rarity-scoring.md`](rarity-scoring.md)).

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
| `totalCorrectCells` | += cells that are correct in `scoredCells` at END. |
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
- **Edit:** `GameContext.jsx` also keeps a `guessLog` array and a `scoredCells`
  snapshot, derives `score` from correct cells, and accepts practice guesses after END.
- **Edit:** `GridCell.jsx`: a wrong cell renders as a button that opens the search
  modal (keeping its red name), also after END. A correct cell stays a non-button.
- **Edit:** `RulesModal.jsx`: retry, scoring and practice lines (section 4.3).
- **Edit:** `RemainingGuesses.jsx`: practice note shown at END.
- **Edit:** `Grid.jsx`: auto-open the rules modal and call `markRulesSeen` on close.

## 9. Acceptance criteria
- [x] Clicking a wrong cell opens the search modal. A retry spends a guess and
      replaces the cell. A correct cell can't be clicked.
- [x] After END (out of guesses or **Give up?**), empty and wrong cells can still be
      guessed. Those guesses update the board but not the score or stats, and
      survive a refresh.
- [x] Guessing a battler already tried wrong in that cell is blocked with a message
      and spends no guess. The same battler can still be tried in another cell.
- [x] Score is +25 per correct cell; wrong guesses cost nothing.
- [x] After a refresh mid-game, cells, the guess list, guesses left and score are
      unchanged.
- [x] A finished game reloads as END with the **Score Summary** button and the
      same score.
- [x] Reloading a finished game doesn't change `gamesCompleted` or the streak.
- [x] A new grid id (another day, or `DELETE FROM daily_grids …` then reload) starts
      a fresh board and keeps the stats.
- [x] Streaks: setting `lastCompletedDate` to yesterday in devtools and finishing
      gives `currentStreak + 1`. An older date resets it to 1. `maxStreak` follows.
- [x] **Give up?** with no guesses counts as played and completed.
- [x] A corrupt value (for example `"{"`) or `version: 2` doesn't crash and is
      replaced on the next write.
- [x] With storage blocked (Safari private mode, or `localStorage.setItem` stubbed
      to throw), the game plays normally.
- [x] The rules modal opens by itself on the first visit only.
- [x] `npm run lint` and `npm run build` pass in `grid/`.

### 9.1 How to run the two remaining checks
Run these in the browser console on the grid page. The game reads storage only
when the page loads, so **always reload after editing the value**.

**Streaks**
1. Find today's grid date: `curl $VITE_API/grid` and read `date` (UTC, e.g.
   `2026-12-06`).
2. Set a streak that ended the day before, and clear today's game:
   ```js
   const k = 'rbl_immaculate_grid_v1', s = JSON.parse(localStorage[k]);
   s.game = null;
   s.stats = { ...s.stats, currentStreak: 3, maxStreak: 3, lastCompletedDate: '<grid date minus 1 day>' };
   localStorage[k] = JSON.stringify(s);
   ```
3. Reload and press **Give up?**, then inspect `JSON.parse(localStorage.rbl_immaculate_grid_v1).stats`.
   Expect `currentStreak: 4`, `maxStreak: 4`, `lastCompletedDate: '<grid date>'`.
4. Repeat step 2 with `lastCompletedDate` set **two** days before and `maxStreak: 5`.
   After **Give up?**, expect `currentStreak: 1`, `maxStreak: 5`.

**Bad saved data**
1. `localStorage.rbl_immaculate_grid_v1 = '{'` (not valid JSON), then reload.
   Expect: no crash, a fresh board, and  the rules modal opens (because `rulesSeen`
   reads as false). While the modal is open, the stored value is still `'{'`.
2. Close the rules modal. That is the first write (§6), so the value is now valid
   JSON: `version: 1`, `rulesSeen: true`, `game: null`, zeroed stats.
3. Make one guess. The guess is in `game.guesses` and `stats.gamesPlayed` is 1
   (stats start over; that's intended).
4. Repeat with a future version:
   `localStorage.rbl_immaculate_grid_v1 = JSON.stringify({ version: 2, rulesSeen: true })`,
   then reload. Same result: fresh board, and the rules modal opens even though the
   value says `rulesSeen: true`, because it is ignored. Closing the modal rewrites the
   value as `version: 1`.

## 10. Open questions / notes for later phases
- Phase 4: show stats in the score summary, displaying the streak as 0 after missed
  days (section 5). "Your guesses" can list the full guess list.
- Phase 5: rarity needs no local storage change (`rarity-scoring.md`). An anonymous
  player id, when added later, would naturally live under the same key.
