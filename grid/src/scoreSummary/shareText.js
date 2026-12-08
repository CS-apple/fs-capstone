import { formatShareDate } from '../dates';

const SQUARES = { correct: '🟩', wrong: '🟥', blank: '⬜' };

// The captured board in row and column order: rows of "correct" | "wrong" | "blank".
export function boardStatuses(grid, scoredCells) {
  return grid.rowCategories.map((row) =>
    grid.colCategories.map((col) => {
      const cell = scoredCells?.[`${row.id},${col.id}`];
      if (!cell) return 'blank';
      return cell.correct ? 'correct' : 'wrong';
    })
  );
}

// Spoiler-free scorecard (specs/score-summary.md §5.1). The Rarity line is left out
// when there's no value to show (specs/rarity-scoring.md §5.2).
export function buildShareText(grid, scoredCells, link, rarity) {
  const board = boardStatuses(grid, scoredCells);
  const cells = board.flat();
  return [
    `RBL Immaculate Grid ${formatShareDate(grid.date)}`,
    `Score: ${cells.filter((status) => status === 'correct').length}/${cells.length}`,
    ...(rarity === undefined ? [] : [`Rarity: ${rarity}`]),
    ...board.map((row) => row.map((status) => SQUARES[status]).join('')),
    `Play at: ${link}`,
  ].join('\n');
}
