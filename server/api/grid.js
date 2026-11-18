import { Router } from "express";
import { getCategories, isGridSolvable, checkGuess } from "#db/queries/grid-categories";
import requireBody from "#middleware/requireBody";

const router = Router();

const GRID_SIZE = 2; // 2x2 playable area; target is 3x3
const MAX_ATTEMPTS = 50;

router.get("/", async (req, res, next) => {
  try {
    const grid = await generateSolvableGrid();
    return res.status(200).json(grid);
  } catch (err) {
    next(err);
  }
});

router.post("/", requireBody(["battlerId", "rowCategoryId", "colCategoryId"]), async (req, res, next) => {
  try {
    const { battlerId, rowCategoryId, colCategoryId } = req.body;
    const isValid = await checkGuess(battlerId, rowCategoryId, colCategoryId);
    return res.status(200).json({ correct: isValid });
  } catch (err) {
    next(err);
  }
});

export default router;

function getRandomCategories(array, count) {
  const shuffled = [...array].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

// Picks random row categories, then random column categories from the rest
async function generateGrid() {
  const allCategories = await getCategories();
  const rowCategories = getRandomCategories(allCategories, GRID_SIZE);
  const rowIds = rowCategories.map((row) => row.id);
  const remaining = allCategories.filter((c) => !rowIds.includes(c.id));
  const colCategories = getRandomCategories(remaining, GRID_SIZE);
  return { rowCategories, colCategories };
}

// Rerolls until every cell has at least one valid battler
async function generateSolvableGrid() {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const grid = await generateGrid();
      if (await isGridSolvable(grid.rowCategories, grid.colCategories)) {
        return grid;
      }
    } catch (err) {
      console.warn(`Grid attempt ${attempt} failed:`, err.message);
    }
  }
  throw new Error(
    `Could not find a solvable ${GRID_SIZE}x${GRID_SIZE} grid after ${MAX_ATTEMPTS} attempts. Check the category pool.`
  );
}
