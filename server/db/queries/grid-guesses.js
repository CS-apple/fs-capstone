import db from "#db/client";

// Records one correct, scored guess (specs/guess-recording.md §4).
export async function recordGuess({ gridId, rowCategoryId, colCategoryId, battlerId }) {
  await db.query(
    `INSERT INTO grid_guesses (grid_id, row_category_id, col_category_id, battler_id)
     VALUES ($1, $2, $3, $4)`,
    [gridId, rowCategoryId, colCategoryId, battlerId]
  );
}
