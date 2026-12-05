// Prints each active category's display name, today's cutoff, and how many battlers meet it.
// Every row should match at least ~20 battlers (specs/category-thresholds.md §8).
import db from "#db/client";
import { getCategories, describeCategory, countMatches } from "#db/queries/grid-categories";

const MIN_MATCHES = 20;

await db.connect();
try {
  const rows = [];
  for (const category of await getCategories()) {
    try {
      const { displayName, threshold } = await describeCategory(category);
      const matches = await countMatches(category);
      rows.push({
        id: category.id,
        displayName,
        mode: category.threshold_mode,
        percentile: category.percentile ?? "",
        cutoff: threshold ?? "",
        matches,
        warn: matches < MIN_MATCHES ? "LOW" : "",
      });
    } catch (err) {
      rows.push({ id: category.id, displayName: category.name, mode: category.threshold_mode, warn: `ERROR: ${err.message}` });
    }
  }
  console.table(rows);
} finally {
  await db.end();
}
