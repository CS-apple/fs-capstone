import db from "#db/client";
import { addCategory, countMatches } from "#db/queries/grid-categories";

// Stat categories use percentile tiers (specs/category-thresholds.md §6): the cutoff is
// calculated from current data each UTC day, never below `minValue`.
const TIERS = [
  { label: "regular", percentile: 0.75 },
  { label: "elite", percentile: 0.95 },
];

const percentileTypes = [
  { categoryType: "lifetime_wins", minValue: 2, nameTemplate: "{n}+ Lifetime Wins" },
  { categoryType: "lifetime_matches", minValue: 3, nameTemplate: "{n}+ Lifetime Battles" },
  { categoryType: "lifetime_points", minValue: 5, nameTemplate: "{n}+ Lifetime Podcast Points" },
  { categoryType: "lifetime_podcast_appearances", minValue: 2, nameTemplate: "{n}+ Podcast Appearances" },
  { categoryType: "season_wins", minValue: 2, nameTemplate: "{n}+ Wins This Season" },
  { categoryType: "season_losses", minValue: 2, nameTemplate: "{n}+ Losses This Season" },
  { categoryType: "season_points", minValue: 5, nameTemplate: "{n}+ Podcast Points This Season" },
  { categoryType: "season_podcast_appearances", minValue: 2, nameTemplate: "{n}+ Podcast Appearances This Season" },
];

const fixedCategories = [
  { name: "Season draws >= 1", categoryType: "season_draws", parameter: 1 },
  { name: "Current top 8 this season", categoryType: "current_top_8", parameter: 8 },
  { name: "Had the #1 clip on the podcast", categoryType: "number_one_clip_podcast" },
  { name: "Had the #1 clip on the podcast this season", categoryType: "number_one_clip_podcast_season" }, // uses MAX(season) in rbl_points
];

// New non-stat types (specs/categories-expansion.md §4). Each row must match at least
// MIN_COVERAGE battlers on current data, or it is seeded inactive.
const MIN_COVERAGE = 20;

const expansionCategories = [
  { name: "Battled in 2+ cities", categoryType: "cities_battled_in", parameter: 2 },
  { name: "Battled in 3+ cities", categoryType: "cities_battled_in", parameter: 3 },
  { name: "Has hosted a show", categoryType: "has_hosted" },
  { name: "Undefeated (2+ battles)", categoryType: "undefeated", parameter: 2 },
  { name: "Winning record", categoryType: "winning_record" },
  { name: "60%+ win rate (3+ battles)", categoryType: "win_pct", parameter: 60 },
  { name: "Has had a draw", categoryType: "lifetime_draws", parameter: 1 },
];

// One row per city with at least MIN_COVERAGE active battlers (at least one match)
async function homeCityCategories() {
  const { rows } = await db.query(
    `SELECT c.id, c.name
     FROM cities c
     JOIN battlers b ON b.city_id = c.id
     JOIN vw_battler_stats_comprehensive v ON v.battler_id = b.id
     WHERE v.lifetime_matches > 0
     GROUP BY c.id, c.name
     HAVING count(*) >= $1
     ORDER BY c.name`,
    [MIN_COVERAGE]
  );
  return rows.map(({ id, name }) => ({ name: `From ${name}`, categoryType: "home_city", targetId: id }));
}

// One row per division
async function divisionCategories() {
  const { rows } = await db.query(`SELECT id, name FROM divisions ORDER BY name`);
  return rows.map(({ id, name }) => ({ name: `${name} Division`, categoryType: "division", targetId: id }));
}

// Marks a fixed-value row inactive if it matches fewer than MIN_COVERAGE battlers
async function withCoverage(category) {
  const matches = await countMatches({
    category_type: category.categoryType,
    target_id: category.targetId ?? null,
    parameter: category.parameter ?? null,
    threshold_mode: "fixed",
  });
  if (matches < MIN_COVERAGE) {
    console.warn(`Seeding "${category.name}" inactive: matches ${matches} battlers (< ${MIN_COVERAGE})`);
  }
  return { ...category, isActive: matches >= MIN_COVERAGE };
}

async function seedCategories() {
  const categories = [
    ...percentileTypes.flatMap(({ categoryType, minValue, nameTemplate }) =>
      TIERS.map(({ label, percentile }) => ({
        name: `${categoryType} (${label}, p${Math.round(percentile * 100)})`,
        categoryType,
        thresholdMode: "percentile",
        percentile,
        minValue,
        nameTemplate,
      }))
    ),
    ...fixedCategories,
  ];

  const newTypeCategories = [
    ...(await homeCityCategories()),
    ...(await divisionCategories()),
    ...expansionCategories,
  ];
  for (const category of newTypeCategories) {
    categories.push(await withCoverage(category));
  }

  try {
    for (const category of categories) {
      await addCategory(category);
    }
  } catch (err) {
    console.error("Error seeding categories:", err);
  }
}

await db.connect();
await seedCategories();
await db.end();
console.log("🌱 Database seeded.");
