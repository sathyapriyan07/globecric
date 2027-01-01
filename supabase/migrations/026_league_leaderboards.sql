create or replace function public.get_league_leaderboards(p_league_id uuid)
returns table (
  metric_key text,
  player_id uuid,
  player_name text,
  image_url text,
  card_image_url text,
  metric_value numeric,
  display_value text,
  rank_position integer
)
language sql
stable
security invoker
set search_path = public
as $$
  with league_matches as (
    select m.id
    from public.matches m
    where m.status = 'Completed'
      and (
        m.league_id = p_league_id
        or m.home_team_id in (select t.id from public.teams t where t.league_id = p_league_id)
        or m.away_team_id in (select t.id from public.teams t where t.league_id = p_league_id)
      )
  ),
  batting_innings as (
    select
      b.player_id,
      b.player_name,
      coalesce(b.player_id::text, lower(regexp_replace(trim(b.player_name), '\s+', ' ', 'g'))) as player_key,
      b.innings_id,
      sum(b.runs)::numeric as runs,
      sum(b.fours)::numeric as fours,
      sum(b.sixes)::numeric as sixes,
      bool_or(b.is_not_out) as is_not_out
    from public.match_batting b
    join league_matches lm on lm.id = b.match_id
    join public.match_innings i on i.id = b.innings_id and not i.super_over
    where not b.did_not_bat
    group by b.player_id, b.player_name, coalesce(b.player_id::text, lower(regexp_replace(trim(b.player_name), '\s+', ' ', 'g'))), b.innings_id
  ),
  batting_players as (
    select
      player_id,
      player_key,
      min(player_name) as player_name,
      sum(runs) as runs,
      sum(fours) as fours,
      sum(sixes) as sixes,
      count(*) filter (where is_not_out) as not_outs,
      count(*) filter (where runs = 0 and not is_not_out) as ducks,
      count(*) filter (where runs >= 100) as hundreds,
      count(*) filter (where runs >= 50 and runs < 100) as fifties,
      max(runs) as highest_score,
      max(fours) as most_fours_in_innings,
      max(sixes) as most_sixes_in_innings,
      max(fours + sixes) as most_boundaries_in_innings
    from batting_innings
    group by player_id, player_key
  ),
  bowling_innings as (
    select
      b.player_id,
      b.player_name,
      coalesce(b.player_id::text, lower(regexp_replace(trim(b.player_name), '\s+', ' ', 'g'))) as player_key,
      b.innings_id,
      sum(b.wickets)::numeric as wickets,
      sum(b.runs_conceded)::numeric as runs_conceded
    from public.match_bowling b
    join league_matches lm on lm.id = b.match_id
    join public.match_innings i on i.id = b.innings_id and not i.super_over
    group by b.player_id, b.player_name, coalesce(b.player_id::text, lower(regexp_replace(trim(b.player_name), '\s+', ' ', 'g'))), b.innings_id
  ),
  bowling_players as (
    select
      player_id,
      player_key,
      min(player_name) as player_name,
      sum(wickets) as wickets,
      count(*) filter (where wickets >= 5) as five_wickets,
      count(*) filter (where wickets = 4) as four_wickets,
      count(*) filter (where wickets = 3) as three_wickets
    from bowling_innings
    group by player_id, player_key
  ),
  best_bowling as (
    select distinct on (player_key)
      player_id, player_key, player_name, wickets, runs_conceded
    from bowling_innings
    order by player_key, wickets desc, runs_conceded asc
  ),
  delivery_progress as (
    select
      d.batter_player_id as player_id,
      d.batter_name as player_name,
      coalesce(d.batter_player_id::text, lower(regexp_replace(trim(d.batter_name), '\s+', ' ', 'g'))) as player_key,
      d.innings_id,
      sum(d.runs_batter) over (
        partition by d.innings_id, coalesce(d.batter_player_id::text, lower(regexp_replace(trim(d.batter_name), '\s+', ' ', 'g')))
        order by d.over_number, d.ball_number, d.id rows between unbounded preceding and current row
      ) as running_runs,
      sum(case when d.extras_type ~* '(wide|no[ _-]?ball|non[ _-]?accountable|dead[ _-]?ball)' then 0 else 1 end) over (
        partition by d.innings_id, coalesce(d.batter_player_id::text, lower(regexp_replace(trim(d.batter_name), '\s+', ' ', 'g')))
        order by d.over_number, d.ball_number, d.id rows between unbounded preceding and current row
      ) as balls_faced
    from public.match_deliveries d
    join league_matches lm on lm.id = d.match_id
    join public.match_innings i on i.id = d.innings_id and not i.super_over
    join batting_innings bi
      on bi.innings_id = d.innings_id
      and bi.player_key = coalesce(d.batter_player_id::text, lower(regexp_replace(trim(d.batter_name), '\s+', ' ', 'g')))
      and bi.runs >= 50
  ),
  milestone_innings as (
    select
      player_id,
      player_key,
      min(player_name) as player_name,
      min(balls_faced) filter (where running_runs >= 50) as fifty_balls,
      min(balls_faced) filter (where running_runs >= 100) as hundred_balls
    from delivery_progress
    group by player_id, player_key, innings_id
  ),
  milestones as (
    select
      player_id,
      player_key,
      min(player_name) as player_name,
      min(fifty_balls) as fastest_fifty,
      min(hundred_balls) as fastest_hundred
    from milestone_innings
    group by player_id, player_key
  ),
  raw_metrics as (
    select player_id, player_key, player_name, 'runs'::text as metric_key, runs as metric_value, runs::text as display_value from batting_players
    union all select player_id, player_key, player_name, 'wickets', wickets, wickets::text from bowling_players
    union all select player_id, player_key, player_name, 'hundreds', hundreds, hundreds::text from batting_players
    union all select player_id, player_key, player_name, 'fifties', fifties, fifties::text from batting_players
    union all select player_id, player_key, player_name, 'fours', fours, fours::text from batting_players
    union all select player_id, player_key, player_name, 'sixes', sixes, sixes::text from batting_players
    union all select player_id, player_key, player_name, 'not_outs', not_outs, not_outs::text from batting_players
    union all select player_id, player_key, player_name, 'highest_score', highest_score, highest_score::text from batting_players
    union all select player_id, player_key, player_name, 'ducks', ducks, ducks::text from batting_players
    union all select player_id, player_key, player_name, 'five_wickets', five_wickets, five_wickets::text from bowling_players
    union all select player_id, player_key, player_name, 'four_wickets', four_wickets, four_wickets::text from bowling_players
    union all select player_id, player_key, player_name, 'three_wickets', three_wickets, three_wickets::text from bowling_players
    union all select player_id, player_key, player_name, 'fastest_50', fastest_fifty, fastest_fifty::text || ' balls' from milestones where fastest_fifty is not null
    union all select player_id, player_key, player_name, 'fastest_100', fastest_hundred, fastest_hundred::text || ' balls' from milestones where fastest_hundred is not null
    union all select player_id, player_key, player_name, 'most_sixes_in_innings', most_sixes_in_innings, most_sixes_in_innings::text from batting_players
    union all select player_id, player_key, player_name, 'most_fours_in_innings', most_fours_in_innings, most_fours_in_innings::text from batting_players
    union all select player_id, player_key, player_name, 'most_boundaries_in_innings', most_boundaries_in_innings, most_boundaries_in_innings::text from batting_players
    union all select player_id, player_key, player_name, 'best_bowling', (wickets * 100000 - runs_conceded), wickets::text || '/' || runs_conceded::text from best_bowling
  ),
  ranked as (
    select
      rm.*,
      row_number() over (
        partition by rm.metric_key
        order by
          case when rm.metric_key in ('fastest_50', 'fastest_100') then rm.metric_value end asc nulls last,
          case when rm.metric_key not in ('fastest_50', 'fastest_100') then rm.metric_value end desc nulls last,
          rm.player_name asc
      ) as rank_position
    from raw_metrics rm
    where rm.metric_value > 0
  )
  select
    r.metric_key,
    r.player_id,
    r.player_name,
    p.image_url,
    p.card_image_url,
    r.metric_value,
    r.display_value,
    r.rank_position::integer
  from ranked r
  left join public.players p on p.id = r.player_id
  where r.rank_position <= 5
  order by r.metric_key, r.rank_position;
$$;

grant execute on function public.get_league_leaderboards(uuid) to anon, authenticated;
