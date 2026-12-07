# Spec: Score Summary, Share and Today's Stats (Phase 4b)

**Status:** Implemented (browser check outstanding) · **Date:** 2026-12-05 (revised 2026-12-07) · **Area:** frontend (`grid/`) + one read-only endpoint (`server/`)
**Depends on:** [`guess-recording.md`](guess-recording.md) (Phase 4a), for **Most popular**.

## 1. Summary
When the game ends, the player sees what they scored and can share it. Today the
**Score Summary** modal has to be opened by hand, and its "Your guesses" and
"Solutions" sections are empty
([`ScoreSummary.jsx`](../grid/src/scoreSummary/ScoreSummary.jsx)). With this phase:
- the summary opens by itself when the game ends,
- it shows the **captured board** (`scoredCells`, from
  [`local-game-state.md`](local-game-state.md) §3), the score and the player's stats,
- the player can copy a spoiler-free scorecard built from the captured board,
- the player can choose **Keep guessing** (practice, unscored) or **See today's
  stats**, which switches the same modal to a second view showing possible answers
  and the most popular answer per cell.

Practice guesses made after the game ends never appear in the summary or the share.
They exist only on the live board, for the player.

## 2. Scope
**In scope**
- Opening the summary automatically at END (section 3).
- Result view: captured board, correct count, score, personal stats, **Copy
  results**, **Keep guessing**, **See today's stats** (section 4).
- Share text and the copy action (section 5).
- Today's stats view: **possible answers** and **most popular** per cell, backed by
  one new endpoint (section 6).

**Out of scope**
- Share targets other than copy (Web Share, X, Facebook, email). Deferred
  (decided 2026-12-06).
- Accuracy per cell and score distribution. Dropped (decided 2026-12-06).
- Games played today and average score. They need player identity (Phase 5).
- Rarity scoring (Phase 5).
- Sharing an image of the board, and replaying past grids.

## 3. When the summary opens
- **At END during play** (out of guesses or **Give up?**): the summary opens on the
  result view right away.
- **Reloading a finished game:** it doesn't open by itself. The **Score Summary**
  button opens it, as it does now.
- **Keep guessing** and the close button both close the modal and leave the board
  in practice mode (see `local-game-state.md` §4.3).
- **Score Summary** reopens the result view. It always shows the captured board,
  however many practice guesses have been made since.

## 4. Result view
Top to bottom, in one modal with no nested cards (see the flat UI preference):

1. **Title and date:** "RBL Immaculate Grid" and the grid date as `mm/dd/yy`.
2. **Captured board:** a 3×3 mini grid read from `scoredCells`. Each square is one of:
   - **correct:** the existing green cell style (`.cell-correct`),
   - **wrong:** the existing red cell style (`.cell-incorrect`),
   - **blank:** the empty cell style.
   Squares show color only, no battler names or images, so the board on screen
   matches what is shared.
3. **Correct count:** "7/9".
4. **Score:** the current placeholder score (+25 per correct cell). Scoring is being
   rewritten (Phase 5). Read it through `score` from `GameContext` so only that
   one place changes.
5. **Your stats:** played, completed, current streak, max streak, from
   `useGridGameState`. Show the current streak as **0** when `lastCompletedDate` is
   earlier than the day before today's `grid.date` (`local-game-state.md` §5). Use
   the same UTC date helper.
6. **Copy results** (section 5).
7. **Keep guessing:** the primary action. It isn't shown when all 9 cells were
   correct, because there's nothing left to practice. Its line under the button:
   "Practice guesses don't change your score or stats."
8. **See today's stats:** a secondary text button. It swaps the modal's content to
   the today's stats view (section 6) without closing it. That view has a **Back to
   my results** button.

## 5. Share
### 5.1 Text
Built only from `scoredCells`, in the grid's row and column order:

```
RBL Immaculate Grid 12/05/26
Score: 7/9
🟩🟥🟩
⬜🟩🟩
🟩🟩🟥
Play at: <game link>
```

- 🟩 correct, 🟥 wrong, ⬜ blank.
- The score line is the **correct count**, not the placeholder points. Phase 5
  replaces it with the rarity score in the same `Score:` line.
- No battler names (spoiler-free).
- Game link: a **placeholder** until the deployed URL is known. Keep it in one
  `GAME_URL` constant (value `window.location.origin`) in `CopyResults.jsx`, marked
  `// HANDOVER:`, and pass it to `buildShareText`.

### 5.2 Copy results
- `navigator.clipboard.writeText(text)`. On success, the button reads "Copied!" for
  2 seconds.
- If the clipboard is unavailable or rejects, show the text in a read-only,
  pre-selected textarea with "Copy this text to share".

## 6. Today's stats view
Two sections, each a 3×3 grid with the row and column category names as headers.

### 6.1 Possible answers
- Each cell shows how many battlers match both categories.
- Each count has a **Show** button that expands that cell's answer list (name and
  image) in place, scrolling if long. Only one cell is expanded at a time. Answers are
  shown openly: if a player uses them during practice, that's their choice.

### 6.2 Most popular
- Each cell shows the most common **correct, scored** answer: battler image, name,
  and its share of that cell's correct scored answers as a whole percent (e.g. "39%").
- Ties go to the battler whose name sorts first.
- A cell with no correct scored guesses yet shows "No correct answers yet".
- Numbers count guesses, not players, until Phase 5 adds player identity
  (`guess-recording.md` §2).

### 6.3 Endpoint
`GET /grid/:id/stats` returns:

```json
{
  "cells": {
    "rowId,colId": {
      "count": 12,
      "battlers": [{ "id": "pjr324fzi", "name": "…", "image_url": "…" }],
      "popular": { "id": "pjr324fzi", "name": "…", "image_url": "…", "percent": 39 }
    }
  }
}
```

- `battlers`: `answersForCell(rowCat, colCat)` next to `hasMatch` in
  `server/db/queries/grid-categories.js`, using the same `categoryCondition`, so
  answers and guess checking can't disagree. Sorted by name.
- `popular`: `mostPopularByCell(gridId)` in `server/db/queries/grid-guesses.js`.
  One query for the whole grid (every row in `grid_guesses` is correct and scored). `null` when a cell has
  none.
- It reveals answers, so the client only calls it after the game ends.
- Errors: 404 if the grid doesn't exist, the id isn't an integer or is out of the
  column's range (not a 500), or the grid is dated after today (UTC), so a grid
  prepared ahead of time can't be read early. Plain text, as elsewhere.
- The client fetches it when the view opens. While loading, show "Loading…". On
  error, show "Couldn't load today's stats." and the **Back** button still works.
  Re-opening the view fetches again, so Most popular stays current.

### 6.4 Early access to answers (accepted limitation)
Results and stats can't be opened from the UI before the game ends. That is a UI
gate, not security:
- `GET /grid/:id/stats` can be called directly (the id is in the `GET /grid` response).
- Saved state in `localStorage` can be edited to look finished.
- A private window plus **Give up?** shows the answers with no tools at all.
- `POST /grid` with `scored: false` checks any battler, without limit.

The server doesn't enforce it: without player identity it can't know who has
finished. It matters more in Phase 5, when informed guesses could skew rarity.

## 7. Implementation shape
- **Edit:** `GameContext.jsx`: open the summary (`setSummaryActive(true)`) inside
  `endGame`, so it opens on a live END and not on a restored one. Expose a
  `stats` value from `useGridGameState`.
- **Edit:** `ScoreSummary.jsx`: rebuild as the two views (`"result"` | `"today"`
  local state, reset to `"result"` on open). Remove the empty "Your guesses" and
  "Solutions" sections and the nested cards.
- **New:** `scoreSummary/SummaryBoard.jsx` (captured mini grid),
  `scoreSummary/CopyResults.jsx`, `scoreSummary/TodaysStats.jsx`.
- **New:** `scoreSummary/shareText.js`: a pure `buildShareText(grid, scoredCells, link)`,
  so the format is easy to check.
- **New:** `src/dates.js`: move the UTC `previousDay` helper out of
  `useGridGameState.js` and add `formatShareDate("2026-12-05") → "12/05/26"`. Both
  work on the date string, so the device time zone can't shift them.
- **Edit:** `api/grid_api.js`: `getGridStats(gridId)`.
- **Edit:** `server/api/grid.js`, `grid-categories.js`, `grid-guesses.js`: the
  stats endpoint.

## 8. Acceptance criteria
- [x] Running out of guesses opens the summary on the result view. So does **Give up?**.
- [x] Reloading a finished game doesn't open it by itself, and **Score Summary** does.
- [x] The summary board matches the board at END. It doesn't change after practice
      guesses, including after a refresh.
- [x] Copied text matches section 5.1 exactly, in row and column order, with no names.
- [x] **Copy results** works, and the fallback textarea appears when the clipboard
      is blocked.
- [x] **Keep guessing** closes the modal and the board accepts practice guesses. It's
      hidden on a 9/9 board.
- [x] **See today's stats** swaps the view in place. Counts match the endpoint,
      **Show** expands one cell, and **Back** returns.
- [x] Most popular shows the top correct scored answer and percent per cell. Practice
      guesses don't change it. Empty cells show "No correct answers yet".
- [x] A streak with a missed day shows 0. One finished yesterday shows its value.
- [x] `curl /grid/<id>/stats` returns 9 cells. A bad id returns 404.
- [x] During play, the UI offers no way to open the results or today's stats.
- [x] Stats for a future-dated grid return 404.
- [x] `npm run lint` and `npm run build` pass in `grid/`.

Verified 2026-12-07 with lint, build, API checks and the built app in jsdom. Still to
check in a real browser: the real clipboard (jsdom stubbed it) and layout on desktop and mobile.

checked in browser, copy to cliboard works as intended, layout on mobile is ok for now. Will defer design edits. 

## 9. Decisions (2026-12-07)
- The share link is a placeholder, replaced at handover (section 5.1).
- Results and today's stats aren't viewable before finishing (section 6.4).
