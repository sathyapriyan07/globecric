create table if not exists public.league_ranking_settings (
  league_id uuid primary key references public.leagues(id) on delete cascade,
  points_per_wicket numeric not null default 20 check (points_per_wicket >= 0),
  season_divisor_bonus numeric not null default 3 check (season_divisor_bonus >= 0),
  overall_divisor_bonus numeric not null default 10 check (overall_divisor_bonus >= 0),
  season_batter_min_innings integer not null default 5 check (season_batter_min_innings >= 0),
  season_batter_min_balls integer not null default 60 check (season_batter_min_balls >= 0),
  season_bowler_min_innings integer not null default 5 check (season_bowler_min_innings >= 0),
  season_bowler_min_balls integer not null default 90 check (season_bowler_min_balls >= 0),
  season_allrounder_min_matches integer not null default 5 check (season_allrounder_min_matches >= 0),
  season_allrounder_min_bat_balls integer not null default 40 check (season_allrounder_min_bat_balls >= 0),
  season_allrounder_min_bowl_balls integer not null default 60 check (season_allrounder_min_bowl_balls >= 0),
  overall_batter_min_innings integer not null default 25 check (overall_batter_min_innings >= 0),
  overall_batter_min_balls integer not null default 300 check (overall_batter_min_balls >= 0),
  overall_bowler_min_innings integer not null default 25 check (overall_bowler_min_innings >= 0),
  overall_bowler_min_balls integer not null default 450 check (overall_bowler_min_balls >= 0),
  overall_allrounder_min_matches integer not null default 25 check (overall_allrounder_min_matches >= 0),
  overall_allrounder_min_bat_balls integer not null default 200 check (overall_allrounder_min_bat_balls >= 0),
  overall_allrounder_min_bowl_balls integer not null default 300 check (overall_allrounder_min_bowl_balls >= 0),
  updated_at timestamptz not null default now()
);

alter table public.league_ranking_settings enable row level security;

drop policy if exists "league_ranking_settings_public_read" on public.league_ranking_settings;
create policy "league_ranking_settings_public_read"
  on public.league_ranking_settings for select to anon, authenticated using (true);
drop policy if exists "league_ranking_settings_admin_insert" on public.league_ranking_settings;
create policy "league_ranking_settings_admin_insert"
  on public.league_ranking_settings for insert to authenticated with check (public.is_admin());
drop policy if exists "league_ranking_settings_admin_update" on public.league_ranking_settings;
create policy "league_ranking_settings_admin_update"
  on public.league_ranking_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.league_ranking_settings to anon, authenticated;
grant insert, update on public.league_ranking_settings to authenticated;
