import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Search, Users } from '../components/ui/muiIcons';
import { Alert, Box, Button, Container, Paper, Skeleton, Typography } from '@mui/material';
import { Link, useParams } from 'react-router-dom';
import { MatchResultCard } from '../components/MatchResultCard';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PillNavTabs } from '../components/ui/PillNavTabs';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import { useTheme } from '../context/ThemeContext';
import { useAllMatchesForResults, useLeagueLeaderboards } from '../hooks/useMatchQueries';
import { useLeagueByCode, usePlayers, useTeams } from '../hooks/useQueries';
import { getLeagueTheme, ROLE_META, sanitizeUrl } from '../lib/constants';
import { getDisplayCompetitionName, getMatchLeagueInfo } from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch, League } from '../types/database';

function getMatchYear(match: CricketMatch): string {
  return (
    match.match_date.match(/^(\d{4})/)?.[1] ??
    match.season.match(/(\d{4})/)?.[1] ??
    ''
  );
}

function matchesLeague(match: CricketMatch, league: League, teamIds: Set<string>): boolean {
  const linkedLeagueId = match.league_id ?? match.league?.id;
  if (linkedLeagueId) return linkedLeagueId === league.id;

  const matchCompetition = getMatchLeagueInfo(match);
  const normalizedCode = (value: string | undefined) => value?.trim().toLowerCase() ?? '';
  if (
    [matchCompetition.code, matchCompetition.shortCode].some(
      (code) => normalizedCode(code) === normalizedCode(league.code)
    ) ||
    normalizedCode(matchCompetition.label) === normalizedCode(league.name)
  ) {
    return true;
  }

  return Boolean(
    (match.home_team_id && teamIds.has(match.home_team_id)) ||
      (match.away_team_id && teamIds.has(match.away_team_id))
  );
}

function SearchableYearSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: string[];
  onChange: (year: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const filteredOptions = options.filter((option) =>
    (option === 'ALL' ? 'All years' : option).toLowerCase().includes(search.trim().toLowerCase())
  );
  const selectedLabel = value === 'ALL' ? 'All years' : value;

  return (
    <div className="relative w-full sm:w-52">
      <label htmlFor="league-results-year" className="sr-only">
        Search results by year
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
        <input
          id="league-results-year"
          type="text"
          role="combobox"
          aria-label="Search results by year"
          aria-expanded={open}
          aria-autocomplete="list"
          value={open ? search : selectedLabel}
          onFocus={() => {
            setSearch('');
            setOpen(true);
          }}
          onChange={(event) => {
            setSearch(event.target.value);
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'Enter' && filteredOptions[0]) {
              onChange(filteredOptions[0]);
              setSearch('');
              setOpen(false);
            }
          }}
          placeholder="Search year…"
          className="apple-input w-full py-2 pl-9 pr-9 text-xs"
        />
        <button
          type="button"
          aria-label={open ? 'Close year options' : 'Open year options'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setSearch('');
            setOpen((isOpen) => !isOpen);
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#86868B] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div
          role="listbox"
          aria-label="Available match result years"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-black/[0.08] bg-white p-1 shadow-lg dark:border-white/[0.1] dark:bg-[#202124]"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option) => (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={value === option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(option);
                  setSearch('');
                  setOpen(false);
                }}
                className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  value === option
                    ? 'bg-[#EAF2FF] text-[#005DBA] dark:bg-[#142A48] dark:text-[#B9D7FF]'
                    : 'text-[#1D1D1F] hover:bg-[#F6F7F6] dark:text-[#F5F5F7] dark:hover:bg-white/[0.06]'
                }`}
              >
                {option === 'ALL' ? 'All years' : option}
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              No matching years
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LeagueDetailContent({ league }: { league: League }) {
  const { isDark } = useTheme();
  const {
    data: allLeagueTeams = [],
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsErrorDetails,
    refetch: refetchTeams,
  } = useTeams(league.id, false);
  const {
    isError: playersError,
    error: playersErrorDetails,
    refetch: refetchPlayers,
  } = usePlayers(league.id, true, true);
  const {
    data: allMatches = [],
    isLoading: matchesLoading,
    isError: matchesError,
    error: matchesErrorDetails,
    refetch: refetchMatches,
  } = useAllMatchesForResults();
  const [selectedMatchYear, setSelectedMatchYear] = useState('ALL');
  const [showAllMatchResults, setShowAllMatchResults] = useState(false);
  const [activeLeagueTab, setActiveLeagueTab] = useState('matches');

  const theme = getLeagueTheme(league.code, isDark);
  const logoUrl = sanitizeUrl(league.logo_url);
  const teams = useMemo(
    () => allLeagueTeams.filter((team) => team.is_active),
    [allLeagueTeams]
  );
  const leagueTeamIds = useMemo(
    () => new Set(allLeagueTeams.map((team) => team.id)),
    [allLeagueTeams]
  );
  const leagueMatches = useMemo(
    () =>
      allMatches
        .filter((match) => matchesLeague(match, league, leagueTeamIds))
        .sort(
          (a, b) =>
            (b.match_date || '').localeCompare(a.match_date || '') ||
            (b.created_at || '').localeCompare(a.created_at || '')
        ),
    [allMatches, league, leagueTeamIds]
  );
  const {
    data: leaderboardRows = [],
    isLoading: leaderboardLoading,
    isError: leaderboardError,
    refetch: refetchLeaderboard,
  } = useLeagueLeaderboards(league.id);
  const seasonCount = useMemo(
    () => new Set(leagueMatches.map((match) => match.season?.trim() || getMatchYear(match)).filter(Boolean)).size,
    [leagueMatches]
  );
  const titleHistory = useMemo(() => {
    const seasons = new Map<string, CricketMatch[]>();
    for (const match of leagueMatches) {
      const season = match.season?.trim() || getMatchYear(match);
      if (!season) continue;
      const seasonMatches = seasons.get(season) ?? [];
      seasonMatches.push(match);
      seasons.set(season, seasonMatches);
    }

    return [...seasons.entries()]
      .map(([season, seasonMatches]) => {
        const finalMatch = seasonMatches
          .filter(
            (match) =>
              match.status === 'Completed' &&
              match.winning_team?.trim() &&
              /\bfinals?\b/i.test(`${match.match_number} ${match.title}`)
          )
          .sort((a, b) => (a.match_date ?? '').localeCompare(b.match_date ?? ''))
          .at(-1);
        return { season, winner: finalMatch?.winning_team.trim() ?? '' };
      })
      .sort((a, b) => {
        const aYear = a.season.match(/\d{4}/)?.[0] ?? '';
        const bYear = b.season.match(/\d{4}/)?.[0] ?? '';
        return bYear.localeCompare(aYear) || b.season.localeCompare(a.season);
      });
  }, [leagueMatches]);
  const mostTitles = useMemo(() => {
    const seasons = new Map<string, CricketMatch[]>();
    for (const match of leagueMatches) {
      const year = getMatchYear(match);
      if (!year) continue;
      const seasonMatches = seasons.get(year) ?? [];
      seasonMatches.push(match);
      seasons.set(year, seasonMatches);
    }

    const titleCounts = new Map<string, { name: string; count: number }>();
    for (const seasonMatches of seasons.values()) {
      const finalMatch = seasonMatches
        .filter(
          (match) =>
            match.status === 'Completed' &&
            match.winning_team?.trim() &&
            /\bfinals?\b/i.test(`${match.match_number} ${match.title}`)
        )
        .sort((a, b) => (a.match_date ?? '').localeCompare(b.match_date ?? ''))
        .at(-1);
      const winner = finalMatch?.winning_team.trim();
      if (!winner) continue;
      const key = winner.toLowerCase();
      const current = titleCounts.get(key);
      titleCounts.set(key, { name: current?.name ?? winner, count: (current?.count ?? 0) + 1 });
    }

    return [...titleCounts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  }, [leagueMatches]);
  const matchYears = useMemo(
    () =>
      [...new Set(leagueMatches.map(getMatchYear).filter(Boolean))].sort((a, b) =>
        b.localeCompare(a)
      ),
    [leagueMatches]
  );
  const matchYearOptions = useMemo(() => ['ALL', ...matchYears], [matchYears]);
  const filteredLeagueMatches = useMemo(
    () =>
      selectedMatchYear === 'ALL'
        ? leagueMatches
        : leagueMatches.filter((match) => getMatchYear(match) === selectedMatchYear),
    [leagueMatches, selectedMatchYear]
  );
  const visibleLeagueMatches = showAllMatchResults
    ? filteredLeagueMatches
    : filteredLeagueMatches.slice(0, 3);
  const playersHref = `/players?league=${encodeURIComponent(league.code)}`;
  const leaderboardDefinitions = [
    { key: 'runs', title: 'Most Runs' },
    { key: 'wickets', title: 'Most Wickets' },
    { key: 'hundreds', title: 'Most 100s' },
    { key: 'fifties', title: 'Most 50s' },
    { key: 'fours', title: 'Most 4s' },
    { key: 'sixes', title: 'Most 6s' },
    { key: 'not_outs', title: 'Most Not Outs' },
    { key: 'highest_score', title: 'Highest Score' },
    { key: 'ducks', title: 'Most Ducks' },
    { key: 'best_bowling', title: 'Best Bowling' },
    { key: 'five_wickets', title: 'Most 5 Wicket Hauls' },
    { key: 'four_wickets', title: 'Most 4 Wicket Hauls' },
    { key: 'three_wickets', title: 'Most 3 Wicket Hauls' },
    { key: 'fastest_50', title: 'Fastest 50' },
    { key: 'fastest_100', title: 'Fastest 100' },
    { key: 'most_sixes_in_innings', title: 'Most 6s in an Innings' },
    { key: 'most_fours_in_innings', title: 'Most 4s in an Innings' },
    { key: 'most_boundaries_in_innings', title: 'Most Boundaries in an Innings' },
  ].map((definition) => ({
    ...definition,
    players: leaderboardRows.filter((row) => row.metric_key === definition.key),
  }));

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:space-y-7 sm:px-6 sm:py-10">
      <Link
        to="/leagues"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] transition-colors hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All leagues
      </Link>

      <section className="space-y-3">
        <div className="flex flex-col gap-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-4">
          <div className="flex min-w-0 items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20"
              />
            ) : (
              <span
                className="grid h-16 w-16 shrink-0 place-items-center font-display text-sm font-semibold sm:h-20 sm:w-20"
                style={{ color: theme.accent }}
              >
                {league.code}
              </span>
            )}
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">
                <span>{league.country}</span>
                <span aria-hidden="true">·</span>
                <span>{getDisplayCompetitionName(league.format)}</span>
              </div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-3xl">
                {getDisplayCompetitionName(league.name)}
              </h1>
            </div>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Link to={playersHref} className="apple-btn-secondary flex-1 px-3 py-2 text-center text-xs sm:flex-none">
              Browse players
            </Link>
            <Link to="/teams" className="apple-btn-primary flex-1 px-3 py-2 text-center text-xs sm:flex-none">
              Browse teams
            </Link>
          </div>
        </div>


      </section>

      <PillNavTabs
        items={[
          { key: 'info', label: 'Info' },
          { key: 'history', label: 'History' },
          { key: 'leaderboards', label: 'Leaderboards' },
          { key: 'matches', label: 'Matches' },
          { key: 'teams', label: 'Teams' },
        ]}
        selectedKey={activeLeagueTab}
        onSelectionChange={setActiveLeagueTab}
        ariaLabel="League content"
        size="md"
        surface="none"
      />

      {activeLeagueTab === 'info' && (
        <section aria-label="League information" className="space-y-3">
          <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            About this league
          </h2>
          <dl className="mt-3">
            {[
              { label: 'Country', value: league.country },
              { label: 'Format', value: league.format },
              { label: 'No. of seasons', value: String(seasonCount) },
              { label: 'Most titles', value: mostTitles ? `${mostTitles.name} (${mostTitles.count})` : '—' },
              { label: 'Status', value: league.is_active ? 'Active' : 'Inactive' },
            ].map((item) => (
              <div key={item.label} className="border-t border-[#D9D9DE] py-3 dark:border-[#38383D]">
                <dt className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">{item.label}</dt>
                <dd className="mt-1 text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {activeLeagueTab === 'history' && (
        <section aria-label="League title history" className="space-y-3">
          <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Title winners by year
          </h2>
          {titleHistory.length > 0 ? (
            <ul className="m-0 list-none p-0">
              {titleHistory.map(({ season, winner }) => (
                <li key={season} className="flex items-center justify-between gap-4 border-t border-[#D9D9DE] py-3 dark:border-[#38383D]">
                  <span className="text-sm text-[#6E6E73] dark:text-[#A1A1AA]">{season}</span>
                  <span className="text-right text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{winner || '—'}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-[#D9D9DE] py-3 text-sm text-[#6E6E73] dark:border-[#38383D] dark:text-[#A1A1AA]">
              No title winners are recorded yet.
            </p>
          )}
        </section>
      )}

      {activeLeagueTab === 'leaderboards' && (
        <section aria-label="League leaderboards" className="space-y-3">
          <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            League leaderboards
          </h2>
          {leaderboardError ? (
            <div className="border-t border-[#D9D9DE] py-3 text-sm text-[#6E6E73] dark:border-[#38383D] dark:text-[#A1A1AA]">
              Could not load leaderboard stats.{' '}
              <button type="button" onClick={() => void refetchLeaderboard()} className="font-medium text-[#005DBA] hover:underline dark:text-[#8ABEFF]">
                Try again
              </button>
            </div>
          ) : leaderboardLoading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="space-y-3 border-t border-[#D9D9DE] pt-3 dark:border-[#38383D]">
                  <div className="h-4 w-28 animate-pulse rounded bg-[#E5E5EA] dark:bg-[#38383D]" />
                  <div className="h-11 animate-pulse rounded bg-[#F1F1F3] dark:bg-[#25252A]" />
                </div>
              ))}
            </div>
          ) : leaderboardRows.length > 0 ? (
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {leaderboardDefinitions.map((board) => (
                <section key={board.title} className="min-w-0 border-t border-[#D9D9DE] py-3 dark:border-[#38383D]">
                  <h3 className="mb-2 text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{board.title}</h3>
                  {board.players.length > 0 ? (
                    <ol className="m-0 list-none p-0">
                      {board.players.map((leader, index) => (
                          <li key={`${board.title}-${leader.player_id ?? leader.player_name}`} className={`flex items-center gap-2.5 py-2 ${index > 0 ? 'border-t border-[#ECECF0] dark:border-[#303036]' : ''}`}>
                            <PlayerAvatar
                              name={leader.player_name}
                              imageUrl={leader.card_image_url || leader.image_url}
                              size="sm"
                              shape="circle"
                              fallbackToPlayerPlaceholder
                            />
                            <span className="min-w-0 flex-1 truncate text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">{leader.player_name}</span>
                            <span className="shrink-0 text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">{leader.display_value}</span>
                          </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="py-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No stats available</p>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <p className="border-t border-[#D9D9DE] py-3 text-sm text-[#6E6E73] dark:border-[#38383D] dark:text-[#A1A1AA]">
              No match stats are available for this league yet.
            </p>
          )}
        </section>
      )}

      {activeLeagueTab === 'matches' && <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Match Results
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              {filteredLeagueMatches.length > 3 && !showAllMatchResults
                ? `Showing 3 most recent of ${filteredLeagueMatches.length} matches`
                : `${filteredLeagueMatches.length} ${filteredLeagueMatches.length === 1 ? 'match' : 'matches'}`}
              {selectedMatchYear !== 'ALL' ? ` in ${selectedMatchYear}` : ' across all years'}
            </p>
          </div>
          <SearchableYearSelect
            value={selectedMatchYear}
            options={matchYearOptions}
            onChange={(year) => {
              setSelectedMatchYear(year);
              setShowAllMatchResults(false);
            }}
          />
        </div>

        {matchesError ? (
          <div className="apple-card space-y-3 rounded-xl bg-white p-4 dark:bg-[#1C1C21]">
            <p className="text-xs text-red-600 dark:text-red-400">
              {matchesErrorDetails instanceof Error
                ? matchesErrorDetails.message
                : 'Could not load match results.'}
            </p>
            <button
              type="button"
              onClick={() => void refetchMatches()}
              className="apple-btn-secondary px-3 py-1.5 text-xs"
            >
              Try again
            </button>
          </div>
        ) : matchesLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((item) => (
              <div key={item} className="apple-card h-20 animate-pulse bg-white dark:bg-[#1C1C21]" />
            ))}
          </div>
        ) : filteredLeagueMatches.length === 0 ? (
          <div className="apple-card rounded-xl bg-white p-5 text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
            No match results are available{selectedMatchYear !== 'ALL' ? ` for ${selectedMatchYear}` : ''}.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleLeagueMatches.map((match) => (
                <MatchResultCard key={match.id} match={match} />
              ))}
            </div>
            {filteredLeagueMatches.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllMatchResults((showAll) => !showAll)}
                className="w-full py-2 text-xs font-medium text-[#005DBA] hover:underline dark:text-[#8ABEFF]"
              >
                {showAllMatchResults ? 'Show only 3 recent matches' : `Show all ${filteredLeagueMatches.length} matches`}
              </button>
            )}
          </div>
        )}
      </section>}

      {activeLeagueTab === 'teams' && <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Teams
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              Active teams in {getDisplayCompetitionName(league.name)}.
            </p>
          </div>
          <Link
            to="/teams"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#005DBA] hover:underline dark:text-[#8ABEFF]"
          >
            All teams <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {teamsError ? (
          <div className="apple-card space-y-3 rounded-xl bg-white p-4 dark:bg-[#1C1C21]">
            <p className="text-xs text-red-600 dark:text-red-400">
              {teamsErrorDetails instanceof Error ? teamsErrorDetails.message : 'Could not load teams.'}
            </p>
            <button type="button" onClick={() => void refetchTeams()} className="apple-btn-secondary px-3 py-1.5 text-xs">
              Try again
            </button>
          </div>
        ) : teamsLoading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div key={item} className="apple-card h-24 animate-pulse bg-white dark:bg-[#1C1C21]" />
            ))}
          </div>
        ) : teams.length === 0 ? (
          <div className="apple-card rounded-xl bg-white p-5 text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
            No active teams are assigned to this league.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {teams.map((team) => (
              <Link
                key={team.id}
                to={`/teams/${team.id}`}
                className="apple-card group flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 transition-transform hover:-translate-y-0.5 dark:bg-[#1C1C21]"
              >
                <TeamEmblem team={team} size="sm" bare />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {team.name}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#86868B] transition-transform group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        )}
      </section>}

      <section className="apple-card flex flex-col gap-3 rounded-2xl bg-white p-4 dark:bg-[#1C1C21] sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-[#EAF2FF] text-[#005DBA] dark:bg-[#142A48] dark:text-[#B9D7FF]">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              League player directory
            </h2>
            <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
              Browse all active player profiles assigned to this league.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {playersError && (
            <button
              type="button"
              onClick={() => void refetchPlayers()}
              className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
            >
              {playersErrorDetails instanceof Error ? 'Retry player list' : 'Players unavailable'}
            </button>
          )}
          <Link to={playersHref} className="apple-btn-primary inline-flex items-center gap-1.5 px-3 py-2 text-xs">
            Browse players <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </main>
  );
}

export function LeagueDetailPage() {
  const { code = '' } = useParams<{ code: string }>();
  const { data: league, isLoading, isError, error, refetch } = useLeagueByCode(code);

  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <SetupBanner />
      </main>
    );
  }

  if (isLoading) {
    return (
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
        <Box role="status" aria-label="Loading league details" sx={{ display: 'grid', gap: 2 }}>
          <Skeleton variant="rounded" height={160} />
          <Skeleton variant="rounded" height={224} />
        </Box>
      </Container>
    );
  }

  if (isError) {
    return (
      <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 6 } }}>
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          <Typography component="h1" variant="subtitle1" sx={{ fontWeight: 600 }}>
            Could not load league
          </Typography>
          <Typography variant="body2">
            {error instanceof Error ? error.message : 'Unexpected database error'}
          </Typography>
        </Alert>
      </Container>
    );
  }

  if (!league) {
    return (
      <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 6 } }}>
        <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 } }}>
          <Typography component="h1" variant="h6" gutterBottom>
            League not found
          </Typography>
          <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
            No league matches the code “{code}”.
          </Typography>
          <Button component={Link} to="/leagues" variant="contained" size="small">
            Browse leagues
          </Button>
        </Paper>
      </Container>
    );
  }

  return <LeagueDetailContent league={league} />;
}
