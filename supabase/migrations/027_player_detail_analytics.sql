create index if not exists idx_match_deliveries_batter_match
  on public.match_deliveries (batter_player_id, match_id, over_number);

create index if not exists idx_match_deliveries_bowler_match
  on public.match_deliveries (bowler_player_id, match_id, over_number);

create index if not exists idx_match_batting_bowler_player_id
  on public.match_batting (bowler_player_id);

create or replace function public.get_player_detail_analytics(
  p_player_id uuid,
  p_format text
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_format text := upper(trim(coalesce(p_format, '')));
  v_result jsonb;
begin
  if v_format not in ('T10', 'T20', 'T20I', 'ODI', 'TEST') then
    raise exception 'Unsupported cricket format: %', p_format;
  end if;

  if not exists (select 1 from public.players where id = p_player_id) then
    raise exception 'Player not found: %', p_player_id;
  end if;

  with player_profile as (
    select p.*
    from public.players p
    where p.id = p_player_id
  ),
  player_matches as (
    select distinct source.match_id
    from (
      select b.match_id
      from public.match_batting b
      where b.player_id = p_player_id
      union all
      select b.match_id
      from public.match_batting b
      where b.bowler_player_id = p_player_id
      union all
      select b.match_id
      from public.match_bowling b
      where b.player_id = p_player_id
    ) source
    join public.matches m on m.id = source.match_id
    where upper(trim(m.format)) = v_format
  ),
  batting_rows as (
    select
      b.id,
      b.match_id,
      b.innings_id,
      b.runs,
      b.balls,
      b.is_not_out,
      b.did_not_bat,
      i.innings_number,
      i.super_over
    from public.match_batting b
    join public.match_innings i on i.id = b.innings_id
    join player_matches pm on pm.match_id = b.match_id
    where b.player_id = p_player_id
  ),
  bowling_rows as (
    select
      b.id,
      b.match_id,
      b.innings_id,
      b.runs_conceded,
      b.wickets,
      b.balls_bowled,
      b.overs,
      i.innings_number,
      i.super_over,
      case
        when b.balls_bowled > 0 then b.balls_bowled
        when trim(b.overs) ~ '^[0-9]+([.][0-9]+)?$' then
          floor(b.overs::numeric)::integer * 6
          + least(
              round((b.overs::numeric - floor(b.overs::numeric)) * 10)::integer,
              5
            )
        else 0
      end as calculated_balls
    from public.match_bowling b
    join public.match_innings i on i.id = b.innings_id
    join player_matches pm on pm.match_id = b.match_id
    where b.player_id = p_player_id
  ),
  expected_batting_matches as (
    select distinct match_id
    from batting_rows
    where not did_not_bat and not super_over
  ),
  expected_bowling_matches as (
    select distinct match_id
    from bowling_rows
    where not super_over
  ),
  batting_deliveries as materialized (
    select
      d.match_id,
      d.over_number,
      d.runs_batter,
      d.extras_type,
      d.is_wicket,
      d.player_out_name,
      d.batter_name
    from public.match_deliveries d
    join expected_batting_matches e on e.match_id = d.match_id
    where d.batter_player_id = p_player_id
  ),
  bowling_deliveries as materialized (
    select
      d.match_id,
      d.over_number,
      d.runs_batter,
      d.runs_total,
      d.extras_type,
      d.is_wicket,
      d.wicket_kind
    from public.match_deliveries d
    join expected_bowling_matches e on e.match_id = d.match_id
    where d.bowler_player_id = p_player_id
  ),
  batting_delivery_coverage as (
    select
      count(*)::integer as expected,
      count(*) filter (
        where exists (
          select 1
          from batting_deliveries d
          where d.match_id = e.match_id
        )
      )::integer as available
    from expected_batting_matches e
  ),
  bowling_delivery_coverage as (
    select
      count(*)::integer as expected,
      count(*) filter (
        where exists (
          select 1
          from bowling_deliveries d
          where d.match_id = e.match_id
        )
      )::integer as available
    from expected_bowling_matches e
  ),
  phase_definitions as (
    select phase_key, phase_label, overs_label, first_over, last_over, phase_order
    from (
      values
        ('powerplay', 'Powerplay', '1–3', 0, 2, 1, array['T10']::text[]),
        ('middle', 'Middle Overs', '4–7', 3, 6, 2, array['T10']::text[]),
        ('death', 'Death Overs', '8–10', 7, 9, 3, array['T10']::text[]),
        ('powerplay', 'Powerplay', '1–10', 0, 9, 1, array['ODI']::text[]),
        ('middle', 'Middle Overs', '11–40', 10, 39, 2, array['ODI']::text[]),
        ('death', 'Death Overs', '41–50', 40, 49, 3, array['ODI']::text[]),
        ('powerplay', 'Powerplay', '1–6', 0, 5, 1, array['T20', 'T20I']::text[]),
        ('middle', 'Middle Overs', '7–15', 6, 14, 2, array['T20', 'T20I']::text[]),
        ('death', 'Death Overs', '16–20', 15, 19, 3, array['T20', 'T20I']::text[])
    ) as phases(phase_key, phase_label, overs_label, first_over, last_over, phase_order, formats)
    where v_format = any(formats)
  ),
  batting_phase_totals as (
    select
      p.phase_key,
      p.phase_label,
      p.overs_label,
      p.first_over,
      p.last_over,
      p.phase_order,
      coalesce(sum(d.runs_batter), 0)::integer as runs,
      count(d.match_id) filter (
        where position('wide' in lower(coalesce(d.extras_type, ''))) = 0
      )::integer as balls_faced,
      count(d.match_id) filter (
        where position('wide' in lower(coalesce(d.extras_type, ''))) = 0
          and d.runs_batter = 0
      )::integer as dot_balls,
      count(d.match_id) filter (where d.runs_batter = 4)::integer as fours,
      count(d.match_id) filter (where d.runs_batter = 6)::integer as sixes,
      count(d.match_id) filter (
        where d.is_wicket
          and lower(trim(coalesce(d.player_out_name, '')))
            = lower(trim(coalesce(d.batter_name, '')))
      )::integer as dismissals
    from phase_definitions p
    left join batting_deliveries d
      on d.over_number between p.first_over and p.last_over
    group by p.phase_key, p.phase_label, p.overs_label, p.first_over, p.last_over, p.phase_order
  ),
  bowling_phase_totals as (
    select
      p.phase_key,
      p.phase_label,
      p.overs_label,
      p.first_over,
      p.last_over,
      p.phase_order,
      count(d.match_id) filter (
        where not (
          d.extras_type ~* '(^|[^a-z])wd([^a-z]|$)|wide'
          or d.extras_type ~* '(^|[^a-z])nb([^a-z]|$)|no.?ball'
        )
      )::integer as balls_bowled,
      coalesce(sum(
        case
          when d.extras_type ~* 'bye|penalty' then d.runs_batter
          else d.runs_total
        end
      ), 0)::integer as runs_conceded,
      count(d.match_id) filter (
        where d.is_wicket
          and regexp_replace(
            regexp_replace(lower(trim(coalesce(d.wicket_kind, ''))), '[_-]+', ' ', 'g'),
            '\s+',
            ' ',
            'g'
          ) in ('bowled', 'caught', 'lbw', 'stumped', 'hit wicket', 'caught and bowled')
      )::integer as wickets,
      count(d.match_id) filter (where d.runs_total = 0)::integer as dot_balls,
      count(d.match_id) filter (where d.runs_batter = 4)::integer as fours,
      count(d.match_id) filter (where d.runs_batter = 6)::integer as sixes,
      count(d.match_id) filter (
        where d.extras_type ~* '(^|[^a-z])wd([^a-z]|$)|wide'
      )::integer as wides,
      count(d.match_id) filter (
        where d.extras_type ~* '(^|[^a-z])nb([^a-z]|$)|no.?ball'
      )::integer as no_balls
    from phase_definitions p
    left join bowling_deliveries d
      on d.over_number between p.first_over and p.last_over
    group by p.phase_key, p.phase_label, p.overs_label, p.first_over, p.last_over, p.phase_order
  ),
  batting_delivery_summary as (
    select
      count(match_id) filter (
        where position('wide' in lower(coalesce(extras_type, ''))) = 0
      )::integer as balls_faced,
      count(*) filter (
        where position('wide' in lower(coalesce(extras_type, ''))) = 0
          and runs_batter = 0
      )::integer as dot_balls,
      count(*) filter (
        where position('wide' in lower(coalesce(extras_type, ''))) = 0
          and runs_batter > 0
          and runs_batter not in (4, 6)
      )::integer as non_boundary_scoring_balls
    from batting_deliveries
  ),
  format_player_stats as (
    select
      case
        when jsonb_typeof(p.format_stats -> v_format) = 'object'
          then case
            when (p.format_stats -> v_format ->> 'runs') ~ '^[0-9]+([.][0-9]+)?$'
              then (p.format_stats -> v_format ->> 'runs')::numeric
            else 0
          end
        when v_format = 'T20' then p.t20_runs::numeric
        else 0
      end as runs,
      case
        when jsonb_typeof(p.format_stats -> v_format) = 'object'
          then case
            when (p.format_stats -> v_format ->> 'fours') ~ '^[0-9]+([.][0-9]+)?$'
              then (p.format_stats -> v_format ->> 'fours')::numeric
            else 0
          end
        when v_format = 'T20' then p.t20_4s::numeric
        else 0
      end as fours,
      case
        when jsonb_typeof(p.format_stats -> v_format) = 'object'
          then case
            when (p.format_stats -> v_format ->> 'sixes') ~ '^[0-9]+([.][0-9]+)?$'
              then (p.format_stats -> v_format ->> 'sixes')::numeric
            else 0
          end
        when v_format = 'T20' then p.t20_6s::numeric
        else 0
      end as sixes,
      case
        when jsonb_typeof(p.format_stats -> v_format) = 'object'
          then case
            when (p.format_stats -> v_format ->> 'matches') ~ '^[0-9]+([.][0-9]+)?$'
              then (p.format_stats -> v_format ->> 'matches')::numeric
            else 0
          end
        when v_format = 'T20' then p.t20_matches::numeric
        else 0
      end as matches,
      coalesce(jsonb_typeof(p.stats_provenance -> v_format) = 'object', false) as fielding_available,
      case
        when (p.stats_provenance -> v_format ->> 'catches') ~ '^[0-9]+$'
          then (p.stats_provenance -> v_format ->> 'catches')::integer
        else 0
      end as catches,
      case
        when (p.stats_provenance -> v_format ->> 'run_outs') ~ '^[0-9]+$'
          then (p.stats_provenance -> v_format ->> 'run_outs')::integer
        else 0
      end as run_outs,
      case
        when (p.stats_provenance -> v_format ->> 'stumpings') ~ '^[0-9]+$'
          then (p.stats_provenance -> v_format ->> 'stumpings')::integer
        else 0
      end as stumpings
    from player_profile p
  ),
  ranked_matches as (
    select
      m.id,
      m.match_date,
      m.created_at,
      m.winning_team,
      m.home_team_name,
      m.away_team_name,
      row_number() over (order by m.match_date desc, m.created_at desc) as match_rank,
      coalesce(batting_side.player_team, bowling_side.player_team, '') as player_team,
      coalesce(
        batting_side.opponent_team,
        bowling_side.opponent_team,
        concat_ws(' vs ', m.home_team_name, m.away_team_name)
      ) as opponent_team
    from player_matches pm
    join public.matches m on m.id = pm.match_id
    left join lateral (
      select i.batting_team_name as player_team, i.bowling_team_name as opponent_team
      from batting_rows b
      join public.match_innings i on i.id = b.innings_id
      where b.match_id = m.id
      order by b.id
      limit 1
    ) batting_side on true
    left join lateral (
      select i.bowling_team_name as player_team, i.batting_team_name as opponent_team
      from bowling_rows b
      join public.match_innings i on i.id = b.innings_id
      where b.match_id = m.id
      order by b.id
      limit 1
    ) bowling_side on true
  ),
  match_innings_ranked as (
    select
      i.id,
      i.match_id,
      i.innings_number,
      i.batting_team_name,
      i.total_runs,
      row_number() over (partition by i.match_id order by i.innings_number) as innings_rank
    from public.match_innings i
    join player_matches pm on pm.match_id = i.match_id
    where not i.super_over
  ),
  first_team_innings as (
    select *
    from match_innings_ranked
    where innings_rank = 1
  ),
  second_team_innings as (
    select *
    from match_innings_ranked
    where innings_rank = 2
  ),
  per_match_batting as (
    select
      match_id,
      coalesce(sum(runs), 0)::integer as runs,
      coalesce(sum(balls), 0)::integer as balls,
      count(*) filter (where not is_not_out)::integer as dismissals,
      coalesce(sum(runs) filter (where innings_number = 1), 0)::integer as first_innings_runs,
      coalesce(sum(runs) filter (where innings_number = 2), 0)::integer as second_innings_runs,
      coalesce(sum(balls) filter (where innings_number = 2), 0)::integer as second_innings_balls,
      count(*) filter (where innings_number = 2)::integer as second_innings_entries,
      count(*) filter (where innings_number = 2 and not is_not_out)::integer as second_innings_dismissals
    from batting_rows
    where not did_not_bat and not super_over
    group by match_id
  ),
  per_match_bowling as (
    select
      match_id,
      coalesce(sum(wickets), 0)::integer as wickets
    from bowling_rows
    where not super_over
    group by match_id
  ),
  per_match_defended_bowling as (
    select
      b.match_id,
      coalesce(sum(b.runs_conceded), 0)::integer as runs_conceded,
      coalesce(sum(b.calculated_balls), 0)::integer as balls_bowled
    from bowling_rows b
    join second_team_innings i on i.id = b.innings_id
    where not b.super_over
    group by b.match_id
  ),
  situation_matches as (
    select
      rm.id as match_id,
      coalesce(b.runs, 0) as runs,
      coalesce(b.first_innings_runs, 0) as first_innings_runs,
      coalesce(b.second_innings_runs, 0) as second_innings_runs,
      coalesce(b.second_innings_balls, 0) as second_innings_balls,
      coalesce(b.second_innings_entries, 0) as second_innings_entries,
      coalesce(b.second_innings_dismissals, 0) as second_innings_dismissals,
      coalesce(b.dismissals, 0) as dismissals,
      coalesce(w.wickets, 0) as wickets,
      first_i.total_runs + 1 as target,
      second_i.id as second_innings_id,
      case
        when lower(regexp_replace(trim(coalesce(rm.winning_team, '')), '\s+', ' ', 'g'))
          = lower(regexp_replace(trim(rm.player_team), '\s+', ' ', 'g'))
          and trim(rm.player_team) <> '' then 'W'
        when lower(regexp_replace(trim(coalesce(rm.winning_team, '')), '\s+', ' ', 'g'))
          = lower(regexp_replace(trim(rm.opponent_team), '\s+', ' ', 'g'))
          and trim(rm.opponent_team) <> '' then 'L'
        else null
      end as result,
      case
        when lower(regexp_replace(trim(rm.player_team), '\s+', ' ', 'g'))
          = lower(regexp_replace(trim(coalesce(first_i.batting_team_name, '')), '\s+', ' ', 'g'))
          and trim(coalesce(first_i.batting_team_name, '')) <> '' then true
        else false
      end as player_batted_first,
      coalesce(db.runs_conceded, 0) as defended_runs_conceded,
      coalesce(db.balls_bowled, 0) as defended_balls_bowled
    from ranked_matches rm
    left join per_match_batting b on b.match_id = rm.id
    left join per_match_bowling w on w.match_id = rm.id
    left join first_team_innings first_i on first_i.match_id = rm.id
    left join second_team_innings second_i on second_i.match_id = rm.id
    left join per_match_defended_bowling db on db.match_id = rm.id
  ),
  situation_totals as (
    select
      coalesce(sum(first_innings_runs), 0)::integer as first_innings_runs,
      coalesce(sum(second_innings_runs), 0)::integer as second_innings_runs,
      coalesce(sum(second_innings_runs) filter (where second_innings_entries > 0 and result = 'W'), 0)::integer as successful_chase_runs,
      coalesce(sum(second_innings_dismissals) filter (where second_innings_entries > 0 and result = 'W'), 0)::integer as successful_chase_dismissals,
      coalesce(sum(second_innings_runs) filter (where second_innings_entries > 0 and result = 'L'), 0)::integer as failed_chase_runs,
      coalesce(sum(second_innings_dismissals) filter (where second_innings_entries > 0 and result = 'L'), 0)::integer as failed_chase_dismissals,
      coalesce(sum(second_innings_runs), 0)::integer as chase_runs,
      coalesce(sum(second_innings_balls), 0)::integer as chase_balls,
      coalesce(sum(second_innings_dismissals), 0)::integer as chase_dismissals,
      coalesce(sum(second_innings_runs) filter (where second_innings_entries > 0 and target >=
        case when v_format = 'ODI' then 300 when v_format = 'T10' then 100 when v_format = 'TEST' then 300 else 180 end), 0)::integer as high_target_runs,
      coalesce(sum(second_innings_dismissals) filter (where second_innings_entries > 0 and target >=
        case when v_format = 'ODI' then 300 when v_format = 'T10' then 100 when v_format = 'TEST' then 300 else 180 end), 0)::integer as high_target_dismissals,
      coalesce(sum(second_innings_runs) filter (where second_innings_entries > 0 and target <=
        case when v_format = 'ODI' then 220 when v_format = 'T10' then 75 when v_format = 'TEST' then 200 else 140 end), 0)::integer as low_target_runs,
      coalesce(sum(second_innings_dismissals) filter (where second_innings_entries > 0 and target <=
        case when v_format = 'ODI' then 220 when v_format = 'T10' then 75 when v_format = 'TEST' then 200 else 140 end), 0)::integer as low_target_dismissals,
      coalesce(sum(runs) filter (where result = 'W'), 0)::integer as winning_runs,
      coalesce(sum(runs) filter (where result = 'L'), 0)::integer as losing_runs,
      coalesce(sum(wickets) filter (where result = 'W'), 0)::integer as winning_wickets,
      coalesce(sum(wickets) filter (where result = 'L'), 0)::integer as losing_wickets,
      coalesce(sum(defended_runs_conceded) filter (where result = 'W' and player_batted_first), 0)::integer as defended_runs_conceded,
      coalesce(sum(defended_balls_bowled) filter (where result = 'W' and player_batted_first), 0)::integer as defended_balls_bowled
    from situation_matches
  ),
  recent_form as (
    select jsonb_object_agg(
      window_key,
      jsonb_build_object(
        'Runs', bat.runs::text,
        'Average', case
          when bat.dismissals > 0 then round(bat.runs::numeric / bat.dismissals, 2)::text
          when bat.innings > 0 then round(bat.runs::numeric, 2)::text
          else '—'
        end,
        'Strike Rate', case
          when bat.balls > 0 then round(bat.runs::numeric * 100 / bat.balls, 2)::text
          else '—'
        end,
        'Highest Score', coalesce((
          select (b.runs::text || case when b.is_not_out then '*' else '' end)
          from batting_rows b
          join ranked_matches rm on rm.id = b.match_id
          where rm.match_rank <= windows.match_limit
            and not b.did_not_bat
            and not b.super_over
          order by b.runs desc, b.is_not_out desc
          limit 1
        ), '—'),
        '50s', bat.fifties::text,
        'Wickets', bowl.wickets::text,
        'Economy', case
          when bowl.balls > 0 then round(bowl.runs_conceded::numeric * 6 / bowl.balls, 2)::text
          else '—'
        end,
        'Bowling Average', case
          when bowl.wickets > 0 then round(bowl.runs_conceded::numeric / bowl.wickets, 2)::text
          else '—'
        end,
        'Bowling Strike Rate', case
          when bowl.wickets > 0 then round(bowl.balls::numeric / bowl.wickets, 2)::text
          else '—'
        end,
        'Best Bowling', coalesce((
          select b.wickets::text || '/' || b.runs_conceded::text
          from bowling_rows b
          join ranked_matches rm on rm.id = b.match_id
          where rm.match_rank <= windows.match_limit
            and not b.super_over
          order by b.wickets desc, b.runs_conceded asc
          limit 1
        ), '—'),
        'Match Rating', '—'
      )
    ) as values
    from (
      values ('last5', 5), ('last10', 10), ('last20', 20)
    ) as windows(window_key, match_limit)
    cross join lateral (
      select
        coalesce(sum(b.runs), 0)::integer as runs,
        coalesce(sum(b.balls), 0)::integer as balls,
        count(*) filter (where not b.is_not_out)::integer as dismissals,
        count(*)::integer as innings,
        count(*) filter (where b.runs >= 50 and b.runs < 100)::integer as fifties
      from batting_rows b
      join ranked_matches rm on rm.id = b.match_id
      where rm.match_rank <= windows.match_limit
        and not b.did_not_bat
        and not b.super_over
    ) bat
    cross join lateral (
      select
        coalesce(sum(b.wickets), 0)::integer as wickets,
        coalesce(sum(b.runs_conceded), 0)::integer as runs_conceded,
        coalesce(sum(b.calculated_balls), 0)::integer as balls
      from bowling_rows b
      join ranked_matches rm on rm.id = b.match_id
      where rm.match_rank <= windows.match_limit
        and not b.super_over
    ) bowl
  ),
  phase_contribution as (
    select case
      when bc.expected > 0 and bc.expected = bc.available
        and wc.expected > 0 and wc.expected = wc.available
      then coalesce((
        select string_agg(
          p.phase_label || ': '
          || case
            when sum_batting.runs > 0
              then round(b.runs::numeric * 100 / sum_batting.runs, 0)::text || '%'
            else '—'
          end
          || ' runs / '
          || case
            when sum_bowling.wickets > 0
              then round(w.wickets::numeric * 100 / sum_bowling.wickets, 0)::text || '%'
            else '—'
          end
          || ' wickets',
          ' · ' order by p.phase_order
        )
        from phase_definitions p
        join batting_phase_totals b on b.phase_key = p.phase_key
        join bowling_phase_totals w on w.phase_key = p.phase_key
      ), '')
      else '—'
    end as value
    from batting_delivery_coverage bc
    cross join bowling_delivery_coverage wc
    cross join (
      select coalesce(sum(runs), 0) as runs from batting_phase_totals
    ) sum_batting
    cross join (
      select coalesce(sum(wickets), 0) as wickets from bowling_phase_totals
    ) sum_bowling
  ),
  target_bands as (
    select
      case when v_format = 'ODI' then 300 when v_format = 'T10' then 100 when v_format = 'TEST' then 300 else 180 end as high,
      case when v_format = 'ODI' then 220 when v_format = 'T10' then 75 when v_format = 'TEST' then 200 else 140 end as low
  ),
  advanced_values as (
    select
      case
        when stats.runs > 0
          then round((stats.fours * 4 + stats.sixes * 6) * 100 / stats.runs, 1)::text || '%'
        else '—'
      end as boundary_dependency,
      case
        when bc.expected > 0 and bc.expected = bc.available and delivery.balls_faced > 0
          then round(delivery.non_boundary_scoring_balls::numeric * 100 / delivery.balls_faced, 1)::text || '%'
        else '—'
      end as strike_rotation,
      case
        when bc.expected > 0 and bc.expected = bc.available and delivery.balls_faced > 0
          then round(delivery.dot_balls::numeric * 100 / delivery.balls_faced, 1)::text || '%'
        else '—'
      end as dot_ball_pressure,
      case
        when bc.expected > 0 and bc.expected = bc.available and delivery.balls_faced > 0
          then round(stats.runs * 6 / delivery.balls_faced, 2)::text
        else '—'
      end as scoring_rate,
      case
        when bowling_summary.wickets > 0
          then to_char(round(bowling_summary.balls::numeric / bowling_summary.wickets, 1), 'FM999999990.0') || ' balls/wicket'
        else '—'
      end as wicket_frequency,
      pc.value as phase_contribution
    from format_player_stats stats
    cross join batting_delivery_coverage bc
    cross join batting_delivery_summary delivery
    cross join (
      select
        coalesce(sum(wickets), 0)::integer as wickets,
        coalesce(sum(calculated_balls), 0)::integer as balls
      from bowling_rows
      where not super_over
    ) bowling_summary
    cross join phase_contribution pc
  ),
  phase_json as (
    select
      jsonb_build_object(
        'hasDeliveryData', bc.expected > 0 and bc.expected = bc.available,
        'phases', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'key', p.phase_key,
              'label', p.phase_label,
              'overs', p.overs_label,
              'firstOver', p.first_over,
              'lastOver', p.last_over,
              'stats', jsonb_build_object(
                'runs', b.runs,
                'ballsFaced', b.balls_faced,
                'average', case
                  when b.dismissals > 0 then round(b.runs::numeric / b.dismissals, 2)::text
                  when b.runs > 0 then round(b.runs::numeric, 2)::text
                  else '—'
                end,
                'strikeRate', case
                  when b.balls_faced > 0 then round(b.runs::numeric * 100 / b.balls_faced, 2)::text
                  else '—'
                end,
                'fours', b.fours,
                'sixes', b.sixes,
                'dotBalls', b.dot_balls,
                'boundaryPct', case
                  when b.runs > 0 then round((b.fours * 4 + b.sixes * 6)::numeric * 100 / b.runs, 1)::text || '%'
                  else '—'
                end,
                'dismissals', b.dismissals
              )
            )
            order by p.phase_order
          )
          from phase_definitions p
          join batting_phase_totals b on b.phase_key = p.phase_key
        ), '[]'::jsonb)
      ) as batting,
      jsonb_build_object(
        'hasDeliveryData', wc.expected > 0 and wc.expected = wc.available,
        'phases', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'key', p.phase_key,
              'label', p.phase_label,
              'overs', p.overs_label,
              'firstOver', p.first_over,
              'lastOver', p.last_over,
              'stats', jsonb_build_object(
                'ballsBowled', w.balls_bowled,
                'oversBowled',
                  (w.balls_bowled / 6)::integer::text || '.' || (w.balls_bowled % 6)::text,
                'runsConceded', w.runs_conceded,
                'wickets', w.wickets,
                'economy', case
                  when w.balls_bowled > 0 then round(w.runs_conceded::numeric * 6 / w.balls_bowled, 2)::text
                  else '—'
                end,
                'average', case
                  when w.wickets > 0 then round(w.runs_conceded::numeric / w.wickets, 2)::text
                  else '—'
                end,
                'strikeRate', case
                  when w.wickets > 0 then round(w.balls_bowled::numeric / w.wickets, 2)::text
                  else '—'
                end,
                'dotBalls', w.dot_balls,
                'dotBallPct', case
                  when w.balls_bowled > 0 then round(w.dot_balls::numeric * 100 / w.balls_bowled, 1)::text || '%'
                  else '—'
                end,
                'fours', w.fours,
                'sixes', w.sixes,
                'wides', w.wides,
                'noBalls', w.no_balls
              )
            )
            order by p.phase_order
          )
          from phase_definitions p
          join bowling_phase_totals w on w.phase_key = p.phase_key
        ), '[]'::jsonb)
      ) as bowling
    from batting_delivery_coverage bc
    cross join bowling_delivery_coverage wc
  )
  select jsonb_build_object(
    'battingPhases', phases.batting,
    'bowlingPhases', phases.bowling,
    'deliverySummary', jsonb_build_object(
      'hasDeliveryData', bc.expected > 0 and bc.expected = bc.available,
      'ballsFaced', delivery.balls_faced,
      'dotBalls', delivery.dot_balls,
      'nonBoundaryScoringBalls', delivery.non_boundary_scoring_balls
    ),
    'fielding', jsonb_build_object(
      'available', stats.fielding_available,
      'catches', stats.catches,
      'runOuts', stats.run_outs,
      'stumpings', stats.stumpings,
      'dismissals', stats.catches + stats.run_outs + stats.stumpings,
      'matches', stats.matches,
      'catchesPerMatch', case
        when stats.fielding_available and stats.matches > 0
          then round(stats.catches::numeric / stats.matches, 2)::text
        else '—'
      end,
      'dismissalsPerMatch', case
        when stats.fielding_available and stats.matches > 0
          then round((stats.catches + stats.run_outs + stats.stumpings)::numeric / stats.matches, 2)::text
        else '—'
      end
    ),
    'recentForm', recent.values,
    'matchSituation', jsonb_build_object(
      'targetBands', jsonb_build_object('high', bands.high, 'low', bands.low),
      'values', jsonb_build_array(
        jsonb_build_array('First Innings Runs', situation.first_innings_runs::text),
        jsonb_build_array('Second Innings Runs', situation.second_innings_runs::text),
        jsonb_build_array(
          'Successful Chase Average',
          case
            when situation.successful_chase_dismissals > 0 then round(situation.successful_chase_runs::numeric / situation.successful_chase_dismissals, 2)::text
            when situation.successful_chase_runs > 0 then round(situation.successful_chase_runs::numeric, 2)::text
            else '—'
          end
        ),
        jsonb_build_array(
          'Failed Chase Average',
          case
            when situation.failed_chase_dismissals > 0 then round(situation.failed_chase_runs::numeric / situation.failed_chase_dismissals, 2)::text
            when situation.failed_chase_runs > 0 then round(situation.failed_chase_runs::numeric, 2)::text
            else '—'
          end
        ),
        jsonb_build_array(
          'Chase Strike Rate',
          case when situation.chase_balls > 0 then round(situation.chase_runs::numeric * 100 / situation.chase_balls, 2)::text else '—' end
        ),
        jsonb_build_array(
          'Powerplay Average',
          case
            when bc.expected > 0 and bc.expected = bc.available then coalesce((
              select case
                when b.dismissals > 0 then round(b.runs::numeric / b.dismissals, 2)::text
                when b.runs > 0 then round(b.runs::numeric, 2)::text
                else '—'
              end
              from batting_phase_totals b where b.phase_key = 'powerplay'
            ), '—')
            else '—'
          end
        ),
        jsonb_build_array(
          'Middle Overs Average',
          case
            when bc.expected > 0 and bc.expected = bc.available then coalesce((
              select case
                when b.dismissals > 0 then round(b.runs::numeric / b.dismissals, 2)::text
                when b.runs > 0 then round(b.runs::numeric, 2)::text
                else '—'
              end
              from batting_phase_totals b where b.phase_key = 'middle'
            ), '—')
            else '—'
          end
        ),
        jsonb_build_array(
          'Death Overs Average',
          case
            when bc.expected > 0 and bc.expected = bc.available then coalesce((
              select case
                when b.dismissals > 0 then round(b.runs::numeric / b.dismissals, 2)::text
                when b.runs > 0 then round(b.runs::numeric, 2)::text
                else '—'
              end
              from batting_phase_totals b where b.phase_key = 'death'
            ), '—')
            else '—'
          end
        ),
        jsonb_build_array(
          'High Target Performance (≥' || bands.high::text || ')',
          case
            when situation.high_target_dismissals > 0 then round(situation.high_target_runs::numeric / situation.high_target_dismissals, 2)::text
            when situation.high_target_runs > 0 then round(situation.high_target_runs::numeric, 2)::text
            else '—'
          end
        ),
        jsonb_build_array(
          'Low Target Performance (≤' || bands.low::text || ')',
          case
            when situation.low_target_dismissals > 0 then round(situation.low_target_runs::numeric / situation.low_target_dismissals, 2)::text
            when situation.low_target_runs > 0 then round(situation.low_target_runs::numeric, 2)::text
            else '—'
          end
        ),
        jsonb_build_array(
          'Defended Match Economy',
          case
            when situation.defended_balls_bowled > 0 then round(situation.defended_runs_conceded::numeric * 6 / situation.defended_balls_bowled, 2)::text
            else '—'
          end
        ),
        jsonb_build_array('Winning Match Runs', situation.winning_runs::text),
        jsonb_build_array('Losing Match Runs', situation.losing_runs::text),
        jsonb_build_array('Winning Match Wickets', situation.winning_wickets::text),
        jsonb_build_array('Losing Match Wickets', situation.losing_wickets::text)
      )
    ),
    'advanced', jsonb_build_object(
      'boundaryDependency', advanced.boundary_dependency,
      'strikeRotation', advanced.strike_rotation,
      'dotBallPressure', advanced.dot_ball_pressure,
      'scoringRate', advanced.scoring_rate,
      'wicketFrequency', advanced.wicket_frequency,
      'phaseContribution', advanced.phase_contribution
    ),
    'overview', jsonb_build_object(
      'ducks', (
        select count(*)::integer
        from batting_rows b
        where not b.did_not_bat and not b.super_over
          and b.runs = 0 and not b.is_not_out
      ),
      'ballsFaced', case
        when bc.expected > 0 and bc.expected = bc.available then delivery.balls_faced::text
        else '—'
      end,
      'dotBallPercentage', case
        when bc.expected > 0 and bc.expected = bc.available and delivery.balls_faced > 0
          then round(delivery.dot_balls::numeric * 100 / delivery.balls_faced, 1)::text || '%'
        else '—'
      end,
      'boundaryPercentage', advanced.boundary_dependency,
      'ballsPerBoundary', case
        when bc.expected > 0 and bc.expected = bc.available
          and delivery.balls_faced > 0 and stats.fours + stats.sixes > 0
          then to_char(round(delivery.balls_faced::numeric / (stats.fours + stats.sixes), 1), 'FM999999990.0')
        else '—'
      end
    )
  )
  into v_result
  from format_player_stats stats
  cross join phase_json phases
  cross join batting_delivery_coverage bc
  cross join batting_delivery_summary delivery
  cross join recent_form recent
  cross join situation_totals situation
  cross join target_bands bands
  cross join advanced_values advanced;

  return v_result;
end;
$$;

grant execute on function public.get_player_detail_analytics(uuid, text) to anon, authenticated;
