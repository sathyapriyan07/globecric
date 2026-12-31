import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { sanitizeUrl } from '../../lib/constants';
import { buildResultsUrl, type MatchLeagueInfo } from '../../lib/resultsLeague';
import type { CricketMatch } from '../../types/database';

interface ResultsLeagueOption {
  info: MatchLeagueInfo;
  matches: CricketMatch[];
  completedCount: number;
}

interface ResultsSeasonOption {
  year: string;
  competitionKey: string;
  competitionLabel: string;
  matches: CricketMatch[];
  completedCount: number;
  formats: string[];
  teamNames: string[];
  winner: string | null;
  winnerLogoUrl: string | null;
  winnerColorHex: string;
  winnerShortCode: string;
  status: 'Completed' | 'Ongoing' | 'Upcoming';
}

interface ResultsLandingProps {
  leagues: ResultsLeagueOption[];
  activeLeague: ResultsLeagueOption | null;
  seasons: ResultsSeasonOption[];
  leagueLogos: Map<string, string>;
  onSelectLeague: (key: string) => void;
}

type StatusFilter = 'All' | ResultsSeasonOption['status'];
type SortOrder = 'newest' | 'oldest';

const statusFilters: StatusFilter[] = ['All', 'Completed', 'Ongoing', 'Upcoming'];

function getSeasonHref(season: ResultsSeasonOption): string {
  if (season.year !== 'Unknown') {
    return buildResultsUrl(season.year, season.competitionKey);
  }
  return `/results/Unknown?league=${encodeURIComponent(season.competitionKey)}`;
}

function statusColor(status: ResultsSeasonOption['status']): string {
  if (status === 'Completed') return 'text-[#35634E] dark:text-[#A7D0B4]';
  if (status === 'Ongoing') return 'text-[#8A5A00] dark:text-[#E6C47A]';
  return 'text-[#657268] dark:text-[#A7B0A9]';
}

function teamInitials(name: string, shortCode: string): string {
  if (shortCode.trim()) return shortCode.slice(0, 3).toUpperCase();
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

export function ResultsLanding({
  leagues,
  activeLeague,
  seasons,
  leagueLogos,
  onSelectLeague,
}: ResultsLandingProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');

  const visibleSeasons = useMemo(() => {
    const term = search.trim().toLowerCase();
    return seasons
      .filter((season) => {
        if (statusFilter !== 'All' && season.status !== statusFilter) return false;
        if (!term) return true;
        const searchable = [
          season.year,
          season.competitionLabel,
          ...season.formats,
          ...season.teamNames,
          season.winner ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return searchable.includes(term);
      })
      .sort((a, b) => {
        const aUnknown = a.year === 'Unknown';
        const bUnknown = b.year === 'Unknown';
        if (aUnknown !== bUnknown) return aUnknown ? 1 : -1;
        if (aUnknown) return a.competitionLabel.localeCompare(b.competitionLabel);
        const yearOrder = a.year.localeCompare(b.year);
        if (yearOrder !== 0) return sortOrder === 'newest' ? -yearOrder : yearOrder;
        return a.competitionLabel.localeCompare(b.competitionLabel);
      });
  }, [search, seasons, sortOrder, statusFilter]);

  const matchCount = seasons.reduce((sum, season) => sum + season.matches.length, 0);
  const completedCount = seasons.reduce((sum, season) => sum + season.completedCount, 0);
  const seasonCount = seasons.filter((season) => season.year !== 'Unknown').length;
  const activeLabel = activeLeague?.info.label ?? 'All Competitions';

  return (
    <main className="min-h-screen min-w-0 overflow-x-clip bg-[#F5F6F3] text-[#1B2822] dark:bg-[#111312] dark:text-[#F0F2EF]">
      <div className="mx-auto max-w-7xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-8 sm:px-8 sm:pt-10">
        <header className="border-b border-[#D8DED9] pb-6 dark:border-white/10">
          <p className="text-sm text-[#657268] dark:text-[#A7B0A9]">T20 cricket archive</p>
          <h1
            className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
            style={{ fontFamily: 'Manrope, "Inter Variable", sans-serif' }}
          >
            Results archive
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#58665D] dark:text-[#ADB6AF]">
            Season-by-season results across T20 competitions
          </p>
        </header>

        <dl
          aria-label="Archive statistics"
          className="grid grid-cols-3 border-b border-[#D8DED9] dark:border-white/10"
        >
          {[
            { label: 'Matches', value: matchCount },
            { label: 'Seasons', value: seasonCount },
            { label: 'Completed', value: completedCount },
          ].map((stat, index) => (
            <div
              key={stat.label}
              className={`py-5 ${index > 0 ? 'border-l border-[#D8DED9] pl-4 dark:border-white/10 sm:pl-6' : 'pr-4 sm:pr-6'}`}
            >
              <dt className="text-xs text-[#657268] dark:text-[#A7B0A9]">{stat.label}</dt>
              <dd className="mt-1 text-2xl font-medium tracking-tight tabular-nums sm:text-3xl">
                {stat.value.toLocaleString()}
              </dd>
            </div>
          ))}
        </dl>

        <nav
          aria-label="Filter results by competition"
          className="-mx-4 mt-2 flex min-w-0 snap-x overflow-x-auto border-b border-[#D8DED9] px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-white/10 sm:mx-0 sm:px-0"
        >
          <button
            type="button"
            aria-pressed={!activeLeague}
            onClick={() => onSelectLeague('')}
            className={`flex min-h-12 shrink-0 snap-start items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#073B2D] ${
              activeLeague
                ? 'border-transparent text-[#657268] hover:text-[#1B2822] dark:text-[#A7B0A9] dark:hover:text-white'
                : 'border-[#073B2D] bg-[#E9EEE9] font-medium text-[#073B2D] dark:border-[#B7D1BF] dark:bg-white/[0.06] dark:text-[#D3E5D8]'
            }`}
          >
            <span>All Competitions</span>
            <span className="text-xs text-[#657268] dark:text-[#A7B0A9]">
              {matchCount.toLocaleString()}
            </span>
          </button>
          {leagues.map((league) => {
            const selected = activeLeague?.info.key === league.info.key;
            const logo = sanitizeUrl(leagueLogos.get(league.info.key));
            return (
              <button
                key={league.info.key}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectLeague(league.info.key)}
                className={`flex min-h-12 shrink-0 snap-start items-center gap-2 border-b-2 px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#073B2D] ${
                  selected
                    ? 'border-[#073B2D] bg-[#E9EEE9] font-medium text-[#073B2D] dark:border-[#B7D1BF] dark:bg-white/[0.06] dark:text-[#D3E5D8]'
                    : 'border-transparent text-[#657268] hover:text-[#1B2822] dark:text-[#A7B0A9] dark:hover:text-white'
                }`}
              >
                {logo ? (
                  <img
                    src={logo}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 shrink-0 object-contain"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-5 min-w-5 shrink-0 items-center justify-center text-[9px] font-semibold text-[#657268] dark:text-[#A7B0A9]"
                  >
                    {league.info.shortCode.slice(0, 3)}
                  </span>
                )}
                <span>{league.info.label}</span>
                <span className="text-xs text-[#657268] dark:text-[#A7B0A9]">
                  {league.matches.length.toLocaleString()}
                </span>
              </button>
            );
          })}
        </nav>

        <section className="pt-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm text-[#657268] dark:text-[#A7B0A9]">{activeLabel}</p>
              <h2
                className="mt-1 text-2xl font-semibold tracking-tight"
                style={{ fontFamily: 'Manrope, "Inter Variable", sans-serif' }}
              >
                Season archive
              </h2>
            </div>
            <label className="relative block sm:w-72">
              <span className="sr-only">Search seasons or teams</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#657268] dark:text-[#A7B0A9]"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Season or team"
                className="h-10 w-full rounded-md border border-[#D8DED9] bg-white pl-9 pr-3 text-sm outline-none placeholder:text-[#77847D] focus:border-[#52705D] focus:ring-2 focus:ring-[#52705D]/20 dark:border-white/15 dark:bg-[#191C1A] dark:text-[#F0F2EF] dark:placeholder:text-[#A7B0A9]"
              />
            </label>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#D8DED9] pb-3 dark:border-white/10">
            <div
              role="group"
              aria-label="Filter seasons by status"
              className="flex gap-4 overflow-x-auto"
            >
              {statusFilters.map((status) => {
                const selected = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setStatusFilter(status)}
                    className={`shrink-0 border-b-2 pb-2 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073B2D] ${
                      selected
                        ? 'border-[#073B2D] font-medium text-[#073B2D] dark:border-[#B7D1BF] dark:text-[#D3E5D8]'
                        : 'border-transparent text-[#657268] hover:text-[#1B2822] dark:text-[#A7B0A9] dark:hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-sm text-[#657268] dark:text-[#A7B0A9]">
              <span>Sort</span>
              <select
                value={sortOrder}
                onChange={(event) =>
                  setSortOrder(event.target.value === 'oldest' ? 'oldest' : 'newest')
                }
                className="h-8 rounded-md border border-[#D8DED9] bg-transparent px-2 text-sm text-[#1B2822] outline-none focus-visible:ring-2 focus-visible:ring-[#52705D]/30 dark:border-white/15 dark:text-[#F0F2EF]"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
              </select>
            </label>
          </div>

          {visibleSeasons.length > 0 ? (
            <ul className="divide-y divide-[#D8DED9] border-b border-[#D8DED9] dark:divide-white/10 dark:border-white/10">
              {visibleSeasons.map((season) => {
                const winnerLogo = sanitizeUrl(season.winnerLogoUrl);
                const visibleTeams = season.teamNames.slice(0, 3);
                const additionalTeams = season.teamNames.length - visibleTeams.length;
                return (
                  <li key={`${season.competitionKey}-${season.year}`}>
                    <Link
                      to={getSeasonHref(season)}
                      aria-label={`View ${season.year} ${season.competitionLabel} results`}
                      className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#073B2D] sm:grid-cols-[minmax(7rem,0.7fr)_minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(8rem,0.8fr)_1rem] sm:items-center sm:gap-5"
                    >
                      <div className="min-w-0">
                        <p
                          className="text-2xl font-medium leading-none tracking-tight sm:text-3xl"
                          style={{ fontFamily: 'Manrope, "Inter Variable", sans-serif' }}
                        >
                          {season.year}
                        </p>
                        <p className="mt-2 text-xs text-[#657268] dark:text-[#A7B0A9]">
                          {season.formats.join(' / ') || 'T20'} · {season.teamNames.length} teams
                        </p>
                      </div>

                      <div className="col-span-2 min-w-0 sm:col-span-1">
                        <p className="text-xs text-[#657268] dark:text-[#A7B0A9]">
                          {season.competitionLabel}
                        </p>
                        <p
                          className="mt-1 truncate text-sm text-[#1B2822] dark:text-[#E5E9E6]"
                          title={season.teamNames.join(', ')}
                        >
                          {visibleTeams.length > 0 ? visibleTeams.join(' · ') : 'Teams unavailable'}
                          {additionalTeams > 0 ? ` +${additionalTeams}` : ''}
                        </p>
                      </div>

                      <div className="col-span-2 min-w-0 sm:col-span-1">
                        <p className="text-xs text-[#657268] dark:text-[#A7B0A9]">Season winner</p>
                        <div className="mt-1 flex min-w-0 items-center gap-2">
                          {season.winner ? (
                            winnerLogo ? (
                              <img
                                src={winnerLogo}
                                alt=""
                                aria-hidden="true"
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="h-6 w-6 shrink-0 object-contain"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-[8px] font-semibold text-white"
                                style={{ backgroundColor: season.winnerColorHex || '#64736A' }}
                              >
                                {teamInitials(season.winner, season.winnerShortCode)}
                              </span>
                            )
                          ) : (
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#9AA49D]"
                            />
                          )}
                          <span className="truncate text-sm font-medium">
                            {season.winner ?? 'Not recorded'}
                          </span>
                        </div>
                      </div>

                      <div className="col-span-1 text-left sm:col-span-1 sm:text-left">
                        <p className="text-xs text-[#657268] dark:text-[#A7B0A9]">
                          {season.matches.length} matches
                        </p>
                        <p className="mt-1 text-xs text-[#657268] dark:text-[#A7B0A9]">
                          {season.completedCount} completed
                        </p>
                        <p className={`mt-1 text-xs font-medium ${statusColor(season.status)}`}>
                          {season.status}
                        </p>
                      </div>

                      <ArrowRight
                        aria-hidden="true"
                        className="col-start-2 row-start-1 h-4 w-4 self-center text-[#657268] transition-transform group-hover:translate-x-0.5 group-hover:text-[#073B2D] dark:text-[#A7B0A9] dark:group-hover:text-[#D3E5D8] sm:col-auto sm:row-auto"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="border-b border-[#D8DED9] py-12 text-center dark:border-white/10">
              <h3 className="text-lg font-medium">
                {seasons.length ? 'No seasons found' : 'No results yet'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#657268] dark:text-[#A7B0A9]">
                {seasons.length
                  ? 'Try another season, team, or status filter.'
                  : 'Import scorecards to start building the results archive.'}
              </p>
              {seasons.length ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('All');
                  }}
                  className="mt-4 text-sm font-medium text-[#073B2D] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073B2D] dark:text-[#D3E5D8]"
                >
                  Clear filters
                </button>
              ) : (
                <Link
                  to="/admin"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#073B2D] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073B2D] dark:text-[#D3E5D8]"
                >
                  Open Admin Importer
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
