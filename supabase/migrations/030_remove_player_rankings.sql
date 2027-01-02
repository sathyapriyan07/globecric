drop function if exists public.get_player_ranking_periods(text, text);
drop function if exists public.refresh_player_rankings();
drop function if exists public.player_rank_metric_score(numeric, numeric, numeric, boolean);

drop table if exists public.player_rankings;

alter table if exists public.leagues
  drop column if exists ranking_weight;
