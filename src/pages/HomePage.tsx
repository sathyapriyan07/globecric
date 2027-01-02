import { useState } from 'react';
import { Box, Button, Container, Tab, Tabs, Typography } from '@mui/material';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight } from '../components/ui/muiIcons';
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

  return (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${side === 'away' ? 'flex-row-reverse' : ''}`}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden">
        {logo ? (
          <img src={logo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-9 w-9 object-contain" />
        ) : (
          <span className="text-[11px] font-medium" style={{ color }}>{code.slice(0, 3)}</span>
        )}
      </div>
      <div className={`min-w-0 flex-1 ${side === 'away' ? 'text-right' : ''}`}>
        <div className="truncate text-xs font-medium text-foreground">{code}</div>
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
      className="grid gap-3 py-4 text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:grid-cols-[minmax(140px,0.8fr)_minmax(0,1.8fr)_minmax(180px,1fr)] sm:items-center sm:gap-5 sm:py-5"
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0 truncate text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">{competition}</span>
          <span className="mx-2">·</span>{formatMatchDate(match.match_date)}
          <span className="mx-2">·</span>{match.format}
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          {match.status === 'Live' && <span className="h-1.5 w-1.5 rounded-full bg-[#b44b39]" aria-hidden="true" />}
          {statusLabel}
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_20px_minmax(0,1fr)] items-center gap-2">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_64px] items-center gap-2">
          <TeamIdentity match={match} side="home" />
          <div className="text-center">
            <span className={`block whitespace-nowrap font-display text-base font-semibold ${winningSide === 'home' ? 'text-primary' : 'text-foreground'}`}>
              {homeInnings ? `${homeInnings.total_runs}/${homeInnings.total_wickets}` : '—'}
            </span>
            <span className="mt-1 block whitespace-nowrap text-[10px] text-muted-foreground">{homeInnings ? `${homeInnings.overs} overs` : 'Overs unavailable'}</span>
          </div>
        </div>
        <span className="text-center text-[11px] font-medium text-muted-foreground">v</span>
        <div className="grid min-w-0 grid-cols-[64px_minmax(0,1fr)] items-center gap-2">
          <div className="text-center">
            <span className={`block whitespace-nowrap font-display text-base font-semibold ${winningSide === 'away' ? 'text-primary' : 'text-foreground'}`}>
              {awayInnings ? `${awayInnings.total_runs}/${awayInnings.total_wickets}` : '—'}
            </span>
            <span className="mt-1 block whitespace-nowrap text-[10px] text-muted-foreground">{awayInnings ? `${awayInnings.overs} overs` : 'Overs unavailable'}</span>
          </div>
          <TeamIdentity match={match} side="away" />
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-between gap-3 sm:justify-end">
        <span className="min-w-0 truncate text-[13px] text-muted-foreground">{result}</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary">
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
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: { xs: 5, sm: 7 }, overflowX: 'clip' }}>
      <Box component="section" aria-labelledby="home-heading" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 0.9fr) minmax(0, 1.1fr)' }, gap: { xs: 3, md: 5 }, alignItems: 'end' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary">The T20 archive · 2026</Typography>
          <Typography
            id="home-heading"
            component="h1"
            variant="h2"
            sx={{
              mt: 1.5,
              maxWidth: 640,
              fontFamily: '"Hundred Display", sans-serif',
              fontSize: { xs: '2rem', sm: '2.75rem' },
              lineHeight: 1.12,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              wordSpacing: '0.12em',
            }}
          >
            The world of T20, documented
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 520, lineHeight: 1.65 }}>
            Explore players, teams, competitions, matches and statistics from across the T20 cricket universe
          </Typography>
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ maxWidth: 680 }}>
            <GlobalSearch />
          </Box>
          <Box component="nav" aria-label="Archive sections" sx={{ mt: 2, display: 'flex', gap: 1, flexWrap: { xs: 'wrap', sm: 'nowrap' }, overflowX: { xs: 'visible', sm: 'auto' }, borderBottom: 1, borderColor: 'divider' }}>
            {QUICK_LINKS.map(({ label, to }) => (
              <Button
                key={to}
                component={NavLink}
                to={to}
                end={to === '/'}
                color="inherit"
                sx={{
                  flexShrink: 0,
                  px: 1,
                  py: 1.25,
                  borderRadius: 0,
                  borderBottom: 2,
                  borderColor: 'transparent',
                  color: 'text.secondary',
                  '&.active': { borderColor: 'primary.main', color: 'text.primary' },
                }}
              >
                {label}
              </Button>
            ))}
          </Box>
        </Box>
      </Box>

      {!isSupabaseConfigured && <SetupBanner />}

      {isSupabaseConfigured && (
        <section aria-labelledby="match-centre-heading">
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 }}>
            <Box>
              <Typography variant="overline" color="text.secondary">Match centre</Typography>
              <Typography id="match-centre-heading" component="h2" variant="h5" sx={{ mt: 0.5 }}>Matches</Typography>
            </Box>
            <Link to="/results" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary transition-colors hover:opacity-80">
              All results <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </Box>

          <Tabs
            value={matchCategory}
            onChange={(_, value: 'Live' | 'Recent' | 'Upcoming') => setMatchCategory(value)}
            aria-label="Match status"
            sx={{ mt: 2, minHeight: 44, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { minHeight: 44, px: 1.5 } }}
          >
            {(['Live', 'Recent', 'Upcoming'] as const).map((category) => (
              <Tab key={category} label={category} value={category} id={`match-tab-${category.toLowerCase()}`} aria-controls="match-list-panel" />
            ))}
          </Tabs>

          <div id="match-list-panel" role="tabpanel" aria-labelledby={`match-tab-${matchCategory.toLowerCase()}`} className="mt-4">
            {matchesFailed ? (
              <p role="alert" className="border-t border-border py-5 text-sm text-muted-foreground">
                Could not load matches: {matchesError instanceof Error ? matchesError.message : 'The match archive is unavailable.'}
              </p>
            ) : matches.length > 0 ? (
              <div className="divide-y border-b border-border">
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
    </Container>
  );
}
