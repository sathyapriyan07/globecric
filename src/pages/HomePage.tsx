import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CricketPitchIllustration } from '../components/home/CricketPitchIllustration';
import { GlobalSearch } from '../components/home/GlobalSearch';
import {
  ArchiveOverviewSection,
  ArchiveRecordsSection,
  FeaturedCompetitionsSection,
  FeaturedPlayersSection,
} from '../components/home/HomeEditorialSections';
import { SetupBanner } from '../components/SetupBanner';
import { useHomeMatchesAndStandings } from '../hooks/useHomeQueries';
import { sanitizeUrl } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch, MatchInnings } from '../types/database';

const QUICK_LINKS = [
  { label: 'Overview', to: '/' },
  { label: 'Players', to: '/players' },
  { label: 'Teams', to: '/teams' },
  { label: 'Matches', to: '/results' },
  { label: 'Competitions', to: '/leagues' },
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

function TeamIdentity({ match, side }: { match: CricketMatch; side: 'home' | 'away' }) {
  const code = getTeamCode(match, side);
  const logo = getTeamLogo(match, side);
  const color = getTeamColor(match, side);
  const name = getTeamName(match, side);

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border"
        style={{ backgroundColor: `${color}12` }}
      >
        {logo ? (
          <img src={logo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-7 w-7 object-contain" />
        ) : (
          <span className="text-[11px] font-medium" style={{ color }}>{code.slice(0, 3)}</span>
        )}
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-muted-foreground">{code}</div>
        <div className="truncate text-sm font-medium text-foreground">{name}</div>
      </div>
    </div>
  );
}

function getWinningSide(match: CricketMatch): 'home' | 'away' | null {
  const winner = normalizeTeamName(match.winning_team ?? '');
  if (!winner) return null;
  for (const side of ['home', 'away'] as const) {
    const team = getTeamForSide(match, side);
    const names = [side === 'home' ? match.home_team_name : match.away_team_name, team?.name, team?.short_code];
    if (names.some((name) => name && normalizeTeamName(name) === winner)) return side;
  }
  return null;
}

function MatchCard({ match }: { match: CricketMatch }) {
  const homeInnings = getSideInnings(match, 'home');
  const awayInnings = getSideInnings(match, 'away');
  const winningSide = getWinningSide(match);
  const competition = match.league?.code || match.tournament?.short_code || match.series_name || match.format;
  const statusLabel = match.status === 'Live' ? 'Live' : match.status === 'Scheduled' ? 'Upcoming' : 'Completed';
  const result = match.match_result?.trim() || (match.status === 'Scheduled' ? 'Match details' : 'Result not recorded');

  return (
    <Link
      to={`/matches/${match.id}`}
      aria-label={`Open scorecard: ${getTeamName(match, 'home')} versus ${getTeamName(match, 'away')}`}
      className="block rounded-xl border border-border bg-card p-4 text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa] sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="truncate text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{competition}</span>
          <span className="mx-2">·</span>{formatMatchDate(match.match_date)}
          <span className="mx-2">·</span>{match.format}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          {match.status === 'Live' && <span className="h-1.5 w-1.5 rounded-full bg-[#b44b39]" aria-hidden="true" />}
          {statusLabel}
        </span>
      </div>

      <div className="my-4 grid min-w-0 grid-cols-[minmax(0,1fr)_28px_minmax(0,1fr)] items-center gap-2 border-y border-border py-4 sm:my-5 sm:py-5">
        <div className="min-w-0">
          <TeamIdentity match={match} side="home" />
          <div className={`mt-3 font-display text-xl font-semibold tabular-nums ${winningSide === 'home' ? 'text-[#1769aa] dark:text-[#8ec4f2]' : 'text-foreground'}`}>
            {homeInnings ? `${homeInnings.total_runs}/${homeInnings.total_wickets}` : '—'}
          </div>
          <div className="mt-1 text-xs tabular-nums text-muted-foreground">{homeInnings ? `${homeInnings.overs} overs` : 'Overs unavailable'}</div>
        </div>
        <span className="text-center text-xs font-medium text-muted-foreground">v</span>
        <div className="min-w-0">
          <TeamIdentity match={match} side="away" />
          <div className={`mt-3 text-right font-display text-xl font-semibold tabular-nums ${winningSide === 'away' ? 'text-[#1769aa] dark:text-[#8ec4f2]' : 'text-foreground'}`}>
            {awayInnings ? `${awayInnings.total_runs}/${awayInnings.total_wickets}` : '—'}
          </div>
          <div className="mt-1 text-right text-xs tabular-nums text-muted-foreground">{awayInnings ? `${awayInnings.overs} overs` : 'Overs unavailable'}</div>
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="min-w-0 truncate text-sm text-muted-foreground">{result}</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#1769aa] dark:text-[#8ec4f2]">
          {match.status === 'Completed' || match.status === 'Abandoned' ? 'Scorecard' : 'Details'}
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
        </span>
      </div>
    </Link>
  );
}

export function HomePage() {
  const [matchCategory, setMatchCategory] = useState<'Live' | 'Recent' | 'Upcoming'>('Recent');
  const { data: homeData, isError: matchesFailed, error: matchesError } = useHomeMatchesAndStandings();
  const matchGroups = {
    Live: homeData?.liveMatches ?? [],
    Recent: homeData?.recentMatches ?? [],
    Upcoming: homeData?.upcomingMatches ?? [],
  };
  const matches = matchGroups[matchCategory];

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl space-y-10 overflow-x-clip px-4 pb-10 pt-6 sm:space-y-14 sm:px-6 sm:pt-10">
      <section aria-labelledby="home-heading" className="grid items-center gap-6 sm:gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">THE T20 ARCHIVE · 2026</p>
          <h1 id="home-heading" className="mt-3 max-w-2xl font-display text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            The world of T20, documented
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
            Explore players, teams, competitions, matches and statistics from across the T20 cricket universe.
          </p>
          <div className="mt-6 max-w-2xl">
            <GlobalSearch />
          </div>
          <nav aria-label="Archive sections" className="-mx-4 mt-4 flex gap-5 overflow-x-auto px-4 sm:mx-0 sm:gap-6 sm:px-0">
            {QUICK_LINKS.map(({ label, to }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `shrink-0 border-b-2 pb-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa] ${
                    isActive
                      ? 'border-[#1769aa] font-medium text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="mx-auto w-full max-w-[440px] rounded-2xl border border-border bg-card p-3 sm:p-5 lg:max-w-[480px] lg:justify-self-end">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1769aa]" aria-hidden="true" />
            T20 field map
          </div>
          <div className="mt-4">
            <CricketPitchIllustration />
          </div>
        </div>
      </section>

      {!isSupabaseConfigured && <SetupBanner />}

      {isSupabaseConfigured && (
        <section aria-labelledby="match-centre-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Match centre</p>
              <h2 id="match-centre-heading" className="mt-1 font-display text-2xl font-semibold tracking-tight text-foreground">Matches</h2>
            </div>
            <Link to="/results" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-[#1769aa] transition-colors hover:text-[#125889] dark:text-[#8ec4f2]">
              All results <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>

          <div role="tablist" aria-label="Match status" className="mt-4 flex gap-5 border-b border-border">
            {(['Live', 'Recent', 'Upcoming'] as const).map((category) => (
              <button
                key={category}
                id={`match-tab-${category.toLowerCase()}`}
                type="button"
                role="tab"
                aria-selected={matchCategory === category}
                aria-controls="match-list-panel"
                onClick={() => setMatchCategory(category)}
                className={`-mb-px border-b-2 px-1 pb-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa] ${
                  matchCategory === category
                    ? 'border-[#1769aa] font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div id="match-list-panel" role="tabpanel" aria-labelledby={`match-tab-${matchCategory.toLowerCase()}`} className="mt-4">
            {matchesFailed ? (
              <p role="alert" className="border-t border-border py-5 text-sm text-muted-foreground">
                Could not load matches: {matchesError instanceof Error ? matchesError.message : 'The match archive is unavailable.'}
              </p>
            ) : matches.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {matches.map((match) => <MatchCard key={match.id} match={match} />)}
              </div>
            ) : homeData ? (
              <p className="border-t border-border py-5 text-sm text-muted-foreground">No {matchCategory.toLowerCase()} matches in the archive right now.</p>
            ) : (
              <p role="status" className="border-t border-border py-5 text-sm text-muted-foreground">Loading matches...</p>
            )}
          </div>
        </section>
      )}

      {isSupabaseConfigured && (
        <>
          <FeaturedCompetitionsSection />
          <FeaturedPlayersSection />
          <ArchiveOverviewSection />
          <ArchiveRecordsSection />
        </>
      )}
    </main>
  );
}
