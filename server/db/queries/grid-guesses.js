import db from "#db/client";

// Records one correct, scored guess (specs/guess-recording.md §4).
export async function recordGuess({ gridId, rowCategoryId, colCategoryId, battlerId }) {
  await db.query(
    `INSERT INTO grid_guesses (grid_id, row_category_id, col_category_id, battler_id)
     VALUES ($1, $2, $3, $4)`,
    [gridId, rowCategoryId, colCategoryId, battlerId]
  );
}

// The most guessed battler in each cell of a grid, keyed `${rowId},${colId}`, with their
// whole-percent share of that cell's guesses. Ties go to the name that sorts first.
// Cells with no guesses are absent.
export async function mostPopularByCell(gridId) {
  const { rows } = await db.query(
    `WITH counts AS (
       SELECT row_category_id, col_category_id, battler_id, COUNT(*) AS n
       FROM grid_guesses
       WHERE grid_id = $1
       GROUP BY row_category_id, col_category_id, battler_id
     )
     SELECT DISTINCT ON (c.row_category_id, c.col_category_id)
       c.row_category_id, c.col_category_id, b.id, b.name, b.image_url,
       ROUND(100 * c.n / SUM(c.n) OVER (PARTITION BY c.row_category_id, c.col_category_id))::int AS percent
     FROM counts c
     JOIN battlers b ON b.id = c.battler_id
     ORDER BY c.row_category_id, c.col_category_id, c.n DESC, b.name, b.id`,
    [gridId]
  );
  return Object.fromEntries(
    rows.map(({ row_category_id, col_category_id, ...battler }) => [`${row_category_id},${col_category_id}`, battler])
  );
}

// How many recorded guesses each battler has in each cell of a grid, keyed
// `${rowId},${colId}` -> { total, counts: { battlerId: n } } (specs/rarity-scoring.md §4).
// Cells with no guesses are absent.
export async function answerCountsByCell(gridId) {
  const { rows } = await db.query(
    `SELECT row_category_id, col_category_id, battler_id, COUNT(*)::int AS n
     FROM grid_guesses
     WHERE grid_id = $1
     GROUP BY row_category_id, col_category_id, battler_id`,
    [gridId]
  );
  const cells = {};
  for (const { row_category_id, col_category_id, battler_id, n } of rows) {
    const cell = (cells[`${row_category_id},${col_category_id}`] ??= { total: 0, counts: {} });
    cell.total += n;
    cell.counts[battler_id] = n;
  }
  return cells;
}
