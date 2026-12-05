# Spec: Rules Modal

**Status:** Draft · **Date:** 2026-11-30 · **Area:** frontend only (`grid/`)

## 1. Summary
Players need a way to learn how to play. The "Rules" button in
[`Grid.jsx`](../grid/src/grid/Grid.jsx) is currently a `<Link>` with no target and
does nothing. Clicking it should open a modal that explains the game.

## 2. Scope
**In scope**
- A `RulesModal` component with the rules text.
- Opening it from the existing "Rules" button; closing it.
- Basic accessibility (dialog semantics, keyboard, focus).

**Out of scope**
- Auto-opening the modal on a player's first visit (needs localStorage; belongs
  in the future local game-state spec).
- Server/API changes.
- Updating rules for 3x3, daily grids or rarity scoring. Those specs should
  update this text when they land.

## 3. Behavior
- Replace the `<Link>` in `Grid.jsx` with a `<button type="button">`, keeping its
  current classes.
- Store whether the modal is open in local `useState` in `Grid.jsx`. It does
  **not** go in `GameContext`, because it is UI state, not game state.
- The modal can be opened during any game state (loading, `PLAY`, `END`) and
  does not change game state, guesses or score.
- Any of these closes the modal:
  - the Close button
  - a click on the backdrop (a click inside the panel does not close it)
  - the `Escape` key
- If another modal is open, the Rules modal must not open on top of it. In
  practice the Rules button sits behind the search and summary backdrops, so this
  needs no extra code. Check it during QA.

## 4. Rules copy
Write the rules from the game's constants so the text stays accurate when they
change. Export `STARTING_GUESSES`, `POINTS_CORRECT` and `POINTS_WRONG` from
[`GameContext.jsx`](../grid/src/GameContext/GameContext.jsx), or expose them through
the context value, and use the grid size from the loaded grid.

Draft text (current values in brackets):

> **How to play**
> - Fill each square with a Roast Battle League battler who matches **both** the
>   row category and the column category.
> - Click a square, search for a battler, and submit.
> - You have **[4] guesses**. Each submission uses a guess, right or wrong.
> - A battler you've already placed correctly can't be used again.
> - **Scoring:** +[25] for each correct square, −[10] for each wrong one. Your
>   score never goes below 0.
> - The game ends when you run out of guesses or press **Give up?**. Then open
>   **Score Summary** to see your results.

The text above matches current behavior in `selectBattler`, `isBattlerUsed` and
`score` in `GameContext.jsx`. If that behavior changes before this is built,
update the text to match.

## 5. UI
- Create `grid/src/grid/RulesModal.jsx`. It takes `open` and `onClose` props.
- Reuse the modal shell from [`SearchModal.jsx`](../grid/src/grid/SearchModal.jsx):
  - the `ModalBKG fixed inset-0 z-50 …` backdrop
  - the `glass-card … max-w-md` panel
  - the same Close button style
- Use a `font-display uppercase` heading ("How to play"), the same style as the
  Search heading.
- Panel content scrolls (`max-h` + `overflow-y-auto custom-scrollbar`) so it
  works on small phone screens.

## 6. Accessibility
- Panel: `role="dialog"`, `aria-modal="true"`, `aria-labelledby` set to the
  heading's id.
- When the modal opens, move focus to the Close button. When it closes, return
  focus to the Rules button by passing a ref from `Grid.jsx`.
- `Escape` closes the modal (keydown listener added while open, removed on close).
- A full focus trap is optional for this version.

## 7. Acceptance criteria
- [x] Clicking "Rules" opens the modal, and the URL does not change.
- [x] The Close button, a backdrop click and `Escape` each close the modal.
- [x] A click inside the panel does not close it.
- [x] Opening and closing the modal does not change guesses, score, cells or game state.
- [x] Guess and point values come from the constants, not hard-coded numbers.
- [ ] The dialog has the right ARIA attributes, and focus moves to the modal on
      open and back to the Rules button on close. *Partial: ARIA and open/close
      focus work, but Tab can move focus out of the open dialog (see section 10).*
- [ ] It is readable on a phone-width screen (about 360px) with no horizontal scroll.
      *Fails: at 402px the panel and the page behind it are clipped on the right
      (see section 10).*
- [x] `npm run lint` and `npm run build` pass in `grid/`.

## 10. QA findings (open)
- **Horizontal scroll:** the page behind the modal is also wider than the
  viewport, so the modal may not be the cause. Find the element with the largest
  right edge in devtools (compare `document.documentElement.scrollWidth` with
  `window.innerWidth`) and fix it.
- **Focus trap:** Tab leaves the open dialog. The trap is optional under section
  6, but `aria-modal="true"` expects focus to stay inside, so add one if we want
  keyboard users covered.

## 8. Files touched
- **New:** `grid/src/grid/RulesModal.jsx`
- **Edit:** `grid/src/grid/Grid.jsx` (button, open state, ref)
- **Edit:** `grid/src/GameContext/GameContext.jsx` (export constants)

## 9. Open questions
- Should first-time players see the modal automatically? This is deferred to the
  local game-state spec.
- The final rules text depends on the scoring/rarity spec and the 3x3 daily grid
  spec.
