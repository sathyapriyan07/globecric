-- Link season competitions to their parent league for administration and rankings.
alter table public.tournaments
  add column if not exists league_id uuid references public.leagues(id) on delete set null;

create index if not exists idx_tournaments_league_id
  on public.tournaments(league_id);

comment on column public.tournaments.league_id is
  'Parent league for this season-specific competition, such as IPL 2026 → Indian Premier League.';
