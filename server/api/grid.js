import { Router } from "express";
import { getCategories, isGridSolvable, checkGuess, snapshotCategory, answersForCell } from "#db/queries/grid-categories";
import { getGridByDate, getGridById, insertGrid } from "#db/queries/daily-grids";
import { recordGuess, mostPopularByCell, answerCountsByCell } from "#db/queries/grid-guesses";
import requireBody from "#middleware/requireBody";

const router = Router();

const GRID_SIZE = 3;
const MAX_ATTEMPTS = 50;
const MAX_GRID_ID = 2147483647; // largest value daily_grids.id (int4) can hold

// Today's grid, shared by every player. Generated and saved on the first request of
// the UTC day (specs/daily-grid.md §4.1).
router.get("/", async (req, res) => {
  try {
    const grid = await getOrCreateTodaysGrid();
    return res.status(200).json(grid);
  } catch (err) {
    console.error("Couldn't load today's grid:", err);
    return res.status(503).send("today's grid isn't available yet");
  }
});

router.post("/", requireBody(["gridId", "battlerId", "rowCategoryId", "colCategoryId"]), async (req, res) => {
  const { gridId, battlerId, rowCategoryId, colCategoryId, scored } = req.body;
  if (!Number.isInteger(Number(gridId))) return res.status(404).send("grid not found");

  const grid = await getGridById(Number(gridId));
  if (!grid) return res.status(404).send("grid not found");

  const rowCat = grid.rowCategories.find((c) => String(c.id) === String(rowCategoryId));
  const colCat = grid.colCategories.find((c) => String(c.id) === String(colCategoryId));
  if (!rowCat || !colCat) return res.status(400).send("category is not part of this grid");

  const isValid = await checkGuess(battlerId, rowCat, colCat);

  // Only correct guesses made during play count toward stats (specs/guess-recording.md §4).
  // Anything but a literal true is treated as practice. A failed insert must not cost
  // the player their answer, so it's logged, not thrown. Only today's grid records, so a
  // grid's distribution is final once the UTC day rolls over (specs/rarity-scoring.md §3.3).
  if (isValid && scored === true && grid.date === utcToday()) {
    try {
      await recordGuess({ gridId: grid.id, rowCategoryId: rowCat.id, colCategoryId: colCat.id, battlerId });
    } catch (err) {
      console.error("Couldn't record guess:", err);
    }
  }

  return res.status(200).json({ correct: isValid });
});

// Possible and most popular answers per cell (specs/score-summary.md §6.3). It reveals
// answers: the client only asks after the game ends, which the server can't enforce (§6.4).
router.get("/:id/stats", async (req, res) => {
  const grid = await findPublishedGrid(req.params.id);
  if (!grid) return res.status(404).send("grid not found");

  const popular = await mostPopularByCell(grid.id);
  const cells = {};
  // One query at a time: the app shares a single database connection.
  for (const rowCat of grid.rowCategories) {
    for (const colCat of grid.colCategories) {
      const key = `${rowCat.id},${colCat.id}`;
      const battlers = await answersForCell(rowCat, colCat);
      cells[key] = { count: battlers.length, battlers, popular: popular[key] ?? null };
    }
  }
  return res.status(200).json({ cells });
});

// Answer counts per cell, for the client to work out its rarity score
// (specs/rarity-scoring.md §4). Counts stop changing once the grid's UTC day is over.
router.get("/:id/rarity", async (req, res) => {
  const grid = await findPublishedGrid(req.params.id);
  if (!grid) return res.status(404).send("grid not found");

  // Read before the counts, so a request spanning midnight can't call open counts final.
  const final = grid.date < utcToday();
  const counted = await answerCountsByCell(grid.id);
  const cells = {};
  for (const rowCat of grid.rowCategories) {
    for (const colCat of grid.colCategories) {
      const key = `${rowCat.id},${colCat.id}`;
      cells[key] = counted[key] ?? { total: 0, counts: {} };
    }
  }
  return res.status(200).json({ final, cells });
});

export default router;

// The grid with this id, or null if the id is bad, there's no such grid, or it's dated
// after today: a grid prepared ahead of time can't be read early.
async function findPublishedGrid(id) {
  if (!/^\d+$/.test(id) || Number(id) > MAX_GRID_ID) return null;
  const grid = await getGridById(Number(id));
  return grid && grid.date <= utcToday() ? grid : null;
}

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

function utcToday() {
  return new Date().toISOString().slice(0, 10);
}

// One in-flight generation per date, so a burst of first requests in this process
// runs the generator once. ON CONFLICT in insertGrid covers other processes.
let pending = null; // { date, promise }

async function getOrCreateTodaysGrid() {
  const today = utcToday();
  const existing = await getGridByDate(today);
  if (existing) return existing;

  if (pending?.date !== today) {
    const promise = createGrid(today).finally(() => {
      if (pending?.promise === promise) pending = null;
    });
    pending = { date: today, promise };
  }
  return pending.promise;
}

async function createGrid(date) {
  const { rowCategories, colCategories } = await generateSolvableGrid();
  const saved = await insertGrid(date, rowCategories, colCategories);
  if (saved) return saved;
  // Another process saved first; its grid is the answer.
  const existing = await getGridByDate(date);
  if (!existing) throw new Error(`grid for ${date} vanished after insert conflict`);
  return existing;
}

// Picks random row categories, then column categories, never repeating a category_type,
// and snapshots them with their resolved thresholds.
async function generateGrid(allCategories, memo) {
  const usedTypes = new Set();
  const rows = pickDistinctTypes(allCategories, GRID_SIZE, usedTypes);
  const cols = pickDistinctTypes(allCategories, GRID_SIZE, usedTypes);
  return {
    rowCategories: await Promise.all(rows.map((c) => snapshotCategory(c, memo))),
    colCategories: await Promise.all(cols.map((c) => snapshotCategory(c, memo))),
  };
}

// Running stats so we can compare how many rerolls each category pool needs
let gridsGenerated = 0;
let totalAttempts = 0;

// Rerolls until every cell has at least one valid battler
async function generateSolvableGrid() {
  const allCategories = await getCategories();
  const memo = new Map(); // category id -> threshold promise, for this run only
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const grid = await generateGrid(allCategories, memo);
      if (await isGridSolvable(grid.rowCategories, grid.colCategories)) {
        gridsGenerated++;
        totalAttempts += attempt;
        console.log(
          `Grid generated in ${attempt} attempt(s); average ${(totalAttempts / gridsGenerated).toFixed(2)} over ${gridsGenerated} grid(s)`
        );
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
