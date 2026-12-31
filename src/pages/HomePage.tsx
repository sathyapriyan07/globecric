import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { SetupBanner } from '../components/SetupBanner';
import { useHomeMatchesAndStandings, useHomePlayerSearch } from '../hooks/useHomeQueries';
import { sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch, MatchInnings } from '../types/database';

const QUICK_LINKS = [
  { label: 'Players', to: '/players' },
  { label: 'Teams', to: '/teams' },
  { label: 'Results', to: '/results' },
  { label: 'Leagues', to: '/leagues' },
];

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getTeamForSide(match: CricketMatch, side: 'home' | 'away') {
  const tournamentTeam = side === 'home' ? match.home_tournament_team : match.away_tournament_team;
  const leagueTeam = side === 'home' ? match.home_team : match.away_team;
  return tournamentTeam?.logo_url || tournamentTeam?.short_code ? tournamentTeam : leagueTeam;
}

function getTeamName(match: CricketMatch, side: 'home' | 'away'): string {
  const team = getTeamForSide(match, side);
  return team?.name || (side === 'home' ? match.home_team_name : match.away_team_name) || 'TBD';
}

function getTeamCode(match: CricketMatch, side: 'home' | 'away'): string {
  const name = getTeamName(match, side);
  const team = getTeamForSide(match, side);
  return (team?.short_code || name.slice(0, 3)).toUpperCase();
}

function getTeamColor(match: CricketMatch, side: 'home' | 'away'): string {
  return getTeamForSide(match, side)?.color_hex || '#42564a';
}

function getTeamLogo(match: CricketMatch, side: 'home' | 'away'): string | null {
  return sanitizeUrl(getTeamForSide(match, side)?.logo_url);
}

function getSideInnings(match: CricketMatch, side: 'home' | 'away'): MatchInnings | undefined {
  const team = getTeamForSide(match, side);
  const names = new Set(
    [
      side === 'home' ? match.home_team_name : match.away_team_name,
      team?.name,
      team?.short_code,
    ]
      .filter((name): name is string => Boolean(name))
      .map(normalizeTeamName)
  );
  return [...(match.innings ?? [])]
    .filter((innings) => !innings.super_over)
    .sort((a, b) => a.innings_number - b.innings_number)
    .find((innings) => names.has(normalizeTeamName(innings.batting_team_name)));
}

function formatMatchDate(matchDate: string): string {
  if (!matchDate) return 'Date unavailable';
  const date = new Date(`${matchDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return matchDate;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function TeamIdentity({ match, side, compact = false }: { match: CricketMatch; side: 'home' | 'away'; compact?: boolean }) {
  const code = getTeamCode(match, side);
  const logo = getTeamLogo(match, side);
  const color = getTeamColor(match, side);
  const name = getTeamName(match, side);

  return (
    <div className={`flex min-w-0 items-center ${compact ? 'gap-2' : 'flex-col gap-2 text-center'}`}>
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden border border-black/[0.06] dark:border-white/[0.08] ${compact ? 'h-9 w-9 rounded-lg' : 'h-14 w-14 rounded-xl sm:h-16 sm:w-16'}`}
        style={{ backgroundColor: `${color}12` }}
      >
        {logo ? (
          <img src={logo} alt={`${name} logo`} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={`${compact ? 'h-7 w-7' : 'h-10 w-10 sm:h-12 sm:w-12'} object-contain`} />
        ) : (
          <span className={`font-semibold ${compact ? 'text-[10px]' : 'text-sm'}`} style={{ color }}>{code.slice(0, 3)}</span>
        )}
      </div>
      <div className={`min-w-0 ${compact ? '' : 'w-full'}`}>
        <div className={`truncate font-medium text-foreground ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>{compact ? code : name}</div>
        {!compact && <div className="mt-0.5 text-[11px] text-[#718078] dark:text-[#a4aea6]">{code}</div>}
      </div>
    </div>
  );
}

function RecentMatchRow({ match }: { match: CricketMatch }) {
  const homeInnings = getSideInnings(match, 'home');
  const awayInnings = getSideInnings(match, 'away');
  const result = match.match_result?.trim() || 'Result not recorded';

  return (
    <Link
      to={`/matches/${match.id}`}
      aria-label={`Open scorecard: ${getTeamName(match, 'home')} versus ${getTeamName(match, 'away')}`}
      className="grid gap-3 border-t border-[#dfe4de] py-5 text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa] dark:border-white/10 sm:grid-cols-[minmax(120px,0.8fr)_minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-5"
    >
      <div className="text-xs text-[#718078] dark:text-[#a4aea6]">{formatMatchDate(match.match_date)}<span className="mx-2 text-[#a8b0a9]">·</span>{match.format}</div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-center gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <TeamIdentity match={match} side="home" compact />
          <span className="shrink-0 text-xs font-semibold text-[#26352d] dark:text-[#edf0eb]">{homeInnings ? `${homeInnings.total_runs}/${homeInnings.total_wickets}` : '—'}</span>
        </div>
        <span className="text-center text-[10px] text-[#859188]">v</span>
        <div className="flex min-w-0 items-center justify-end gap-2">
          <span className="shrink-0 text-xs font-semibold text-[#26352d] dark:text-[#edf0eb]">{awayInnings ? `${awayInnings.total_runs}/${awayInnings.total_wickets}` : '—'}</span>
          <TeamIdentity match={match} side="away" compact />
        </div>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-3 sm:contents">
        <div className="min-w-0 flex-1 truncate text-xs text-[#718078] dark:text-[#a4aea6]">{result}</div>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#1769aa] dark:text-[#8ec4f2]">Scorecard <ArrowRight className="h-3.5 w-3.5" /></span>
      </div>
    </Link>
  );
}

export function HomePage() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const navigate = useNavigate();
  const { data: homeData } = useHomeMatchesAndStandings();
  const {
    data: playerSuggestions = [],
    isLoading: isSearchingPlayers,
    isError: playerSearchFailed,
  } = useHomePlayerSearch(debouncedQuery);
  const recentMatches = homeData?.recentMatches ?? [];

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query), 180);
    return () => window.clearTimeout(timeout);
  }, [query]);

  function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    const cleanQuery = query.trim();
    if (cleanQuery) navigate(`/players?q=${encodeURIComponent(cleanQuery)}`);
  }

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 pb-8 pt-8 sm:space-y-12 sm:px-6 sm:pt-12">
      <section>
        <div className="min-w-0 max-w-xl">
          <h1 className="font-display text-3xl font-semibold leading-[1.1] tracking-tight text-[#1d2922] dark:text-[#f0f2ef] sm:text-4xl lg:text-5xl">
            Cricket, on the record
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-[#647168] dark:text-[#aab2ac]">
            Find players, teams, league tables, and scorecards from across the T20 game.
          </p>

          <form onSubmit={handleSearch} className="mt-6 max-w-lg">
            <label htmlFor="home-player-search" className="mb-2 block text-[11px] font-medium text-[#46564b] dark:text-[#c9d0ca]">Find a player</label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7e8a81]" />
                <input
                  id="home-player-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Player name"
                  aria-controls="home-player-suggestions"
                  aria-expanded={query.trim().length >= 2}
                  className="h-11 w-full rounded-full border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-[#1769aa] focus:ring-2 focus:ring-[#1769aa]/15"
                />
                {query.trim().length >= 2 && (
                  <div
                    id="home-player-suggestions"
                    aria-live="polite"
                    className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-border bg-card shadow-lg"
                  >
                    {isSearchingPlayers ? (
                      <p className="px-4 py-3 text-xs text-muted-foreground">Searching players...</p>
                    ) : playerSearchFailed ? (
                      <p className="px-4 py-3 text-xs text-muted-foreground">Player search is unavailable. Try the player directory.</p>
                    ) : playerSuggestions.length ? (
                      playerSuggestions.map((player) => (
                        <Link
                          key={player.id}
                          to={`/players/${player.id}`}
                          className="block border-b border-border px-4 py-3 last:border-b-0 hover:bg-muted/60 focus-visible:bg-muted/60"
                        >
                          <span className="block truncate text-sm font-medium text-foreground">{player.name}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">{player.role} · {player.nationality}</span>
                        </Link>
                      ))
                    ) : (
                      <p className="px-4 py-3 text-xs text-muted-foreground">No players found.</p>
                    )}
                  </div>
                )}
              </div>
              <button type="submit" className="h-11 shrink-0 rounded-full bg-[#1769aa] px-4 text-sm font-medium text-white transition-colors hover:bg-[#125889] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa]">
                Search
              </button>
            </div>
          </form>

          <nav aria-label="Browse the archive" className="mt-4 flex w-full flex-nowrap items-center gap-1">
            {QUICK_LINKS.map(({ label, to }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex min-h-8 min-w-0 flex-1 items-center justify-center rounded-full border px-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa] ${
                    isActive
                      ? 'border-[#1769aa] bg-[#1769aa] text-white'
                      : 'border-[#dfe4de] bg-card text-[#34463a] hover:border-[#aebbb0] hover:bg-[#f7f9f7] dark:border-white/15 dark:text-[#dce2dc] dark:hover:bg-white/[0.06]'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </section>

      {!isSupabaseConfigured && <SetupBanner />}

      {isSupabaseConfigured && (
        <section aria-labelledby="recent-matches-heading">
          <div className="flex items-end justify-between gap-4 pb-3">
            <div>
              <div className="text-xs text-[#78857c] dark:text-[#a4aea6]">From the archive</div>
              <h2 id="recent-matches-heading" className="mt-1 font-display text-2xl font-semibold text-[#1d2922] dark:text-[#f0f2ef]">Recent matches</h2>
            </div>
            <Link to="/results" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-[#1769aa] transition-colors hover:text-[#125889] dark:text-[#8ec4f2]">
              All results <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {recentMatches.length > 0 ? (
            <div className="border-b border-[#dfe4de] dark:border-white/10">
              {recentMatches.map((match) => <RecentMatchRow key={match.id} match={match} />)}
            </div>
          ) : homeData ? (
            <p className="border-t border-[#dfe4de] py-5 text-sm text-[#718078] dark:border-white/10 dark:text-[#a4aea6]">No recent matches found. Import scorecards in the Admin Console.</p>
          ) : <p className="border-t border-[#dfe4de] py-5 text-sm text-[#718078] dark:border-white/10 dark:text-[#a4aea6]">Loading recent results</p>}
        </section>
      )}
    </main>
  );
}
