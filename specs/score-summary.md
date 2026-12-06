# Spec: Score Summary, Share and Today's Stats (Phase 4)

**Status:** Draft · **Date:** 2026-12-05 · **Area:** frontend (`grid/`) + one read-only endpoint (`server/`)

## 1. Summary
When the game ends, the player sees what they scored and can share it. Today the
**Score Summary** modal has to be opened by hand, and its "Your guesses" and
"Solutions" sections are empty
([`ScoreSummary.jsx`](../grid/src/scoreSummary/ScoreSummary.jsx)). With this phase:
- the summary opens by itself when the game ends,
- it shows the **captured board** (`scoredCells`, from
  [`local-game-state.md`](local-game-state.md) §3), the score and the player's stats,
- the player can share a spoiler-free scorecard built from the captured board,
- the player can choose **Keep guessing** (practice, unscored) or **See today's
  stats**, which switches the same modal to a second view.

Practice guesses made after the game ends never appear in the summary or the share.
They exist only on the live board, for the player.

## 2. Scope
**In scope**
- Opening the summary automatically at END (section 3).
- Result view: captured board, correct count, score, personal stats, share,
  **Keep guessing**, **See today's stats** (section 4).
- Share text and share actions (section 5).
- Today's stats view with **possible answers per cell**, backed by a new endpoint
  (section 6).

**Out of scope**
- Rarity scoring, and the daily stats that need guesses recorded on the server: games
  played today, average score, most popular answers, accuracy per cell, score
  distribution. These come with Phase 5 (section 6.2).
- Sharing an image of the board. Text only for now.
- Replaying past grids.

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

1. **Title and date:** "RBL Grid" and the grid date as `mm/dd/yy` (matches the
   decision log: share cards are labeled by date).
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
6. **Share** (section 5).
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
RBL Grid 12/05/26
7/9
🟩🟥🟩
⬜🟩🟩
🟩🟩🟥
<game link>
```

- 🟩 correct, 🟥 wrong, ⬜ blank.
- The score line is the **correct count**, not the placeholder points. Phase 5 can add
  a rarity line.
- No battler names (spoiler-free).

### 5.2 Actions
- **Share:** `navigator.share({ text })` where it exists (most phones). If the player
  cancels, do nothing.
- **Copy:** `navigator.clipboard.writeText(text)`. On success, the button reads
  "Copied!" for 2 seconds. If the clipboard is unavailable or rejects, show the text in a
  read-only, pre-selected textarea with "Copy this text to share".
- **Post to X:** a link to `https://twitter.com/intent/tweet?text=<encoded text>`
  in a new tab.
- Show **Share** only when `navigator.share` exists. **Copy** and **Post to X** are
  always shown.

## 6. Today's stats view
### 6.1 Possible answers (this phase)
- A 3×3 grid with the row and column category names as headers. Each cell shows
  how many battlers match both categories.
- Each count has a **Show** button that expands that cell's answer list (name and
  image) in place. Only one cell is expanded at a time. Answers are shown openly: if
  a player uses them during practice, that's their choice.
- **New endpoint:** `GET /grid/:id/answers` returns
  `{ cells: { "rowId,colId": { count, battlers: [{ id, name, image_url }] } } }`, read
  from the grid's stored snapshots. Add an `answersForCell(rowCat, colCat)` query next
  to `hasMatch` in `server/db/queries/grid-categories.js`, using the same
  `categoryCondition`, so answers and guess checking can't disagree.
  - It reveals answers, so the client only calls it after the game ends. The server
    doesn't enforce this; the answers aren't secret, and there's no account to check.
  - Errors: 404 if the grid doesn't exist. Plain text, as elsewhere.
- Loading the view fetches once per grid. While loading, show "Loading…". On error,
  show "Couldn't load today's answers." and the **Back** button still works.

### 6.2 Later (Phase 5, needs guesses recorded on the server)
Planned sections for this view, once guesses and finished games are stored per grid:
- games played today and average score,
- most popular correct answer per cell, with its share of correct answers,
- accuracy per cell,
- score distribution across players.

Only **scored** guesses count (`scored !== false`). Practice guesses must never reach
these numbers or the rarity distribution.

## 7. Implementation shape
- **Edit:** `GameContext.jsx`: open the summary (`setSummaryActive(true)`) inside
  `endGame`, so it opens on a live END and not on a restored one. Expose a
  `stats` value from `useGridGameState`.
- **Edit:** `ScoreSummary.jsx`: rebuild as the two views (`"result"` | `"today"`
  local state, reset to `"result"` on open). Remove the empty "Your guesses" and
  "Solutions" sections.
- **New:** `scoreSummary/SummaryBoard.jsx` (captured mini grid),
  `scoreSummary/ShareButtons.jsx`, `scoreSummary/TodaysStats.jsx`.
- **New:** `scoreSummary/shareText.js`: a pure `buildShareText(grid, scoredCells)`,
  so the format is easy to check.
- **Edit:** `api/grid_api.js`: `getGridAnswers(gridId)`.
- **Edit:** `server/api/grid.js` + `grid-categories.js`: the answers endpoint.
- **Move:** the UTC "previous day" helper from `useGridGameState.js` into a small
  shared `dates.js`, used by both stats and the streak display.

## 8. Acceptance criteria
- [ ] Running out of guesses opens the summary on the result view. So does **Give up?**.
- [ ] Reloading a finished game doesn't open it by itself, and **Score Summary** does.
- [ ] The summary board matches the board at END. It doesn't change after practice
      guesses, including after a refresh.
- [ ] Copied share text matches section 5.1 exactly, in row and column order, with
      no names.
- [ ] **Copy** works, and the fallback textarea appears when the clipboard is
      blocked. **Share** only appears where `navigator.share` exists.
- [ ] **Keep guessing** closes the modal and the board accepts practice guesses. It's
      hidden on a 9/9 board.
- [ ] **See today's stats** swaps the view in place. Counts match
      `GET /grid/:id/answers`, **Show** expands one cell, and **Back** returns.
- [ ] A streak with a missed day shows 0. One finished yesterday shows its value.
- [ ] `curl /grid/<id>/answers` returns 9 cells. A bad id returns 404.
- [ ] `npm run lint` and `npm run build` pass in `grid/`.

## 9. Open questions
- Which share targets beyond Web Share, Copy and X (Facebook only shares a URL,
  not text; Reddit; email)?
- The game link in the share text: the deployed URL isn't decided yet. Until it is,
  use `window.location.origin`.
- Should the today's stats view also be reachable before finishing? Not in this spec,
  because it reveals answers.
