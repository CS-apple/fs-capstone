# Spec: Category Expansion

**Status:** Draft · **Date:** 2026-11-30 · **Area:** server (`server/`), seed data
**Depends on:** [category-thresholds.md](category-thresholds.md) (schema columns, unique-type rule)

## 1. Summary
Today there are 12 `category_type`s, and all of them are stat counts. A 3x3 grid
needs six headers with **different** types, and they also need to cross each
other in ways that have answers. This spec adds new types based on location,
role and match record. Each one adds a different kind of category, not another
count threshold. Every new type was checked against the local data, and only
types with enough coverage are included.

## 2. Scope
**In scope:** new `generateSql` entries, seed rows, a coverage rule, and a
coverage report.
**Out of scope:** percentile behavior (see the thresholds spec), the 3x3 change,
and frontend changes. Headers already show `name`/`displayName`.

## 3. Coverage rule
A seeded category row must match at least **20 battlers** on the current data.
That is the same bar the threshold report uses. Rows below it are not seeded, or
are seeded with `is_active = false`.

## 4. New category types
Coverage was measured on the local DB on 2026-11-30.

| # | category_type | Example name | Uses | Coverage | Settings |
|---|---|---|---|---|---|
| 1 | `home_city` | "From Cleveland" | `target_id` = city id | 20 cities have ≥ 20 active battlers (largest has 198) | fixed |
| 2 | `division` | "East Division" | `target_id` = division id | 4 divisions, 165–466 battlers each | fixed |
| 3 | `cities_battled_in` | "Battled in 2+ cities" | `parameter` = N | ≥ 2: 166, ≥ 3: 47 | fixed (2, 3) |
| 4 | `has_hosted` | "Has hosted a show" | none | 77 | fixed |
| 5 | `undefeated` | "Undefeated (2+ battles)" | `parameter` = min battles | 127 at 2 | fixed (2) |
| 6 | `winning_record` | "Winning record" | none | 487 | fixed |
| 7 | `win_pct` | "60%+ win rate (3+ battles)" | `parameter` = percent | 130 at 60% | fixed (60) |
| 8 | `lifetime_draws` | "Has had a draw" | `parameter` = N | 26 at 1 | fixed (1) |

### SQL conditions to add to `generateSql`
All of these follow the current pattern: an `EXISTS`/boolean condition on the
battler `b`, with `${placeholder}` used only when a parameter is needed.

```sql
-- home_city
b.city_id = ${placeholder}

-- division
EXISTS (SELECT 1 FROM cities c WHERE c.id = b.city_id AND c.division_id = ${placeholder})

-- cities_battled_in
(SELECT count(DISTINCT s.city_id) FROM matches m JOIN shows s ON s.lineup_id = m.lineup_id
 WHERE (m.battler_1_id = b.id OR m.battler_2_id = b.id) AND s.city_id IS NOT NULL) >= ${placeholder}

-- has_hosted
EXISTS (SELECT 1 FROM lineups l WHERE l.host_id = b.id)

-- undefeated
EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
        AND v.lifetime_matches >= ${placeholder} AND v.lifetime_losses = 0)

-- winning_record
EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
        AND v.lifetime_wins > v.lifetime_losses)

-- win_pct  (minimum of 3 battles is fixed in the SQL)
EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
        AND v.lifetime_matches >= 3 AND v.lifetime_wins * 100 >= ${placeholder} * v.lifetime_matches)

-- lifetime_draws
EXISTS (SELECT 1 FROM vw_battler_stats_comprehensive v WHERE v.battler_id = b.id
        AND v.lifetime_draws >= ${placeholder})
```

Notes:
- `categoryCondition` currently passes `target_id || parameter` as the single
  value. `home_city` and `division` use `target_id`, and the others use
  `parameter`, so that still works.
- About 6% of matches (102 of 1,798) have no show city, so `cities_battled_in`
  slightly undercounts. That's acceptable.

### Seed rows
- **home_city:** one row for each city with ≥ 20 active battlers (20 today).
  Don't hard-code a list. Generate the rows in the seed script from a query:
  `SELECT c.id, c.name FROM cities c JOIN battlers b ... WHERE lifetime_matches > 0 GROUP BY ... HAVING count(*) >= 20`.
  This replaces the commented-out city rows in `grid-categories-seed.js`.
- **division:** one row per division, generated from `divisions`.
- **The others:** the fixed rows shown in the table above.

## 5. Considered and excluded
| Idea | Reason |
|---|---|
| Has judged (`judge_tables`) | The table is empty (0 rows). |
| Badges (`badges`, `user_badges`) | Empty. |
| Ranking history (`overall_rankings`) | Empty. Revisit if RBL fills it in. |
| "Battled vs X" (by opponent) | Too many possible targets and each covers very few battlers. Revisit later as a curated list of famous opponents. |
| "Battled in {city}" | Overlaps heavily with `home_city`. `cities_battled_in` covers travel instead. |
| Podcast clip in a visiting city | `rbl_points.visiting_city` matched 0 battlers. |
| Gender / race columns | Excluded on purpose. Identity-based categories aren't appropriate trivia. |
| WRBL (`cities.wrbl`, 673 battlers) | Needs RBL to confirm what the flag means and how to name it. See open questions. |

## 6. Effect on variety
This takes us from 12 to 20 distinct types, and about 12 of them are not
stat-count types. That is enough for six unique types per 3x3 grid, with room
for different grids each day.

Some pairs are related, for example `home_city` × `division`. Cleveland is
always in the same division, so that cell is either impossible or trivial. The
solvability check rejects impossible pairs. Trivial ones are allowed for now
(see open questions).

## 7. Acceptance criteria
- [ ] All 8 new types have `generateSql` entries and work in `hasMatch`.
- [ ] The seed creates city and division rows from queries, not hard-coded ids.
- [ ] Every active seeded row matches at least 20 battlers. The threshold report
      from the thresholds spec, which also covers these types, shows this.
- [ ] `GET /grid` succeeds 20 times in a row, and grids include non-stat types.
- [ ] `POST /grid` gives the right answer for one known-correct and one
      known-wrong battler for each new type. Check them by hand with psql.

## 8. Verification
- Run `npm run db:grid-categories-seed`, then `npm run db:threshold-report`.
- `curl localhost:3000/grid` about 10 times and check which types appear.
- For each new type, pick a battler with psql that matches and one that
  doesn't, then `curl -X POST /grid` with both.

## 9. Files touched
- `server/db/queries/grid-categories.js`: 8 new `generateSql` entries.
- `server/db/grid-categories-seed.js`: new rows, and city/division rows built
  from queries.

## 10. Open questions
1. **WRBL:** what does `cities.wrbl` mean, and would "WRBL battler" make a good
   category? Ask RBL.
2. Should related pairs like `home_city` × `division` be blocked using a
   `category_group` column? Defer this until we see it happen in practice.
3. Should "Battled vs X" come back later as a hand-picked list of famous
   opponents?
4. Should city rows be capped so a big city doesn't show up too often? Today
   each city counts as one row, so all cities are equally likely to be picked.
   
   **Decision (2026-12-02):** Keep the current row-first picking for now. We
   considered picking the type first, then a row within it, with per-type weights.
   It would give every type an equal share and make cities much rarer, which
   changes variety and reroll rates. We chose not to change it yet. Revisit if
   `home_city` dominates grids in practice or when the 3x3 change lands.
