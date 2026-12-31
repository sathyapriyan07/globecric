# GlobeCric rankings: current formula and proposed v2

## Existing implementation inspected

`RankingsPage` currently calculates ratings in the component from completed match scorecards fetched by `useLeagueRankings` in `useMatchQueries`. The query selects league-linked matches plus matches linked to a league team, then reads `match_innings`, `match_batting`, and `match_bowling`. Super overs are excluded.

The current score is an unbounded average per player innings:

- **Batting:** `100 × (0.55 × runs / league runs per innings + 0.30 × strike rate / league strike rate + 0.15 × boundaries / league boundaries) × match difficulty × opposition bowling factor × (1.04 if not out)`. Difficulty is league run rate divided by innings run rate, clamped to 0.75–1.25. Opposition bowling factor combines relative wickets per innings (60%) and relative economy (40%), clamped to 0.75–1.25.
- **Bowling:** `100 × (0.45 × wickets / league wickets per innings + 0.40 × league economy / player economy + 0.15 × expected conceded / actual conceded) × match scoring factor × opposition batting factor`. Match scoring factor is innings run rate divided by league run rate; opposition batting factor is the team's run rate divided by league run rate. Both are clamped to 0.75–1.25.
- **All-rounder:** arithmetic mean of batting and bowling ratings.

Current limitations found:

- Runs, strike rate, and boundaries overlap; economy and runs conceded overlap. The current weights count correlated signals more than once.
- Opposition strength includes the match being rated, so a score can change its own context adjustment.
- League baselines mix seasons. Periods use calendar years and have no season weighting.
- There are no participation thresholds, provisional labels, wicketkeeper rating, stored snapshots, or ranking movement.
- Rating values are not bounded to 100. The category sorter uses rating, while traditional stats are also shown as supporting details.
- Scorecard edits/imports invalidate scorecard/player queries, but do not maintain ranking snapshots.

## Proposed v2 calculation

Keep the current scorecard sources and league/team match-link behavior. Move calculations into a pure, versioned module. Calculate each season independently from completed, non-super-over scorecards, with metrics normalized to 0–100 percentiles among eligible players in the same competition and season.

For batting, use the component weights: run production 25%, batting average 20%, strike rate 20%, consistency 15%, boundary impact 10%, and match-winning impact 10%. Use per-innings or per-ball measures where participation volume would otherwise dominate. Consistency is the share of innings over a configurable format-specific contribution threshold. Boundary impact is boundary runs as a share of runs, so fours/sixes are not counted again as raw totals. Apply small-sample shrinkage before percentile ranking. Add bounded match-difficulty and opposition-bowling adjustments after the percentile composite.

For bowling, use wicket production 25%, economy 20%, bowling average 15%, bowling strike rate 15%, consistency 10%, and match-winning impact 15%. Economy, average, and strike rate are correlated; shrink their sample estimates and cap their combined run-prevention influence. Apply bounded match-scoring and opposition-batting adjustments after the percentile composite.

Derive opposition strength only from the opponent's other completed matches in the same season. Exclude the match being rated and shrink small opponent samples toward the competition-season baseline. Winning-match impact uses stored match results and scorecard contributions in wins; do not infer pressure or opportunity stats absent from the schema. Match difficulty uses innings scoring conditions relative to that season's environment. Final ratings stay within 0–100.

All-rounder is 50% batting and 50% bowling, and requires profile role `AR` plus minimum participation in both disciplines. Wicketkeeper is 65% batting and 35% keeping. Keeping uses scorecard-linked caught/stumped dismissals credited to a player whose profile role is `WK`; missed opportunities are not scored because the schema does not record keeper chances. If linked keeping events are absent, mark the category unavailable rather than fabricate a score.

Season uses only that season. Last 3 Years selects the three latest completed season labels, ordered by latest completed match date, with initial weights 50/30/20. Renormalize weights over seasons in which the player participated; a missing player season contributes no zero. Overall career score is 60% participation-weighted career rating, 20% peak season, 10% longevity, and 10% cross-season consistency. Discipline-specific overall scores use the same career construction on their discipline ratings.

Eligibility defaults are 3 batting innings, 3 bowling innings, 3 innings in both disciplines for all-rounders, and 3 batting innings plus linked keeping data for wicketkeepers. Keep below-threshold players visible as provisional and rank eligible players first. Make thresholds and component weights configurable.

## History and migration strategy

Use additive, versioned snapshot tables. Store calculation runs with competition, formula version, input fingerprint, and timestamp; store player/category/period rows with rating, rank, eligibility, component ratings, and supporting counts. A unique fingerprint prevents duplicate snapshots for unchanged scorecards. Scorecard edits/import updates change the fingerprint and produce a new snapshot after recalculation.

Do not rewrite scorecard rows or player career statistics during migration. Keep the existing formula available as v1 while v2 is calculated and compared. Only make v2 the default after tests and a real competition comparison pass. Public users read snapshots; only admins can create them. Historical movement compares the latest two runs for the same scope and formula version. A formula version change starts a new history series and does not overwrite earlier snapshots.
