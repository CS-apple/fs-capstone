# Spec: Percentile-Based Category Thresholds

**Status:** Draft · **Date:** 2026-11-30 · **Area:** server (`server/`), DB (`categories` table)
**Depends on:** nothing · **Blocks:** [categories-expansion.md](categories-expansion.md)

## 1. Summary
Stat categories such as "Lifetime wins ≥ 10" store a fixed number in
`categories.parameter`. As careers get longer those numbers go stale, and many of
them are already too high to be useful. This spec lets a category store a
**percentile** ("top 10% by lifetime wins") instead. The server turns that
percentile into a whole-number cutoff from the current data whenever it builds a
grid or checks a guess.

## 2. Problem (measured 2026-11-30, local DB)
The distributions below count only battlers with at least one match (or podcast
appearance, for points).

| Stat | Max | p50 | p75 | p90 | p95 | Current fixed thresholds |
|---|---|---|---|---|---|---|
| lifetime_wins | 17 | 1 | 1 | 3 | 5 | 7 / 10 / 13 |
| lifetime_matches | 31 | 1 | 3 | 6 | 9 | 10 / 20 / 25 |
| lifetime_points | 68 | 6 | 10 | 19 | 28 | 25 / 50 / 60 |

Nearly every current threshold is above the 95th percentile. Each of those
categories matches only a few battlers, so two of them rarely share anyone and
`GET /grid` has to reroll many times. This gets worse at 3x3.

## 3. Scope
**In scope**
- New columns on `categories` to describe how its cutoff is set.
- A server helper that turns a percentile into a whole-number cutoff.
- A cutoff that stays the same for a whole UTC day, so the cutoff used to build a
  grid is the same one used to check its guesses.
- The calculated name ("5+ Lifetime Wins") returned in the `GET /grid` response.
- Re-seeding the stat categories as percentile tiers.
- Two small generator fixes the tiers make necessary: ignore inactive rows, and
  never put the same `category_type` in a grid twice.

**Out of scope**
- New category types (see [categories-expansion.md](categories-expansion.md)).
- Storing a grid per day. The daily-grid spec will save each header's resolved
  cutoff in the `grids` row. Until then, the daily cache in §5.3 keeps cutoffs
  stable.
- Changing the grid to 3x3.
- Frontend changes beyond showing `displayName` (§5.4).

## 4. Schema changes
Add to `categories` in `server/db/grid-game.sql`, and as an `ALTER TABLE` for
existing databases:

| Column | Type | Default | Meaning |
|---|---|---|---|
| `threshold_mode` | `VARCHAR(20) NOT NULL` | `'fixed'` | `'fixed'` uses `parameter` as-is. `'percentile'` calculates the cutoff. |
| `percentile` | `NUMERIC(4,3)` | `NULL` | Required when mode is `percentile`. `0.90` means a battler must be at or above the 90th percentile, i.e. the top 10%. |
| `min_value` | `INT` | `NULL` | The lowest the calculated cutoff can be, e.g. `2` so a category never becomes "1+ win". |
| `name_template` | `VARCHAR(255)` | `NULL` | A display name with `{n}` replaced by the cutoff, e.g. `"{n}+ Lifetime Wins"`. If NULL, use `name`. |

Also add `CHECK (threshold_mode IN ('fixed','percentile'))` and
`CHECK (threshold_mode <> 'percentile' OR percentile BETWEEN 0 AND 1)`.

Existing rows default to `'fixed'`, so nothing changes until they are re-seeded.

## 5. Behavior

### 5.1 The stat source map
In `server/db/queries/grid-categories.js`, add a `statSources` map from each
percentile-capable `category_type` to its column and the battlers it counts
("participants"). All columns come from `vw_battler_stats_comprehensive`. That
view already has the in-season win/loss/draw columns, so stop using
`vw_battler_stats_in_season`.

| category_type | Column | Battlers counted |
|---|---|---|
| lifetime_wins | `lifetime_wins` | `lifetime_matches > 0` |
| lifetime_matches | `lifetime_matches` | `lifetime_matches > 0` |
| lifetime_points | `lifetime_points` | `lifetime_appearances > 0` |
| lifetime_podcast_appearances | `lifetime_appearances` | `lifetime_appearances > 0` |
| season_wins | `in_season_wins` | `in_season_wins + in_season_losses + in_season_draws > 0` |
| season_losses | `in_season_losses` | same as season_wins |
| season_points | `in_season_points` | `in_season_appearances > 0` |
| season_podcast_appearances | `in_season_appearances` | `in_season_appearances > 0` |

Counting only active battlers matters: about 575 of the 1,920 battlers have no
matches, and including them would drag every percentile down toward 0.

The existing `generateSql` entries for these types should read the column from
`statSources`, so each column name is written in only one place.

### 5.2 Calculating a cutoff
Add `resolveThreshold(category)`, which returns a whole number:

1. If `threshold_mode = 'fixed'`, return `parameter` unchanged. Types that don't
   take a number (`number_one_clip_podcast`, `number_one_clip_podcast_season`) are
   not affected.
2. If `threshold_mode = 'percentile'`, run:
   ```sql
   SELECT percentile_disc($1) WITHIN GROUP (ORDER BY <column>) AS value
   FROM vw_battler_stats_comprehensive
   WHERE <participant filter>
   ```
   Use `percentile_disc`, not `percentile_cont`, so the result is a value some
   battler actually has. That keeps the cutoff a whole number and guarantees at
   least one battler meets it.
3. Round down to an integer, because points are `numeric`.
4. Apply the floor: `Math.max(value, min_value ?? 1)`.
5. If no battlers are counted (e.g. right after a new season starts) or the
   query returns NULL, throw. Generation already catches errors and rerolls, so
   that category is simply skipped.

`categoryCondition` then uses the cutoff from `resolveThreshold`, not
`category.parameter`. The comparison stays `column >= cutoff`, so tied battlers
all qualify.

### 5.3 Keeping cutoffs stable for the day
`checkGuess` loads categories by id and must use the **same** cutoff that was
used to build the grid.

- Cache each resolved cutoff in memory by `category.id`, together with the
  current UTC date (`YYYY-MM-DD`).
- An entry is valid only while the UTC date is the same. On a new day,
  recalculate.
- Both `isGridSolvable` and `checkGuess` read from this cache.

This keeps a cutoff fixed for the whole day, even if new matches are recorded
during it, without trusting any number sent by the client. A server restart
clears the cache. That is acceptable for now because cutoffs move slowly, and
the daily-grid spec will replace the cache with values stored in the `grids` row.

### 5.4 API response
In each category object returned by `GET /grid`, add:
- `threshold`: the resolved cutoff, or `null` for types that take no number.
- `displayName`: `name_template` with `{n}` replaced, or `name` if there is no template.

On the frontend, show `displayName` as the header text, falling back to `name`.
That is the only frontend change. Do not add or remove any other fields.

### 5.5 Generator fixes
In `server/api/grid.js` and `getCategories`:
- `getCategories` adds `WHERE is_active = true`. Today it ignores the flag.
- `generateGrid` never puts two categories with the same `category_type` in one
  grid. Without this, a row "3+ wins" could cross a column "5+ wins", which is
  pointless. This is also an agreed project rule (PROJECT_CONTEXT, 2026-11-17).
  Draw the rows first, then choose columns only from types not yet used.

## 6. Seed changes
In `server/db/grid-categories-seed.js`, replace the three fixed rows per stat
type with **two percentile tiers** per type:

| category_type | Tier "regular" | Tier "elite" | min_value | name_template |
|---|---|---|---|---|
| lifetime_wins | 0.75 | 0.95 | 2 | `{n}+ Lifetime Wins` |
| lifetime_matches | 0.75 | 0.95 | 3 | `{n}+ Lifetime Battles` |
| lifetime_points | 0.75 | 0.95 | 5 | `{n}+ Lifetime Podcast Points` |
| lifetime_podcast_appearances | 0.75 | 0.95 | 2 | `{n}+ Podcast Appearances` |
| season_wins | 0.75 | 0.95 | 2 | `{n}+ Wins This Season` |
| season_losses | 0.75 | 0.95 | 2 | `{n}+ Losses This Season` |
| season_points | 0.75 | 0.95 | 5 | `{n}+ Podcast Points This Season` |
| season_podcast_appearances | 0.75 | 0.95 | 2 | `{n}+ Podcast Appearances This Season` |

Rows that stay `fixed`: `season_draws` (1), `current_top_8` (8),
`number_one_clip_podcast`, and `number_one_clip_podcast_season`.

`number_one_clip_podcast_season` takes no parameter. Its SQL compares
`rbl_points.season` to `(SELECT MAX(season) FROM rbl_points)`, so the current
season is the latest one in the data and no longer needs a seed change. Its seed
row has no `parameter`. Any existing row that still stores `parameter = 4` is
ignored by the SQL.

`addCategory` must accept the new columns. Change its argument to an object so
the positional array doesn't keep growing.

The tier values are a starting point. Adjust them using the check in §8. With
today's data, p75 of lifetime wins is 1, so the `min_value` of 2 sets that
cutoff.

## 7. Acceptance criteria
- [ ] The `categories` table has the four new columns and checks. Existing rows
      default to `fixed` and still work.
- [ ] `resolveThreshold` returns `parameter` for fixed rows. For percentile rows
      it returns `max(floor(percentile_disc), min_value)`, counting only the
      battlers listed in §5.1.
- [ ] A percentile row with no counted battlers throws, and generation skips it.
- [ ] A category's cutoff is the same in `GET /grid` and in `POST /grid` on the
      same UTC day.
- [ ] `GET /grid` returns `threshold` and `displayName` for each header, and the
      grid UI shows `displayName`.
- [ ] Inactive categories are never chosen.
- [ ] No grid contains the same `category_type` twice.
- [ ] Each stat column name appears only once, in `statSources`.
- [ ] Out of 20 consecutive `GET /grid` calls, all succeed. Log the average
      number of attempts; it should be lower than with the current seed.

## 8. Verification
- Add a dev script, `npm run db:threshold-report`, that prints each active
  category's `displayName`, cutoff, and how many battlers meet it. Every row
  should match at least about 20 battlers.
- `curl localhost:3000/grid` several times and check `threshold`/`displayName`.
- `curl -X POST localhost:3000/grid` with a battler just above and just below a
  header's cutoff, and check the `correct` result.
- `cd grid && npm run lint && npm run build`.

## 9. Files touched
- `server/db/grid-game.sql`: new columns and checks.
- `server/db/queries/grid-categories.js`: `statSources`, `resolveThreshold`, the
  daily cache, `categoryCondition`, the `getCategories` filter, and the
  `addCategory` signature.
- `server/api/grid.js`: unique `category_type` per grid, and the response fields.
- `server/db/grid-categories-seed.js`: tier rows.
- `grid/src/grid/GridBoard.jsx` (or wherever headers are drawn): use `displayName`.
- `server/package.json`: the `db:threshold-report` script.

## 10. Open questions
1. Should tiers be weighted, e.g. "elite" chosen less often?
2. During the first weeks after March 1, season stats are thin. Is
   `min_value` + throw + skip enough, or should season categories be turned off
   until N battlers are active?
3. Should we round to friendlier numbers (e.g. points to the nearest 5)? This
   spec keeps whatever value the data gives.
