import { Router } from "express";
import { getCategories, isGridSolvable, checkGuess, describeCategory } from "#db/queries/grid-categories";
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

function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Picks `count` random categories whose category_type isn't in `usedTypes`, one per type.
// Adds the picked types to `usedTypes`.
function pickDistinctTypes(categories, count, usedTypes) {
  const picked = [];
  for (const category of shuffle(categories)) {
    if (picked.length === count) break;
    if (usedTypes.has(category.category_type)) continue;
    usedTypes.add(category.category_type);
    picked.push(category);
  }
  if (picked.length < count) {
    throw new Error(`not enough distinct category types for a ${GRID_SIZE}x${GRID_SIZE} grid`);
  }
  return picked;
}

// Picks random row categories, then column categories, never repeating a category_type
async function generateGrid() {
  const allCategories = await getCategories();
  const usedTypes = new Set();
  const rowCategories = pickDistinctTypes(allCategories, GRID_SIZE, usedTypes);
  const colCategories = pickDistinctTypes(allCategories, GRID_SIZE, usedTypes);
  return { rowCategories, colCategories };
}

// Running stats so we can compare how many rerolls each category pool needs
let gridsGenerated = 0;
let totalAttempts = 0;

// Rerolls until every cell has at least one valid battler
async function generateSolvableGrid() {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const grid = await generateGrid();
      if (await isGridSolvable(grid.rowCategories, grid.colCategories)) {
        gridsGenerated++;
        totalAttempts += attempt;
        console.log(
          `Grid generated in ${attempt} attempt(s); average ${(totalAttempts / gridsGenerated).toFixed(2)} over ${gridsGenerated} grid(s)`
        );
        return {
          rowCategories: await Promise.all(grid.rowCategories.map(describeCategory)),
          colCategories: await Promise.all(grid.colCategories.map(describeCategory)),
        };
      }
    } catch (err) {
      console.warn(`Grid attempt ${attempt} failed:`, err.message);
    }
  }
  throw new Error(
    `Could not find a solvable ${GRID_SIZE}x${GRID_SIZE} grid after ${MAX_ATTEMPTS} attempts. Check the category pool.`
  );
}
