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

// Spoiler-free scorecard (specs/score-summary.md §5.1).
export function buildShareText(grid, scoredCells, link) {
  const board = boardStatuses(grid, scoredCells);
  const cells = board.flat();
  return [
    `RBL Immaculate Grid ${formatShareDate(grid.date)}`,
    `Score: ${cells.filter((status) => status === 'correct').length}/${cells.length}`,
    ...board.map((row) => row.map((status) => SQUARES[status]).join('')),
    `Play at: ${link}`,
  ].join('\n');
}
