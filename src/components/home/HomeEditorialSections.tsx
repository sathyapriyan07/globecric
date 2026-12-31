import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { PlayerAvatar } from '../PlayerAvatar';
import { SpotlightCard } from '../ui/SpotlightCard';
import { useHomeArchiveStats, useHomeFeaturedPlayers, useHomeRecords } from '../../hooks/useHomeQueries';
import { useLeagues, useTournaments } from '../../hooks/useQueries';
import { sanitizeUrl } from '../../lib/constants';

function SectionHeading({ id, eyebrow, title, to, linkLabel }: {
  id: string;
  eyebrow: string;
  title: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <header className="mb-4 flex items-end justify-between gap-4">
      <div>
        <p className="text-xs text-muted-foreground">{eyebrow}</p>
        <h2 id={id} className="mt-1 font-display text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
      </div>
      {to && linkLabel && (
        <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-[#1769aa] hover:underline dark:text-[#8ec4f2]">
          {linkLabel} <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      )}
    </header>
  );
}

export function FeaturedCompetitionsSection() {
  const { theme } = useTheme();
  const { data: leagues = [], isLoading: leaguesLoading, isError: leaguesFailed, error: leaguesError } = useLeagues(false);
  const { data: tournaments = [], isLoading: tournamentsLoading, isError: tournamentsFailed, error: tournamentsError } = useTournaments(false);

  const competitions = [
    ...leagues.map((league) => ({
      id: `league-${league.id}`,
      name: league.name,
      code: league.code,
      detail: [league.country, league.format, league.season].filter(Boolean).join(' · '),
      teamCount: league.team_count,
      isActive: league.is_active,
      imageUrl: league.logo_url,
      to: `/leagues/${encodeURIComponent(league.code)}`,
      season: league.season,
    })),
    ...tournaments.map((tournament) => ({
      id: `tournament-${tournament.id}`,
      name: tournament.name,
      code: tournament.short_code,
      detail: [tournament.format, tournament.season].filter(Boolean).join(' · '),
      teamCount: tournament.teams?.length ?? 0,
      isActive: tournament.is_active,
      imageUrl: tournament.teams?.find((team) => team.logo_url)?.logo_url ?? null,
      to: '/leagues',
      season: tournament.season,
    })),
  ].sort((a, b) => Number(b.isActive) - Number(a.isActive) || b.season.localeCompare(a.season)).slice(0, 8);

  return (
    <section aria-labelledby="featured-competitions-heading">
      <SectionHeading id="featured-competitions-heading" eyebrow="Across the archive" title="Competitions" to="/leagues" linkLabel="All competitions" />
      {leaguesFailed || tournamentsFailed ? (
        <p role="alert" className="text-sm text-muted-foreground">
          Could not load competitions: {leaguesFailed ? leaguesError?.message : tournamentsError?.message}
        </p>
      ) : leaguesLoading || tournamentsLoading ? (
        <p role="status" className="text-sm text-muted-foreground">Loading competitions...</p>
      ) : competitions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No competitions in the archive yet.</p>
      ) : (
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
          {competitions.map((competition) => {
            const imageUrl = sanitizeUrl(competition.imageUrl);
            return (
              <SpotlightCard
                key={competition.id}
                theme={theme}
                className="min-w-[220px] max-w-[260px] snap-start flex-1"
              >
                <Link
                  to={competition.to}
                  className="flex h-full flex-col p-4 text-inherit no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1769aa]"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted/40">
                      {imageUrl ? (
                        <img src={imageUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-8 w-8 object-contain" />
                      ) : (
                        <span className="font-display text-xs font-semibold text-muted-foreground">{competition.code.slice(0, 4)}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{competition.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{competition.detail || competition.code}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>{competition.teamCount} teams</span>
                    <span>{competition.isActive ? 'Active' : 'Archive'}</span>
                  </div>
                </Link>
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function FeaturedPlayersSection() {
  const { theme } = useTheme();
  const { data: players = [], isLoading, isError, error } = useHomeFeaturedPlayers();
  return (
    <section aria-labelledby="featured-players-heading">
      <SectionHeading id="featured-players-heading" eyebrow="Player directory" title="Players to know" to="/players" linkLabel="All players" />
      {isError ? (
        <p role="alert" className="text-sm text-muted-foreground">Could not load featured players: {error?.message}</p>
      ) : isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">Loading players...</p>
      ) : players.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active players to feature yet.</p>
      ) : (
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
          {players.map((player) => (
            <SpotlightCard
              key={player.id}
              theme={theme}
              className="min-w-[220px] max-w-[260px] snap-start flex-1"
            >
              <Link
                to={`/players/${player.id}`}
                className="flex h-full items-center gap-3 p-4 text-inherit no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1769aa]"
              >
                <PlayerAvatar name={player.name} imageUrl={player.image_url} size="lg" accentHex="#3e6952" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{player.name}</span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {[player.nationality, player.role, player.team?.short_code].filter(Boolean).join(' · ')}
                  </span>
                  <span className="mt-2 block truncate text-xs text-[#526158] dark:text-[#bdc6bf]">
                    {player.overall_rating !== null
                      ? `Rating ${player.overall_rating}`
                      : `${player.t20_runs} T20 runs · ${player.t20_wickets} wickets`}
                  </span>
                </span>
              </Link>
            </SpotlightCard>
          ))}
        </div>
      )}
    </section>
  );
}

export function ArchiveOverviewSection() {
  const { data, isLoading, isError, error } = useHomeArchiveStats();
  const metrics = [
    { key: 'matches', label: 'Matches', value: data?.matches },
    { key: 'players', label: 'Players', value: data?.players },
    { key: 'teams', label: 'Teams', value: data?.teams },
    { key: 'competitions', label: 'Competitions', value: data?.competitions },
  ];

  return (
    <section aria-labelledby="archive-overview-heading">
      <SectionHeading id="archive-overview-heading" eyebrow="T20 cricket · archive overview" title="The archive at a glance" />
      {isError ? (
        <p role="alert" className="text-sm text-muted-foreground">Could not load archive totals: {error?.message}</p>
      ) : (
        <div className="grid grid-cols-2 border-y border-border sm:grid-cols-4">
          {metrics.map((metric, index) => (
            <div key={metric.key} className={`py-4 ${index % 2 ? 'pl-4 sm:pl-6' : 'pr-4 sm:pr-6'} ${index >= 2 ? 'border-t border-border sm:border-t-0' : ''} ${index > 0 ? 'sm:border-l sm:border-border sm:pl-6' : ''}`}>
              <p className="font-display text-2xl font-semibold text-foreground">
                {isLoading ? '—' : metric.value?.toLocaleString() ?? '—'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.label}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ArchiveRecordsSection() {
  const { data: records = [], isLoading, isError, error } = useHomeRecords();
  return (
    <section aria-labelledby="archive-records-heading">
      <SectionHeading id="archive-records-heading" eyebrow="From the scorebooks" title="Records and milestones" to="/results" linkLabel="Explore results" />
      {isError ? (
        <p role="alert" className="text-sm text-muted-foreground">Could not load archive records: {error?.message}</p>
      ) : isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">Loading records...</p>
      ) : records.length === 0 ? (
        <p className="text-sm text-muted-foreground">No T20 records are available yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {records.map((record) => (
            <Link
              key={record.id}
              to={record.href}
              className="flex items-center justify-between gap-4 border-t border-border py-4 text-inherit no-underline hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa]"
            >
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{record.label}</span>
                <span className="mt-1 block truncate text-sm font-medium text-foreground">{record.holder}</span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">{record.detail}</span>
              </span>
              <span className="shrink-0 font-display text-2xl font-semibold text-[#1769aa] dark:text-[#8ec4f2]">{record.value}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
