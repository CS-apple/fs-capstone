import db from "#db/client";

export async function addCategory({
  name,
  categoryType,
  targetId = null,
  parameter = null,
  isActive = true,
  thresholdMode = "fixed",
  percentile = null,
  minValue = null,
  nameTemplate = null,
}) {
  const sql = `
    INSERT INTO categories
      (name, category_type, target_id, parameter, is_active,
       threshold_mode, percentile, min_value, name_template)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *
  `;
  const { rows: [category] } = await db.query(sql, [
    name, categoryType, targetId, parameter, isActive,
    thresholdMode, percentile, minValue, nameTemplate,
  ]);
  return category;
}

export async function getCategories() {
  const sql = `SELECT * FROM categories WHERE is_active = true`;
  const { rows: categories } = await db.query(sql);
  return categories;
}

export async function getCategoryById(id) {
  const sql = `SELECT * FROM categories WHERE id = $1`;
  const { rows: [category] } = await db.query(sql, [id]);
  return category;
}

// Stat-based category types: the column in vw_battler_stats_comprehensive they compare,
// and which battlers count when calculating a percentile ("participants").
// This is the only place these column names should appear.
const SEASON_MATCH_PARTICIPANTS = "in_season_wins + in_season_losses + in_season_draws > 0";
const statSources = {
  lifetime_wins:                { column: "lifetime_wins",         participants: "lifetime_matches > 0" },
  lifetime_matches:             { column: "lifetime_matches",      participants: "lifetime_matches > 0" },
  lifetime_points:              { column: "lifetime_points",       participants: "lifetime_appearances > 0" },
  lifetime_podcast_appearances: { column: "lifetime_appearances",  participants: "lifetime_appearances > 0" },
  season_wins:                  { column: "in_season_wins",        participants: SEASON_MATCH_PARTICIPANTS },
  season_losses:                { column: "in_season_losses",      participants: SEASON_MATCH_PARTICIPANTS },
  season_draws:                 { column: "in_season_draws",       participants: SEASON_MATCH_PARTICIPANTS },
  season_points:                { column: "in_season_points",      participants: "in_season_appearances > 0" },
  season_podcast_appearances:   { column: "in_season_appearances", participants: "in_season_appearances > 0" },
};

function utcDate() {
  return new Date().toISOString().slice(0, 10);
}

// category.id -> { date, promise }. A cutoff is reused for the whole UTC day so the
// grid built by GET /grid is checked by POST /grid with the same number.
// Cleared on restart; the daily-grid spec will store cutoffs in the grids row instead.
const thresholdCache = new Map();

async function calculatePercentile(category) {
  const source = statSources[category.category_type];
  if (!source) throw new Error(`category type ${category.category_type} does not support percentiles`);
  const { rows: [result] } = await db.query(
    `SELECT percentile_disc($1) WITHIN GROUP (ORDER BY ${source.column}) AS value
     FROM vw_battler_stats_comprehensive
     WHERE ${source.participants}`,
    [category.percentile]
  );
  if (result?.value === null || result?.value === undefined) {
    throw new Error(`no participants for percentile category ${category.id} (${category.category_type})`);
  }
  return Math.max(Math.floor(Number(result.value)), category.min_value ?? 1);
}

// The whole-number cutoff a category uses today. Fixed rows return `parameter` as-is
// (null for types that take no number).
export async function resolveThreshold(category) {
  if (category.threshold_mode !== "percentile") return category.parameter;

  const today = utcDate();
  const cached = thresholdCache.get(category.id);
  if (cached?.date === today) return cached.promise;

  const promise = calculatePercentile(category);
  thresholdCache.set(category.id, { date: today, promise });
  // Don't cache failures, so a category with no participants is retried later.
  promise.catch(() => {
    if (thresholdCache.get(category.id)?.promise === promise) thresholdCache.delete(category.id);
  });
  return promise;
}

// Adds `threshold` and `displayName` for the GET /grid response.
export async function describeCategory(category) {
  const threshold = await resolveThreshold(category);
  const displayName =
    category.name_template && threshold !== null
      ? category.name_template.replaceAll("{n}", threshold)
      : category.name;
  return { ...category, threshold, displayName };
}

// Turns a category into a SQL condition on battler `b`. Adds its value to `params`
// only if the generated SQL actually uses the placeholder (some categories take no value).
async function categoryCondition(category, params) {
  const generator = generateSql[category.category_type];
  if (!generator) throw new Error(`missing sql generator: ${category.category_type}`);
  const value = category.target_id ?? (await resolveThreshold(category));
  const placeholder = `$${params.length + 1}`;
  const { sql, param } = generator(value, placeholder);
  if (sql.includes(placeholder)) params.push(param);
  return sql;
}

// True if at least one battler satisfies both categories (restricted to `battlerId` if given)
async function hasMatch(rowCat, colCat, battlerId = null) {
  const params = battlerId === null ? [] : [battlerId];
  const idFilter = battlerId === null ? "" : "b.id = $1 AND";
  const rowSql = await categoryCondition(rowCat, params);
  const colSql = await categoryCondition(colCat, params);
  const query = `
    SELECT EXISTS (
      SELECT 1 FROM battlers b
      WHERE ${idFilter} (${rowSql}) AND (${colSql})
    ) AS has_match;
  `;
  const { rows: [result] } = await db.query(query, params);
  return result?.has_match ?? false;
}

// How many battlers satisfy a single category (used by the threshold report)
export async function countMatches(category) {
  const params = [];
  const condition = await categoryCondition(category, params);
  const { rows: [result] } = await db.query(
    `SELECT COUNT(*)::int AS count FROM battlers b WHERE ${condition}`,
    params
  );
  return result.count;
}

// Every row/column cell must have at least one valid battler
export async function isGridSolvable(rowCategories, colCategories) {
  for (const rowCat of rowCategories) {
    for (const colCat of colCategories) {
      if (!(await hasMatch(rowCat, colCat))) return false;
    }
  }
  return true;
}

export async function saveGrid(rowCategories, colCategories) {
  const sql = `INSERT INTO grids (rows, cols) VALUES ($1, $2) RETURNING *`;
  const { rows: [newGrid] } = await db.query(sql, [rowCategories, colCategories]);
  return newGrid;
}

export async function checkGuess(battlerId, rowCategoryId, colCategoryId) {
  const rowCat = await getCategoryById(rowCategoryId);
  const colCat = await getCategoryById(colCategoryId);
  if (!rowCat || !colCat) throw new Error("unknown category id");
  return hasMatch(rowCat, colCat, battlerId);
}

// SQL condition for a stat type: the battler's stat column >= the cutoff
function statAtLeast(categoryType) {
  const { column } = statSources[categoryType];
  return (value, placeholder) => ({
    sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.${column} >= ${placeholder})`,
    param: value,
  });
}

const generateSql = {
  ...Object.fromEntries(Object.keys(statSources).map((type) => [type, statAtLeast(type)])),

  current_top_8: (value, placeholder) => ({
    sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.in_season_rank <= ${placeholder})`,
    param: value, // 8
  }),

  // Rankings & Specials: #1 Clip on Podcast (Lifetime)
  number_one_clip_podcast: () => ({
    sql: `EXISTS (SELECT 1 FROM rbl_points p WHERE (p.battler_id1 = b.id OR p.battler_id2 = b.id) AND p.ranking = 1)`,
    param: null, // fixed condition, no value
  }),

  // Rankings & Specials: #1 Clip on Podcast (This Season)
  // Uses the latest season in rbl_points, so it updates without a seed change
  number_one_clip_podcast_season: () => ({
    sql: `EXISTS (SELECT 1 FROM rbl_points p WHERE (p.battler_id1 = b.id OR p.battler_id2 = b.id) AND p.season = (SELECT MAX(season) FROM rbl_points) AND p.ranking = 1)`,
    param: null, // fixed condition, no value
  }),

  // Location: battler's home city (target_id = cities.id)
  home_city: (value, placeholder) => ({
    sql: `b.city_id = ${placeholder}`,
    param: value,
  }),

  // Location: home city is in this division (target_id = divisions.id)
  division: (value, placeholder) => ({
    sql: `EXISTS (SELECT 1 FROM cities c WHERE c.id = b.city_id AND c.division_id = ${placeholder})`,
    param: value,
  }),

  // Location: battled in N+ distinct show cities (matches without a show city are ignored)
  cities_battled_in: (value, placeholder) => ({
    sql: `(SELECT count(DISTINCT s.city_id) FROM matches m JOIN shows s ON s.lineup_id = m.lineup_id
           WHERE (m.battler_1_id = b.id OR m.battler_2_id = b.id) AND s.city_id IS NOT NULL) >= ${placeholder}`,
    param: value,
  }),

  // Role: has hosted a lineup
  has_hosted: () => ({
    sql: `EXISTS (SELECT 1 FROM lineups l WHERE l.host_id = b.id)`,
    param: null,
  }),

  // Record: no losses with at least N battles
  undefeated: (value, placeholder) => ({
    sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
          AND v.lifetime_matches >= ${placeholder} AND v.lifetime_losses = 0)`,
    param: value,
  }),

  // Record: more wins than losses
  winning_record: () => ({
    sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
          AND v.lifetime_wins > v.lifetime_losses)`,
    param: null,
  }),

  // Record: win rate >= N percent, minimum 3 battles
  win_pct: (value, placeholder) => ({
    sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
          AND v.lifetime_matches >= 3 AND v.lifetime_wins * 100 >= ${placeholder} * v.lifetime_matches)`,
    param: value,
  }),

  // Record: N+ lifetime draws
  lifetime_draws: (value, placeholder) => ({
    sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
          AND v.lifetime_draws >= ${placeholder})`,
    param: value,
  }),
};
