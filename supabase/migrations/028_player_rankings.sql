alter table public.leagues
  add column if not exists ranking_weight numeric(4, 3) not null default 1.000
    check (ranking_weight between 0.500 and 1.500);

update public.leagues
set ranking_weight = case upper(code)
  when 'IPL' then 1.000
  when 'BBL' then 0.900
  when 'SA20' then 0.900
  when 'MLC' then 0.900
  else ranking_weight
end
where upper(code) in ('IPL', 'BBL', 'SA20', 'MLC');

create table if not exists public.player_rankings (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  format text not null check (format in ('T20', 'T20I')),
  category text not null check (category in ('batting', 'bowling', 'all_rounder')),
  scope text not null,
  period_type text not null,
  period_label text not null,
  rank_position integer not null check (rank_position > 0),
  previous_rank integer,
  rating numeric(6, 2) not null check (rating between 0 and 1000),
  rating_delta numeric(7, 2),
  matches_played integer not null check (matches_played >= 0),
  primary_stat_label text not null,
  secondary_stat_label text not null,
  form_last_5 jsonb not null default '[]'::jsonb,
  calculated_at timestamptz not null default now(),
  unique (player_id, format, category, scope, period_type)
);

create index if not exists idx_player_rankings_lookup
  on public.player_rankings (format, category, scope, period_type, rank_position);

alter table public.player_rankings enable row level security;

drop policy if exists "player_rankings_select_all" on public.player_rankings;
create policy "player_rankings_select_all"
  on public.player_rankings for select
  using (true);

grant select on public.player_rankings to anon, authenticated;

create or replace function public.player_rank_metric_score(
  p_value numeric,
  p_mean numeric,
  p_stddev numeric,
  p_invert boolean default false
)
returns numeric
language sql
immutable
set search_path = public
as $$
  select case
    when p_value is null or p_stddev is null or p_stddev <= 0 then 500.00
    else round(
      greatest(
        50.00,
        least(
          1000.00,
          500.00
            + (case when p_invert then -1.00 else 1.00 end)
              * (p_value - p_mean) / p_stddev * 150.00
        )
      ),
      2
    )
  end;
$$;

revoke all on function public.player_rank_metric_score(numeric, numeric, numeric, boolean)
  from public, anon, authenticated;

create or replace function public.get_player_ranking_periods(
  p_format text,
  p_scope text
)
returns table (period_type text, period_label text)
language sql
stable
security invoker
set search_path = public
as $$
  select r.period_type, r.period_label
  from public.player_rankings r
  where r.format = upper(trim(p_format))
    and r.scope = p_scope
  group by r.period_type, r.period_label
  order by
    case
      when r.period_type = 'current' then 0
      when r.period_type like 'season_%' then 1
      when r.period_type = 'all_time' then 2
      else 3
    end,
    r.period_label desc;
$$;

grant execute on function public.get_player_ranking_periods(text, text)
  to anon, authenticated;

create or replace function public.refresh_player_rankings()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows_written integer := 0;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Only administrators can refresh player rankings';
  end if;

  create temporary table tmp_player_rankings (
    player_id uuid not null,
    format text not null,
    category text not null,
    scope text not null,
    period_type text not null,
    period_label text not null,
    rank_position integer not null,
    rating numeric(6, 2) not null,
    matches_played integer not null,
    primary_stat_label text not null,
    secondary_stat_label text not null,
    form_last_5 jsonb not null,
    primary key (player_id, format, category, scope, period_type)
  ) on commit drop;

  with match_dimensions as (
    select
      m.id as match_id,
      upper(trim(m.format)) as format,
      m.match_date,
      nullif(trim(m.season), '') as season_label,
      coalesce(m.league_id, home_team.league_id, away_team.league_id) as league_id,
      coalesce(league.ranking_weight, 1.000)::numeric as league_weight
    from public.matches m
    left join public.teams home_team on home_team.id = m.home_team_id
    left join public.teams away_team on away_team.id = m.away_team_id
    left join public.leagues league
      on league.id = coalesce(m.league_id, home_team.league_id, away_team.league_id)
    where m.status = 'Completed'
      and upper(trim(m.format)) in ('T20', 'T20I')
  ),
  scoped_matches as (
    select md.*, 'all_leagues'::text as scope, md.league_weight as scope_weight
    from match_dimensions md
    union all
    select
      md.*,
      'league:' || md.league_id::text as scope,
      1.000::numeric as scope_weight
    from match_dimensions md
    where md.league_id is not null
  ),
  period_matches as (
    select
      sm.*,
      'all_time'::text as period_type,
      'All-time'::text as period_label,
      sm.scope_weight as stat_weight,
      case when sm.scope = 'all_leagues' then sm.league_weight else 1.000 end as league_factor
    from scoped_matches sm
    union all
    select
      sm.*,
      'current'::text,
      'Last 12 months'::text,
      sm.scope_weight * exp(-0.002 * greatest(current_date - sm.match_date, 0))::numeric,
      case when sm.scope = 'all_leagues' then sm.league_weight else 1.000 end
    from scoped_matches sm
    where sm.match_date >= current_date - interval '365 days'
    union all
    select
      sm.*,
      'season_' || lower(regexp_replace(sm.season_label, '[^a-zA-Z0-9]+', '_', 'g')),
      sm.season_label,
      sm.scope_weight,
      case when sm.scope = 'all_leagues' then sm.league_weight else 1.000 end
    from scoped_matches sm
    where sm.season_label is not null
  ),
  batting_match_stats as (
    select
      b.player_id,
      b.match_id,
      min(b.player_name) as player_name,
      count(*)::integer as innings_played,
      sum(b.runs)::numeric as runs,
      sum(b.balls)::numeric as balls,
      sum(b.fours)::numeric as fours,
      sum(b.sixes)::numeric as sixes,
      count(*) filter (where not b.is_not_out)::numeric as dismissals
    from public.match_batting b
    join public.match_innings i on i.id = b.innings_id
    where b.player_id is not null
      and not b.did_not_bat
      and not i.super_over
    group by b.player_id, b.match_id
  ),
  bowling_match_stats as (
    select
      b.player_id,
      b.match_id,
      min(b.player_name) as player_name,
      sum(b.wickets)::numeric as wickets,
      sum(b.runs_conceded)::numeric as runs_conceded,
      sum(
        case
          when b.balls_bowled > 0 then b.balls_bowled
          when trim(b.overs) ~ '^[0-9]+([.][0-9]+)?$' then
            floor(b.overs::numeric)::integer * 6
            + least(
                round((b.overs::numeric - floor(b.overs::numeric)) * 10)::integer,
                5
              )
          else 0
        end
      )::numeric as balls_bowled,
      sum(b.dots)::numeric as dots
    from public.match_bowling b
    join public.match_innings i on i.id = b.innings_id
    where b.player_id is not null
      and not i.super_over
    group by b.player_id, b.match_id
  ),
  player_match_stats as (
    select
      coalesce(bat.player_id, bowl.player_id) as player_id,
      coalesce(bat.match_id, bowl.match_id) as match_id,
      coalesce(bat.player_name, bowl.player_name) as player_name,
      (bat.player_id is not null) as has_batting,
      (bowl.player_id is not null) as has_bowling,
      coalesce(bat.innings_played, 0) as innings_played,
      coalesce(bat.runs, 0)::numeric as runs,
      coalesce(bat.balls, 0)::numeric as balls_faced,
      coalesce(bat.fours, 0)::numeric as fours,
      coalesce(bat.sixes, 0)::numeric as sixes,
      coalesce(bat.dismissals, 0)::numeric as dismissals,
      coalesce(bowl.wickets, 0)::numeric as wickets,
      coalesce(bowl.runs_conceded, 0)::numeric as runs_conceded,
      coalesce(bowl.balls_bowled, 0)::numeric as balls_bowled,
      coalesce(bowl.dots, 0)::numeric as dots
    from batting_match_stats bat
    full outer join bowling_match_stats bowl
      on bowl.player_id = bat.player_id
      and bowl.match_id = bat.match_id
  ),
  player_period_rows as (
    select
      stats.player_id,
      stats.player_name,
      periods.format,
      periods.scope,
      periods.period_type,
      periods.period_label,
      periods.match_id,
      periods.match_date,
      periods.stat_weight,
      periods.league_factor,
      stats.has_batting,
      stats.has_bowling,
      stats.innings_played,
      stats.runs,
      stats.balls_faced,
      stats.fours,
      stats.sixes,
      stats.dismissals,
      stats.wickets,
      stats.runs_conceded,
      stats.balls_bowled,
      stats.dots
    from player_match_stats stats
    join period_matches periods on periods.match_id = stats.match_id
  ),
  player_period_stats as (
    select
      rows.player_id,
      min(rows.player_name) as player_name,
      rows.format,
      rows.scope,
      rows.period_type,
      min(rows.period_label) as period_label,
      count(distinct rows.match_id)::integer as matches_played,
      avg(rows.league_factor)::numeric as average_league_weight,
      (count(distinct rows.match_id) filter (where rows.has_batting))::integer as batting_matches,
      (count(distinct rows.match_id) filter (where rows.has_bowling))::integer as bowling_matches,
      (sum(rows.balls_faced) filter (where rows.has_batting))::numeric as raw_batting_balls,
      (sum(rows.balls_bowled) filter (where rows.has_bowling))::numeric as raw_bowling_balls,
      (sum(rows.runs * rows.stat_weight) filter (where rows.has_batting))::numeric as weighted_runs,
      (sum(rows.dismissals * rows.stat_weight) filter (where rows.has_batting))::numeric as weighted_dismissals,
      (sum(rows.balls_faced * rows.stat_weight) filter (where rows.has_batting))::numeric as weighted_batting_balls,
      (sum(rows.fours * rows.stat_weight) filter (where rows.has_batting))::numeric as weighted_fours,
      (sum(rows.sixes * rows.stat_weight) filter (where rows.has_batting))::numeric as weighted_sixes,
      (sum(rows.stat_weight) filter (where rows.has_batting))::numeric as weighted_batting_matches,
      (sum(rows.wickets * rows.stat_weight) filter (where rows.has_bowling))::numeric as weighted_wickets,
      (sum(rows.runs_conceded * rows.stat_weight) filter (where rows.has_bowling))::numeric as weighted_runs_conceded,
      (sum(rows.balls_bowled * rows.stat_weight) filter (where rows.has_bowling))::numeric as weighted_bowling_balls,
      (sum(rows.dots * rows.stat_weight) filter (where rows.has_bowling))::numeric as weighted_dots,
      (sum(rows.stat_weight) filter (where rows.has_bowling))::numeric as weighted_bowling_matches
    from player_period_rows rows
    group by rows.player_id, rows.format, rows.scope, rows.period_type
  ),
  derived_stats as (
    select
      stats.*,
      coalesce(stats.weighted_runs / nullif(stats.weighted_dismissals, 0), stats.weighted_runs, 0)::numeric as batting_average,
      coalesce(stats.weighted_runs * 100 / nullif(stats.weighted_batting_balls, 0), 0)::numeric as strike_rate,
      coalesce(stats.weighted_runs / nullif(stats.weighted_batting_matches, 0), 0)::numeric as runs_per_match,
      coalesce(
        (4 * stats.weighted_fours + 6 * stats.weighted_sixes) * 100
          / nullif(stats.weighted_runs, 0),
        0
      )::numeric as boundary_percent,
      coalesce(stats.weighted_runs_conceded * 6 / nullif(stats.weighted_bowling_balls, 0), 0)::numeric as economy,
      coalesce(stats.weighted_wickets / nullif(stats.weighted_bowling_matches, 0), 0)::numeric as wickets_per_match,
      stats.weighted_bowling_balls / nullif(stats.weighted_wickets, 0) as bowling_strike_rate,
      coalesce(stats.weighted_dots * 100 / nullif(stats.weighted_bowling_balls, 0), 0)::numeric as dot_percent,
      case
        when stats.period_type = 'all_time' then 20
        else 5
      end as min_matches,
      case
        when stats.period_type = 'all_time' then 250
        else 60
      end as min_batting_balls,
      case
        when stats.period_type = 'all_time' then 300
        else 72
      end as min_bowling_balls
    from player_period_stats stats
  ),
  qualified_batting as (
    select *
    from derived_stats
    where (batting_matches >= min_matches or raw_batting_balls >= min_batting_balls)
      and weighted_batting_balls > 0
  ),
  batting_distributions as (
    select
      format,
      scope,
      period_type,
      avg(batting_average) as avg_average,
      stddev_pop(batting_average)::numeric as std_average,
      avg(strike_rate) as avg_strike_rate,
      stddev_pop(strike_rate)::numeric as std_strike_rate,
      avg(runs_per_match) as avg_runs_per_match,
      stddev_pop(runs_per_match)::numeric as std_runs_per_match,
      avg(boundary_percent) as avg_boundary_percent,
      stddev_pop(boundary_percent)::numeric as std_boundary_percent
    from qualified_batting
    group by format, scope, period_type
  ),
  batting_scores as (
    select
      qualified.*,
      round(
        greatest(
          50,
          least(
            1000,
            (
              0.35 * public.player_rank_metric_score(
                qualified.batting_average,
                distributions.avg_average,
                distributions.std_average
              )
              + 0.35 * public.player_rank_metric_score(
                qualified.strike_rate,
                distributions.avg_strike_rate,
                distributions.std_strike_rate
              )
              + 0.20 * public.player_rank_metric_score(
                qualified.runs_per_match,
                distributions.avg_runs_per_match,
                distributions.std_runs_per_match
              )
              + 0.10 * public.player_rank_metric_score(
                qualified.boundary_percent,
                distributions.avg_boundary_percent,
                distributions.std_boundary_percent
              )
            ) * case
              when qualified.scope = 'all_leagues' then qualified.average_league_weight
              else 1.000
            end
          )
        ),
        2
      )::numeric(6, 2) as batting_rating
    from qualified_batting qualified
    join batting_distributions distributions
      using (format, scope, period_type)
  ),
  qualified_bowling as (
    select *
    from derived_stats
    where (bowling_matches >= min_matches or raw_bowling_balls >= min_bowling_balls)
      and weighted_bowling_balls > 0
  ),
  bowling_distributions as (
    select
      format,
      scope,
      period_type,
      avg(economy) as avg_economy,
      stddev_pop(economy)::numeric as std_economy,
      avg(wickets_per_match) as avg_wickets_per_match,
      stddev_pop(wickets_per_match)::numeric as std_wickets_per_match,
      avg(bowling_strike_rate) filter (where bowling_strike_rate is not null) as avg_bowling_strike_rate,
      (stddev_pop(bowling_strike_rate) filter (where bowling_strike_rate is not null))::numeric as std_bowling_strike_rate,
      avg(dot_percent) as avg_dot_percent,
      stddev_pop(dot_percent)::numeric as std_dot_percent
    from qualified_bowling
    group by format, scope, period_type
  ),
  bowling_scores as (
    select
      qualified.*,
      round(
        greatest(
          50,
          least(
            1000,
            (
              0.40 * public.player_rank_metric_score(
                qualified.economy,
                distributions.avg_economy,
                distributions.std_economy,
                true
              )
              + 0.30 * public.player_rank_metric_score(
                qualified.wickets_per_match,
                distributions.avg_wickets_per_match,
                distributions.std_wickets_per_match
              )
              + 0.20 * public.player_rank_metric_score(
                qualified.bowling_strike_rate,
                distributions.avg_bowling_strike_rate,
                distributions.std_bowling_strike_rate,
                true
              )
              + 0.10 * public.player_rank_metric_score(
                qualified.dot_percent,
                distributions.avg_dot_percent,
                distributions.std_dot_percent
              )
            ) * case
              when qualified.scope = 'all_leagues' then qualified.average_league_weight
              else 1.000
            end
          )
        ),
        2
      )::numeric(6, 2) as bowling_rating
    from qualified_bowling qualified
    join bowling_distributions distributions
      using (format, scope, period_type)
  ),
  category_rows as (
    select
      batting.player_id,
      batting.player_name,
      batting.format,
      batting.scope,
      batting.period_type,
      batting.period_label,
      'batting'::text as category,
      batting.batting_rating as rating,
      batting.matches_played,
      ('SR ' || to_char(batting.strike_rate, 'FM999990.0'))::text as primary_stat_label,
      (
        'AVG ' || to_char(batting.batting_average, 'FM999990.0')
        || ' · RUNS ' || to_char(batting.weighted_runs, 'FM9999990')
      )::text as secondary_stat_label
    from batting_scores batting
    union all
    select
      bowling.player_id,
      bowling.player_name,
      bowling.format,
      bowling.scope,
      bowling.period_type,
      bowling.period_label,
      'bowling',
      bowling.bowling_rating,
      bowling.matches_played,
      ('ECO ' || to_char(bowling.economy, 'FM999990.00')),
      (
        'WKTS ' || to_char(bowling.weighted_wickets, 'FM999990')
        || ' · BOWL SR ' || coalesce(to_char(bowling.bowling_strike_rate, 'FM999990.0'), '—')
      )
    from bowling_scores bowling
    union all
    select
      batting.player_id,
      batting.player_name,
      batting.format,
      batting.scope,
      batting.period_type,
      batting.period_label,
      'all_rounder',
      round(batting.batting_rating * bowling.bowling_rating / 1000, 2)::numeric(6, 2),
      greatest(batting.matches_played, bowling.matches_played),
      (
        'BAT ' || to_char(batting.batting_rating, 'FM9990.00')
        || ' · BOWL ' || to_char(bowling.bowling_rating, 'FM9990.00')
      ),
      (
        'RUNS ' || to_char(batting.weighted_runs, 'FM9999990')
        || ' · WKTS ' || to_char(bowling.weighted_wickets, 'FM999990')
      )
    from batting_scores batting
    join bowling_scores bowling
      on bowling.player_id = batting.player_id
      and bowling.format = batting.format
      and bowling.scope = batting.scope
      and bowling.period_type = batting.period_type
  ),
  form_values as (
    select
      history.player_id,
      history.format,
      history.scope,
      history.period_type,
      history.category,
      jsonb_agg(history.metric order by history.match_date asc) as form_last_5
    from (
      select
        stats.player_id,
        periods.format,
        periods.scope,
        periods.period_type,
        periods.match_date,
        category.category,
        category.metric,
        row_number() over (
          partition by stats.player_id, periods.format, periods.scope, periods.period_type, category.category
          order by periods.match_date desc, periods.match_id desc
        ) as recent_match
      from player_match_stats stats
      join period_matches periods on periods.match_id = stats.match_id
      cross join lateral (
        values
          ('batting'::text, stats.runs::numeric, stats.has_batting),
          ('bowling'::text, stats.wickets::numeric, stats.has_bowling),
          ('all_rounder'::text, stats.runs::numeric, stats.has_batting or stats.has_bowling)
      ) as category(category, metric, is_present)
      where category.is_present
    ) history
    where history.recent_match <= 5
    group by history.player_id, history.format, history.scope, history.period_type, history.category
  ),
  ranked_rows as (
    select
      categories.*,
      row_number() over (
        partition by categories.format, categories.scope, categories.period_type, categories.category
        order by categories.rating desc, categories.player_name asc
      )::integer as rank_position
    from category_rows categories
  )
  insert into tmp_player_rankings (
    player_id,
    format,
    category,
    scope,
    period_type,
    period_label,
    rank_position,
    rating,
    matches_played,
    primary_stat_label,
    secondary_stat_label,
    form_last_5
  )
  select
    ranked.player_id,
    ranked.format,
    ranked.category,
    ranked.scope,
    ranked.period_type,
    ranked.period_label,
    ranked.rank_position,
    ranked.rating,
    ranked.matches_played,
    ranked.primary_stat_label,
    ranked.secondary_stat_label,
    coalesce(form.form_last_5, '[]'::jsonb)
  from ranked_rows ranked
  left join form_values form
    on form.player_id = ranked.player_id
    and form.format = ranked.format
    and form.scope = ranked.scope
    and form.period_type = ranked.period_type
    and form.category = ranked.category;

  delete from public.player_rankings existing
  where not exists (
    select 1
    from tmp_player_rankings current_rows
    where current_rows.player_id = existing.player_id
      and current_rows.format = existing.format
      and current_rows.category = existing.category
      and current_rows.scope = existing.scope
      and current_rows.period_type = existing.period_type
  );

  insert into public.player_rankings (
    player_id,
    format,
    category,
    scope,
    period_type,
    period_label,
    rank_position,
    previous_rank,
    rating,
    rating_delta,
    matches_played,
    primary_stat_label,
    secondary_stat_label,
    form_last_5,
    calculated_at
  )
  select
    current_rows.player_id,
    current_rows.format,
    current_rows.category,
    current_rows.scope,
    current_rows.period_type,
    current_rows.period_label,
    current_rows.rank_position,
    null,
    current_rows.rating,
    null,
    current_rows.matches_played,
    current_rows.primary_stat_label,
    current_rows.secondary_stat_label,
    current_rows.form_last_5,
    now()
  from tmp_player_rankings current_rows
  on conflict (player_id, format, category, scope, period_type)
  do update set
    period_label = excluded.period_label,
    previous_rank = public.player_rankings.rank_position,
    rank_position = excluded.rank_position,
    rating_delta = round(excluded.rating - public.player_rankings.rating, 2),
    rating = excluded.rating,
    matches_played = excluded.matches_played,
    primary_stat_label = excluded.primary_stat_label,
    secondary_stat_label = excluded.secondary_stat_label,
    form_last_5 = excluded.form_last_5,
    calculated_at = excluded.calculated_at;

  get diagnostics v_rows_written = row_count;
  return v_rows_written;
end;
$$;

revoke all on function public.refresh_player_rankings() from public, anon;
grant execute on function public.refresh_player_rankings() to authenticated, service_role;
