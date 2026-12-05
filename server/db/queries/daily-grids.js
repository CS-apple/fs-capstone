import db from "#db/client";

// grid_date comes back as text so node-postgres doesn't turn it into a local-time Date.
const COLUMNS = `id, to_char(grid_date, 'YYYY-MM-DD') AS date, row_categories, col_categories`;

function toGrid(row) {
  if (!row) return null;
  return {
    id: row.id,
    date: row.date,
    rowCategories: row.row_categories,
    colCategories: row.col_categories,
  };
}

export async function getGridByDate(date) {
  const { rows: [row] } = await db.query(`SELECT ${COLUMNS} FROM daily_grids WHERE grid_date = $1`, [date]);
  return toGrid(row);
}

export async function getGridById(id) {
  const { rows: [row] } = await db.query(`SELECT ${COLUMNS} FROM daily_grids WHERE id = $1`, [id]);
  return toGrid(row);
}

// Saves the grid for `date`. Returns the new grid, or null if a grid for that date
// already exists (another request saved first).
export async function insertGrid(date, rowCategories, colCategories) {
  const { rows: [row] } = await db.query(
    `INSERT INTO daily_grids (grid_date, row_categories, col_categories)
     VALUES ($1, $2, $3)
     ON CONFLICT (grid_date) DO NOTHING
     RETURNING ${COLUMNS}`,
    // Stringify: node-postgres would otherwise send JS arrays as Postgres arrays, not JSON.
    [date, JSON.stringify(rowCategories), JSON.stringify(colCategories)]
  );
  return toGrid(row);
}
