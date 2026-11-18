import db from "#db/client"; 

export async function addCategory([name, categoryType, targetId, parameter, isActive]) {
    const sql = `
        INSERT INTO categories (name, category_type, target_id, parameter, is_active) 
        VALUES ($1, $2, $3, $4, $5)
    `;
const{rows:[category]} = await db.query(sql, [name, categoryType, targetId, parameter, isActive]);
return category
}


export async function getCategories(){
    const sql = `SELECT * FROM categories`;
    const {rows: categories } = await  db.query(sql)
    return categories;
}

export async function getCategoryById(id){
    const sql = `SELECT * FROM categories WHERE id = $1`;
    const {rows: [category] } = await  db.query(sql, [id])
    return category;
}

// Turns a category into a SQL condition on battler `b`. Adds its value to `params`
// only if the generated SQL actually uses the placeholder (some categories take no value).
function categoryCondition(category, params) {
  const generator = generateSql[category.category_type];
  if (!generator) throw new Error(`missing sql generator: ${category.category_type}`);
  const placeholder = `$${params.length + 1}`;
  const { sql, param } = generator(category.target_id || category.parameter, placeholder);
  if (sql.includes(placeholder)) params.push(param);
  return sql;
}

// True if at least one battler satisfies both categories (restricted to `battlerId` if given)
async function hasMatch(rowCat, colCat, battlerId = null) {
  const params = battlerId === null ? [] : [battlerId];
  const idFilter = battlerId === null ? "" : "b.id = $1 AND";
  const rowSql = categoryCondition(rowCat, params);
  const colSql = categoryCondition(colCat, params);
  const query = `
    SELECT EXISTS (
      SELECT 1 FROM battlers b
      WHERE ${idFilter} (${rowSql}) AND (${colSql})
    ) AS has_match;
  `;
  const { rows: [result] } = await db.query(query, params);
  return result?.has_match ?? false;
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



const generateSql = {
    lifetime_wins: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.lifetime_wins >= ${placeholder})`,
        param: parameter
    }),

    lifetime_points: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.lifetime_points >= ${placeholder})`,
        param: parameter
    }),

    lifetime_matches: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.lifetime_matches >= ${placeholder})`,
        param: parameter
    }),

    lifetime_podcast_appearances: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.lifetime_appearances >= ${placeholder})`,
        param: parameter
    }),

    season_wins: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_in_season v WHERE v.battler_id = b.id AND v.in_season_wins >= ${placeholder})`,
        param: parameter
    }),

    season_losses: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_in_season v WHERE v.battler_id = b.id AND v.in_season_losses >= ${placeholder})`,
        param: parameter
    }),

    season_draws: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_in_season v WHERE v.battler_id = b.id AND v.in_season_draws >= ${placeholder})`,
        param: parameter
    }),       
        
    season_podcast_appearances: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.in_season_appearances >= ${placeholder})`,
        param: parameter
    }),       

    season_points: (parameter, placeholder) => ({
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.in_season_points >= ${placeholder})`,
        param: parameter
    }),
    current_top_8: (parameter, placeholder) => ({
        // Assumes your season view has a rank column (e.g., v.rank or v.season_rank)
        sql: `EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id AND v.rank <= ${placeholder})`,
        param: parameter // Will pass 8
    }),

    // Rankings & Specials: #1 Clip on Podcast (Lifetime)
    number_one_clip_podcast: (parameter, placeholder) => ({
        // Assumes a table tracking podcast clips/rankings
        sql: `EXISTS (SELECT 1 FROM rbl_points p WHERE (p.battler_id1 = b.id OR p.battler_id2 = b.id) AND p.ranking = 1)`,
        param: null // No parameter needed since it's a fixed condition
    }),

    // Rankings & Specials: #1 Clip on Podcast (This Season)
    number_one_clip_podcast_season: (parameter, placeholder) => ({
        // Assumes podcast clips have a season flag or filter
        sql: `EXISTS (SELECT 1 FROM rbl_points p WHERE (p.battler_id1 = b.id OR p.battler_id2 = b.id) AND p.season = ${placeholder} AND p.ranking = 1)`,
        param: parameter // should be 4, current season num
    })
};

