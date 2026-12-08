// Rarity score, as in Immaculate Grid (specs/rarity-scoring.md §3). Each correct cell
// scores the percent of that cell's recorded answers naming the same battler; wrong,
// blank and uncounted cells score 100. Lower is better.
export function rarityScore(grid, scoredCells, data) {
  let sum = 0;
  for (const row of grid.rowCategories) {
    for (const col of grid.colCategories) {
      const key = `${row.id},${col.id}`;
      const cell = scoredCells?.[key];
      const answers = data.cells[key];
      const same = cell?.correct ? answers?.counts[cell.battler.id] ?? 0 : 0;
      sum += same ? (100 * same) / answers.total : 100;
    }
  }
  return Math.round(sum);
}
