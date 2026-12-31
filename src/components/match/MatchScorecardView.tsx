import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Calendar,
  ChevronDown,
  Clock3,
  ClipboardEdit,
  ExternalLink,
  Flag,
  Info,
  MapPin,
  Trophy,
} from '../ui/muiIcons';
import { MatchHeader, MatchTabs, type MatchCentreTab } from './MatchCentreHeader';
import {
  useMatchDeliveries,
  useMatchPlayerImages,
  useMatchTeamInsights,
  type MatchPlayerImageInfo,
  type MatchTeamInsight,
} from '../../hooks/useMatchQueries';
import { usePlayers } from '../../hooks/useQueries';
import { DEFAULT_PLAYER_CARD_IMAGE, sanitizeUrl } from '../../lib/constants';
import { MatchSquadTab } from './MatchSquadTab';
import { PillNavTabs } from '../ui/PillNavTabs';
import type {
  CricketMatch,
  MatchFullScorecard,
  MatchInnings,
  Team,
} from '../../types/database';
import {
  buildResultsUrl,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
  getMatchLeagueInfo,
  isHundredCompetition,
} from '../../lib/resultsLeague';

interface MatchScorecardViewProps {
  scorecard: MatchFullScorecard;
  showSourceMetadata?: boolean;
  publicLinkTo?: string;
  onEditScorecard?: () => void;
  compactHeader?: boolean;
}

function PerformerCard({
  playerId,
  name,
  cardImageUrl,
  fallbackImageUrl,
  figure,
  metric,
  type,
}: {
  playerId: string | null;
  name: string;
  cardImageUrl: string | null;
  fallbackImageUrl: string | null;
  figure: string;
  metric: string;
  type: 'Batting' | 'Bowling';
}) {
  const cardUrl = sanitizeUrl(cardImageUrl);
  const fallbackUrl = sanitizeUrl(fallbackImageUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photoUrl =
    (cardUrl && failedUrl !== cardUrl ? cardUrl : null) ??
    (fallbackUrl && failedUrl !== fallbackUrl ? fallbackUrl : null);
  const usingPlaceholder = !photoUrl;

  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-[#E1E5E1] py-2.5 dark:border-white/10">
      <img
        src={usingPlaceholder ? DEFAULT_PLAYER_CARD_IMAGE : photoUrl}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (photoUrl) setFailedUrl(photoUrl);
        }}
        className="h-11 w-11 shrink-0 rounded-full bg-[#E8ECE8] object-cover dark:bg-[#252B27]"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-[#1B2822] dark:text-[#F0F2EF]">
          {playerId ? (
            <Link to={`/players/${playerId}`} className="hover:text-[#073B2D] hover:underline dark:hover:text-white">
              {name}
            </Link>
          ) : (
            name
          )}
        </div>
        <div className="mt-0.5 text-xs text-[#78827B] dark:text-[#A9B2AB]">
          {type} · {metric}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="tabular-nums text-sm font-semibold text-[#1B2822] dark:text-[#F0F2EF]">
          {figure}
        </div>
      </div>
    </div>
  );
}

function MatchHighlights({
  result,
  playerOfTheMatch,
  tossResult,
}: {
  result: string;
  playerOfTheMatch: string;
  tossResult: string;
}) {
  const highlights = [
    result,
    playerOfTheMatch ? `Player of the Match: ${playerOfTheMatch}` : '',
    tossResult,
  ].filter(Boolean);

  if (highlights.length === 0) return null;

  return (
    <section className="order-0">
      <h2 className="font-display text-base font-semibold text-[#1B2822] dark:text-[#F0F2EF]">
        Match highlights
      </h2>
      <ul className="mt-2 divide-y divide-[#E1E5E1] dark:divide-white/10">
        {highlights.map((highlight, index) => (
          <li key={`${index}-${highlight}`} className="py-2 text-sm text-[#526158] dark:text-[#A9B2AB]">
            {highlight}
          </li>
        ))}
      </ul>
    </section>
  );
}

function InningsSummary({
  innings,
  hundredMatch,
  resolvePlayerName,
}: {
  innings: MatchInnings[];
  hundredMatch: boolean;
  resolvePlayerName: (playerId: string | null, fallbackName: string) => string;
}) {
  if (innings.length === 0) return null;

  return (
    <section className="order-2">
      <h2 className="font-display text-base font-semibold text-[#1B2822] dark:text-[#F0F2EF]">
        Innings summary
      </h2>
      <div className="mt-2 divide-y divide-[#E1E5E1] dark:divide-white/10">
        {innings.map((inn) => {
          const partnerships = [...(inn.partnerships ?? [])]
            .sort((a, b) => b.runs - a.runs)
            .slice(0, 2);

          return (
            <article key={inn.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="min-w-0 truncate text-sm font-medium text-[#1B2822] dark:text-[#F0F2EF]">
                  {toShortTeamCode(inn.batting_team_name)} · {formatInningsOrdinal(inn.innings_number)} innings
                </h3>
                <span className="shrink-0 tabular-nums text-sm font-semibold text-[#1B2822] dark:text-[#F0F2EF]">
                  {inn.total_runs}/{inn.total_wickets}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#78827B] dark:text-[#A9B2AB]">
                {hundredMatch ? formatHundredBalls(inn.overs) : `${inn.overs} overs`} · RR {Number(inn.run_rate).toFixed(2)}
              </p>
              <div className="mt-2 grid gap-2 text-xs text-[#526158] dark:text-[#A9B2AB] sm:grid-cols-2">
                <div>
                  <span className="font-medium text-[#1B2822] dark:text-[#F0F2EF]">Fall of wickets</span>
                  <p className="mt-1">
                    {(inn.fall_of_wickets ?? []).length > 0
                      ? (inn.fall_of_wickets ?? [])
                          .map((wicket) => `${wicket.wicket_number}-${wicket.score} (${resolvePlayerName(wicket.out_player_id, wicket.out_player_name)})`)
                          .join(' · ')
                      : 'No wicket data'}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-[#1B2822] dark:text-[#F0F2EF]">Key partnerships</span>
                  {partnerships.length > 0 ? (
                    <ul className="mt-1 space-y-1">
                      {partnerships.map((partnership) => (
                        <li key={partnership.id}>
                          {resolvePlayerName(partnership.batter1_player_id, partnership.batter1_name)} &amp;{' '}
                          {resolvePlayerName(partnership.batter2_player_id, partnership.batter2_name)}: {partnership.runs} ({partnership.balls})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1">No partnership data</p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function InningsSelector({
  innings,
  match,
  selectedInningsId,
  homeShort,
  awayShort,
  onChange,
}: {
  innings: MatchInnings[];
  match: CricketMatch;
  selectedInningsId: string;
  homeShort: string;
  awayShort: string;
  onChange: (inningsId: string) => void;
}) {
  return (
    <PillNavTabs
      ariaLabel="Select innings scorecard"
      selectedKey={selectedInningsId}
      onSelectionChange={onChange}
      items={innings.map((inn) => {
        const code = teamNamesMatch(inn.batting_team_name, match.home_team_name)
          ? homeShort
          : teamNamesMatch(inn.batting_team_name, match.away_team_name)
            ? awayShort
            : toShortTeamCode(inn.batting_team_name);
        return {
          key: inn.id,
          label: inn.super_over ? `SO ${code}` : `${formatInningsOrdinal(inn.innings_number)} ${code}`,
        };
      })}
      collapse="never"
      size="sm"
      surface="none"
      className="innings-nav"
    />
  );
}

function ScorecardPlayerImage({
  image,
  bare = false,
  size = 'sm',
}: {
  image?: MatchPlayerImageInfo | null;
  bare?: boolean;
  size?: 'xs' | 'sm';
}) {
  const cardImageUrl = sanitizeUrl(image?.cardImageUrl);
  const fallbackImageUrl = sanitizeUrl(image?.imageUrl);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [failedPlaceholder, setFailedPlaceholder] = useState(false);
  const imageUrl =
    (cardImageUrl && failedImageUrl !== cardImageUrl ? cardImageUrl : null) ??
    (fallbackImageUrl && failedImageUrl !== fallbackImageUrl ? fallbackImageUrl : null);
  const usingPlaceholder = !imageUrl;
  const imageSrc = usingPlaceholder ? DEFAULT_PLAYER_CARD_IMAGE : imageUrl;

  return (
    <span
      aria-hidden="true"
      className={`inline-flex overflow-hidden rounded-full border border-black/[0.08] dark:border-white/[0.12] ${
        size === 'xs'
          ? bare
            ? 'w-7 h-7 text-[8px] sm:w-8 sm:h-8 sm:text-[10px]'
            : 'w-5 h-5 bg-[#F3F5F7] text-[7px] shadow-sm dark:bg-[#252B33] sm:w-7 sm:h-7 sm:text-[9px]'
          : bare
          ? 'w-8 h-8 text-[9px] sm:w-9 sm:h-9 sm:text-[11px]'
          : 'w-7 h-7 bg-[#F3F5F7] text-[9px] shadow-sm dark:bg-[#252B33] sm:w-8 sm:h-8'
      } shrink-0 items-center justify-center`}
    >
      {imageSrc && (!usingPlaceholder || !failedPlaceholder) ? (
        <img
          src={imageSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            if (usingPlaceholder) setFailedPlaceholder(true);
            else setFailedImageUrl(imageUrl);
          }}
          className={`h-full w-full ${
            usingPlaceholder || bare ? 'object-contain' : 'object-cover'
          }`}
        />
      ) : null}
    </span>
  );
}

const TEAM_SHORT_CODES: Record<string, string> = {
  'chennai super kings': 'CSK',
  'mumbai indians': 'MI',
  'royal challengers bengaluru': 'RCB',
  'royal challengers bangalore': 'RCB',
  'kolkata knight riders': 'KKR',
  'sunrisers hyderabad': 'SRH',
  'rajasthan royals': 'RR',
  'delhi capitals': 'DC',
  'delhi daredevils': 'DD',
  'punjab kings': 'PBKS',
  'kings xi punjab': 'KXIP',
  'lucknow super giants': 'LSG',
  'gujarat titans': 'GT',
  'gujarat lions': 'GL',
  'rising pune supergiant': 'RPS',
  'rising pune supergiants': 'RPS',
  'deccan chargers': 'DEC',
  'kochi tuskers kerala': 'KTK',
  'pune warriors': 'PWI',
  'melbourne stars': 'MLS',
  'melbourne renegades': 'MLR',
  'brisbane heat': 'BRH',
  'adelaide strikers': 'ADS',
  'sydney sixers': 'SYS',
  'sydney thunder': 'SYT',
  'perth scorchers': 'PRS',
  'hobart hurricanes': 'HBH',
};

function toShortTeamCode(name?: string | null, explicitCode?: string | null): string {
  const code = (explicitCode ?? '').trim();
  if (code) return code.toUpperCase();
  const clean = (name ?? '').trim();
  if (!clean) return 'TBD';
  if (clean.length <= 4 && clean === clean.toUpperCase()) return clean;
  const known = TEAM_SHORT_CODES[clean.toLowerCase()];
  if (known) return known;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .map((w) => w[0])
      .join('')
      .slice(0, 4)
      .toUpperCase();
  }
  return clean.slice(0, 3).toUpperCase();
}

function teamNamesMatch(a?: string | null, b?: string | null): boolean {
  const na = (a ?? '').trim().toLowerCase();
  const nb = (b ?? '').trim().toLowerCase();
  return Boolean(na && nb && na === nb);
}

function formatMatchOrdinal(matchNumber?: string | null, format?: string): string {
  const raw = (matchNumber ?? '').trim();
  if (!raw) return format || 'Match';
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    const mod100 = n % 100;
    const suffix =
      mod100 >= 11 && mod100 <= 13
        ? 'th'
        : n % 10 === 1
        ? 'st'
        : n % 10 === 2
        ? 'nd'
        : n % 10 === 3
        ? 'rd'
        : 'th';
    return `${n}${suffix} ${format || 'Match'}`;
  }
  return raw;
}

function getMatchStageLabel(matchNumber?: string | null, title?: string | null): string | null {
  const text = `${matchNumber ?? ''} ${title ?? ''}`;
  const stage = text.match(
    /\b(final|eliminator|qualifier(?:\s*[12])?|[12](?:st|nd)\s+qualifier)\b/i
  )?.[0];
  if (!stage) return null;

  const normalized = stage.toLowerCase().replace(/\s+/g, ' ');
  if (normalized.startsWith('qualifier')) {
    const number = normalized.match(/[12]/)?.[0];
    return number ? `Qualifier ${number}` : 'Qualifier';
  }
  if (normalized.endsWith('qualifier')) {
    return `${normalized.slice(0, 3)} Qualifier`;
  }
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function formatInningsOrdinal(inningsNumber: number): string {
  const mod100 = inningsNumber % 100;
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? 'th'
      : inningsNumber % 10 === 1
      ? 'st'
      : inningsNumber % 10 === 2
      ? 'nd'
      : inningsNumber % 10 === 3
      ? 'rd'
      : 'th';
  return `${inningsNumber}${suffix}`;
}

function abbreviatePlayerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return name;

  const surnameParticles = new Set(['al', 'bin', 'da', 'de', 'del', 'di', 'la', 'le', 'van', 'von']);
  let surnameStart = parts.length - 1;
  while (surnameStart > 0 && surnameParticles.has(parts[surnameStart - 1].toLowerCase())) {
    surnameStart -= 1;
  }

  const initials = parts
    .slice(0, surnameStart)
    .map((part) => part[0].toUpperCase())
    .join(' ');
  return `${initials} ${parts.slice(surnameStart).join(' ')}`;
}

function formatDismissalText(
  dismissalText: string,
  playerNames: Array<string | null | undefined>
): string {
  return [...new Set(playerNames.filter((name): name is string => Boolean(name?.trim())))]
    .sort((a, b) => b.length - a.length)
    .reduce((text, name) => {
      const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return text.replace(new RegExp(escapedName, 'gi'), abbreviatePlayerName(name));
    }, dismissalText);
}

function formatHeroDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatScorecardDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const date = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildSeriesLabel(match: CricketMatch): string {
  const base =
    match.tournament?.short_code?.trim() ||
    match.tournament?.name?.trim() ||
    match.series_name?.trim() ||
    '';
  const season = (match.tournament?.season || match.season || '').trim();
  if (!base) return season;
  if (season && !base.toLowerCase().includes(season.toLowerCase())) {
    return `${base} ${season}`;
  }
  return getDisplayCompetitionName(base);
}

interface HeroTeamSide {
  id: string | null;
  name: string;
  shortCode: string;
  team: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
  innings: MatchInnings[];
  isWinner: boolean;
}

function findMatchTeamCrestData(
  match: CricketMatch,
  teamName: string
): HeroTeamSide['team'] | null {
  const teamCode = toShortTeamCode(teamName);
  const matchingTeams = [
    match.home_team,
    match.away_team,
    match.home_tournament_team,
    match.away_tournament_team,
  ].filter(
    (team): team is NonNullable<typeof team> =>
      Boolean(
        team &&
          (teamNamesMatch(team.name, teamName) ||
            teamNamesMatch(team.short_code, teamName) ||
            teamNamesMatch(team.name, teamCode) ||
            teamNamesMatch(team.short_code, teamCode))
      )
  );
  const team = matchingTeams.find((candidate) => sanitizeUrl(candidate.logo_url)) ??
    matchingTeams[0];
  if (!team) return null;

  return {
    ...team,
    logo_url:
      matchingTeams
        .map((candidate) => sanitizeUrl(candidate.logo_url))
        .find((logo): logo is string => Boolean(logo)) ?? null,
    color_hex:
      matchingTeams.find((candidate) => candidate.color_hex)?.color_hex ??
      team.color_hex,
  };
}

function TeamCrest({
  side,
  size = 'default',
}: {
  side: HeroTeamSide;
  size?: 'default' | 'form' | 'large' | 'scoreHeader' | 'hero';
}) {
  const logo = sanitizeUrl(side.team?.logo_url);
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const sizeClass =
    size === 'large'
      ? 'w-8 h-8 text-[9px]'
      : size === 'form'
      ? 'w-6 h-6 text-[8px]'
      : size === 'scoreHeader'
      ? 'h-6 w-6 text-[8px]'
      : size === 'hero'
      ? 'h-10 w-10 text-[10px]'
      : 'w-8 h-8 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-md sm:rounded-xl text-[9px] sm:text-xs md:text-sm';
  if (logo && failedLogoUrl !== logo) {
    return (
      <img
        src={logo}
        alt={side.name}
        referrerPolicy="no-referrer"
        onError={() => setFailedLogoUrl(logo)}
        className={`${sizeClass} object-contain shrink-0 select-none`}
      />
    );
  }
  const bg = side.team?.color_hex || '#073B2D';
  return (
    <div
      className={`${sizeClass} flex items-center justify-center text-white font-semibold tracking-tight shrink-0 shadow-sm border border-white/15 select-none`}
      style={{ backgroundColor: bg }}
      aria-hidden="true"
    >
      {side.shortCode.slice(0, 4)}
    </div>
  );
}

function buildMatchTeamSide(
  match: MatchTeamInsight,
  teamSide: 'home' | 'away'
): HeroTeamSide {
  const isHome = teamSide === 'home';
  const name = isHome ? match.home_team_name : match.away_team_name;
  const team = isHome ? match.home_team : match.away_team;
  const teamInnings = (match.innings ?? []).filter(
    (inn) => !inn.super_over && teamNamesMatch(inn.batting_team_name, name)
  );
  return {
    id: isHome ? match.home_team_id : match.away_team_id,
    name,
    shortCode: toShortTeamCode(name, team?.short_code),
    team: team ?? null,
    innings: teamInnings,
    isWinner: teamNamesMatch(match.winning_team, name),
  };
}

function isMatchForTeam(match: MatchTeamInsight, team: HeroTeamSide): boolean {
  return Boolean(
    (team.id &&
      (match.home_team_id === team.id || match.away_team_id === team.id)) ||
      teamNamesMatch(match.home_team_name, team.name) ||
      teamNamesMatch(match.away_team_name, team.name)
  );
}

function formatHundredBalls(overs: string, ballsBowled?: number): string {
  if (ballsBowled !== undefined && Number.isFinite(ballsBowled) && ballsBowled >= 0) {
    return `${ballsBowled} balls`;
  }
  const parsed = overs.trim().match(/^(\d+)(?:\.(\d))?$/);
  if (!parsed) return overs;
  const completedOvers = Number(parsed[1]);
  const ballsInOver = Number(parsed[2] ?? 0);
  return `${completedOvers * 6 + ballsInOver} balls`;
}

function formatTeamScore(
  innings: MatchInnings[],
  isHundred = false
): { score: string; overs: string } {
  if (innings.length === 0) return { score: '—', overs: '' };
  if (innings.length === 1) {
    const inn = innings[0];
    return {
      score: `${inn.total_runs}-${inn.total_wickets}${inn.declared ? 'd' : ''}`,
      overs: `(${isHundred ? formatHundredBalls(inn.overs) : inn.overs})`,
    };
  }
  return {
    score: innings
      .map((inn) => `${inn.total_runs}-${inn.total_wickets}${inn.declared ? 'd' : ''}`)
      .join(' & '),
    overs: '',
  };
}

function MatchTeamFormAndHistory({
  leftSide,
  rightSide,
  matches,
  isLoading,
  error,
}: {
  leftSide: HeroTeamSide;
  rightSide: HeroTeamSide;
  matches: MatchTeamInsight[];
  isLoading: boolean;
  error: Error | null;
}) {
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [showAllHeadToHead, setShowAllHeadToHead] = useState(false);
  const recentMatches = [...matches].sort((a, b) => b.match_date.localeCompare(a.match_date));
  const formForTeam = (team: HeroTeamSide) =>
    recentMatches.filter((item) => isMatchForTeam(item, team)).slice(0, 5);
  const leftForm = formForTeam(leftSide);
  const rightForm = formForTeam(rightSide);
  const headToHeadMatches = recentMatches.filter(
    (item) =>
      isMatchForTeam(item, leftSide) &&
      isMatchForTeam(item, rightSide) &&
      (item.status === 'Completed' || Boolean(item.winning_team || item.match_result))
  );
  const lastTen = headToHeadMatches.slice(0, 10);
  const visibleHeadToHead = showAllHeadToHead ? headToHeadMatches : lastTen;
  const leftWins = lastTen.filter(
    (item) =>
      teamNamesMatch(item.winning_team, leftSide.name) ||
      teamNamesMatch(item.winning_team, leftSide.shortCode)
  ).length;
  const rightWins = lastTen.filter(
    (item) =>
      teamNamesMatch(item.winning_team, rightSide.name) ||
      teamNamesMatch(item.winning_team, rightSide.shortCode)
  ).length;

  return (
    <div className="space-y-3">
      <section className="apple-card rounded-none bg-white dark:bg-[#1C1C21] overflow-hidden">
        <div className="px-3 py-3 border-b border-black/[0.06] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-white/[0.03]">
          <h2 className="font-display text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Team form{' '}
            <span className="ml-1 font-normal text-[#6E6E73] dark:text-[#A1A1AA]">
              (Last 5 matches)
            </span>
          </h2>
        </div>
        {error ? (
          <p className="px-3 py-2 text-xs text-red-600 dark:text-red-400">
            Unable to load team form and head-to-head data.
          </p>
        ) : isLoading ? (
          <p className="px-3 py-2 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
            Loading team form…
          </p>
        ) : (
          <div className="px-3">
            {[
              { side: leftSide, teamMatches: leftForm },
              { side: rightSide, teamMatches: rightForm },
            ].map(({ side, teamMatches }) => {
              const teamRowKey = side.id ?? side.name;
              const expanded = Boolean(expandedRows[teamRowKey]);
              return (
                <div
                  key={teamRowKey}
                  className="border-b border-black/[0.06] dark:border-white/[0.08] last:border-0"
                >
                <div className="flex flex-wrap items-center gap-2 py-3">
                  <TeamCrest side={side} size="form" />
                  <span className="min-w-[2rem] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    {side.shortCode}
                  </span>
                  <div className="ml-auto flex items-center gap-1.5">
                    {teamMatches.length === 0 ? (
                      <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                        No recent matches
                      </span>
                    ) : (
                      teamMatches.map((recentMatch) => {
                        const isUpcoming =
                          recentMatch.status === 'Scheduled' &&
                          !recentMatch.winning_team &&
                          !recentMatch.match_result;
                        const isLive =
                          recentMatch.status === 'Live' &&
                          !recentMatch.winning_team &&
                          !recentMatch.match_result;
                        const teamWon =
                          teamNamesMatch(recentMatch.winning_team, side.name) ||
                          teamNamesMatch(recentMatch.winning_team, side.shortCode);
                        const isAbandoned = recentMatch.status === 'Abandoned';
                        const isDraw = /tie|draw/i.test(recentMatch.match_result || '');
                        const label = isUpcoming
                          ? '*'
                          : isLive
                            ? '•'
                          : isAbandoned
                          ? 'A'
                          : isDraw
                          ? 'D'
                          : teamWon
                          ? 'W'
                          : 'L';
                        const resultClass = isUpcoming || isLive
                          ? 'border border-black/[0.18] dark:border-white/[0.2] text-[#6E6E73] dark:text-[#A1A1AA]'
                          : isDraw || isAbandoned
                          ? 'bg-[#78827B] text-white'
                          : teamWon
                          ? 'bg-[#073B2D] text-white'
                          : 'bg-[#A64A3A] text-white';
                        const resultLabel = isUpcoming
                          ? 'Upcoming'
                          : isLive
                            ? 'Live'
                          : isAbandoned
                            ? 'Abandoned or no result'
                            : isDraw
                              ? 'Draw or tie'
                              : teamWon
                                ? 'Win'
                                : 'Loss';
                        return (
                          <span
                            key={recentMatch.id}
                            role="img"
                            aria-label={`${side.name}: ${resultLabel}`}
                            title={`${recentMatch.title || recentMatch.match_result || recentMatch.status} · ${formatHeroDate(recentMatch.match_date)}`}
                            className={`inline-flex h-7 w-7 items-center justify-center text-[11px] font-semibold ${resultClass}`}
                          >
                            {label}
                          </span>
                        );
                      })
                    )}
                    {teamMatches.length > 0 && (
                      <button
                        type="button"
                        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${side.shortCode} recent matches`}
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedRows((previous) => ({
                            ...previous,
                            [teamRowKey]: !previous[teamRowKey],
                          }))
                        }
                        className="ml-0.5 rounded p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073B2D]"
                      >
                        <ChevronDown
                          aria-hidden="true"
                          className={`h-3.5 w-3.5 text-[#6E6E73] dark:text-[#A1A1AA] transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
                {expanded && (
                  <div className="pb-2 pl-7 space-y-1">
                    {teamMatches.map((recentMatch) => {
                      const isHomeTeam =
                        (side.id && recentMatch.home_team_id === side.id) ||
                        teamNamesMatch(recentMatch.home_team_name, side.name);
                      const historicalSide = buildMatchTeamSide(
                        recentMatch,
                        isHomeTeam ? 'home' : 'away'
                      );
                      const score = formatTeamScore(
                        historicalSide.innings,
                        isHundredCompetition(recentMatch)
                      );
                      return (
                        <Link
                          key={`${recentMatch.id}-details`}
                          to={`/matches/${recentMatch.id}`}
                          className="flex items-center justify-between gap-2 rounded-none bg-[#F5F5F7] px-2 py-1 text-[10px] text-[#6E6E73] dark:bg-[#25252B] dark:text-[#A1A1AA]"
                        >
                          <span>
                            {formatHeroDate(recentMatch.match_date)} ·{' '}
                            {recentMatch.match_result || recentMatch.status}
                          </span>
                          <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {score.score} {score.overs}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
                </div>
              );
            })}
            <p className="py-1.5 text-[10px] text-[#78827B] dark:text-[#A9B2AB]">
              * Upcoming · • Live
            </p>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Head to Head{' '}
            <span className="ml-0.5 text-[11px] font-normal text-[#6E6E73] dark:text-[#A1A1AA]">
              (Last 10 matches)
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setShowAllHeadToHead((showAll) => !showAll)}
            className="shrink-0 rounded px-1 text-xs font-medium text-[#073B2D] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073B2D] dark:text-[#B7D1BF]"
          >
            {showAllHeadToHead ? 'Show Last 10' : 'All Matches'}
          </button>
        </div>
        {isLoading ? (
          <div className="py-3 text-xs text-center text-[#6E6E73] dark:text-[#A1A1AA]">
            Loading head-to-head matches…
          </div>
        ) : error ? (
          <div className="py-3 text-xs text-center text-red-600 dark:text-red-400">
            Unable to load head-to-head matches.
          </div>
        ) : headToHeadMatches.length === 0 ? (
          <div className="py-3 text-xs text-center text-[#6E6E73] dark:text-[#A1A1AA]">
            No previous matches between these teams.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-4 py-2">
              <div className="flex flex-col items-center gap-1">
                <TeamCrest side={leftSide} size="large" />
                <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {leftSide.shortCode}
                </span>
              </div>
              <div className="tabular-nums text-2xl font-semibold text-[#073B2D] dark:text-[#C7D9CE]">
                {leftWins} - {rightWins}
              </div>
              <div className="flex flex-col items-center gap-1">
                <TeamCrest side={rightSide} size="large" />
                <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                  {rightSide.shortCode}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              {visibleHeadToHead.map((headToHeadMatch) => {
                const homeSide = buildMatchTeamSide(headToHeadMatch, 'home');
                const awaySide = buildMatchTeamSide(headToHeadMatch, 'away');
                const hundredMatch = isHundredCompetition(headToHeadMatch);
                const homeScore = formatTeamScore(homeSide.innings, hundredMatch);
                const awayScore = formatTeamScore(awaySide.innings, hundredMatch);
                const winner = headToHeadMatch.winning_team?.trim() ?? '';
                const result = headToHeadMatch.match_result?.trim() ?? '';
                const resultDetail =
                  winner && result.toLowerCase().startsWith(winner.toLowerCase())
                    ? result
                        .slice(winner.length)
                        .replace(/^\s*won\b\s*/i, '')
                        .trim()
                    : '';
                const resultHeadline = winner
                  ? `${toShortTeamCode(winner)} Won`
                  : result || headToHeadMatch.status;
                const date = headToHeadMatch.match_date
                  ? new Date(`${headToHeadMatch.match_date.slice(0, 10)}T00:00:00`).toLocaleDateString(
                      'en-GB',
                      { day: '2-digit', month: 'short' }
                    )
                  : '';
                const matchTitle = [
                  headToHeadMatch.title ||
                    formatMatchOrdinal(
                      headToHeadMatch.match_number,
                      getMatchDisplayFormat(headToHeadMatch)
                    ),
                  getDisplayCompetitionName(
                    headToHeadMatch.tournament?.name || headToHeadMatch.series_name
                  ),
                  date ? `on ${date}` : '',
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <Link
                    key={headToHeadMatch.id}
                    to={`/matches/${headToHeadMatch.id}`}
                    className="block border-b border-[#E1E5E1] px-2.5 py-2 hover:bg-white/70 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#073B2D] dark:border-white/10 dark:hover:bg-white/[0.04]"
                  >
                    <div className="mb-1.5 text-[10px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA]">
                      {matchTitle}
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <div className="space-y-1">
                        {[homeSide, awaySide].map((side, index) => {
                          const score = index === 0 ? homeScore : awayScore;
                          return (
                            <div
                              key={`${headToHeadMatch.id}-${side.id ?? side.name}`}
                              className="flex min-w-0 items-center gap-1"
                            >
                              <TeamCrest side={side} size="form" />
                              <span className="text-[10px] text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {side.shortCode}
                              </span>
                              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {score.score}
                              </span>
                              {score.overs && (
                                <span className="text-[9px] text-[#6E6E73] dark:text-[#A1A1AA]">
                                  {score.overs.replace(/[()]/g, '')}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <div className="min-w-[4rem] border-l border-black/[0.08] pl-2 text-center dark:border-white/[0.12]">
                        <div className="text-[11px] font-semibold text-[#263B54] dark:text-[#C7D2E3]">
                          {resultHeadline}
                        </div>
                        {resultDetail && (
                          <div className="mt-0.5 text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                            {resultDetail}
                          </div>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export function MatchScorecardView({
  scorecard,
  showSourceMetadata = false,
  publicLinkTo,
  onEditScorecard,
  compactHeader = false,
}: MatchScorecardViewProps) {
  const { match, innings, deliveriesCount } = scorecard;
  const [activeTab, setActiveTab] = useState<MatchCentreTab>('summary');
  const [activeInningsIdx, setActiveInningsIdx] = useState(0);
  const [partnershipInningsIdx, setPartnershipInningsIdx] = useState(0);
  const [phaseInningsId, setPhaseInningsId] = useState<string | null>(null);
  const [showDeliveries, setShowDeliveries] = useState(false);
  const [failedPotmImageUrl, setFailedPotmImageUrl] = useState<string | null>(null);
  const [expandedTeamFormRows, setExpandedTeamFormRows] = useState<Record<string, boolean>>({});
  const [showAllHeadToHead, setShowAllHeadToHead] = useState(false);
  const scorecardPlayerIds = useMemo(
    () =>
      Array.from(
        new Set(
          innings.flatMap((inn) => [
            ...(inn.batting ?? []).map((b) => b.player_id),
            ...(inn.bowling ?? []).map((bw) => bw.player_id),
            ...(inn.partnerships ?? []).flatMap((partnership) => [
              partnership.batter1_player_id,
              partnership.batter2_player_id,
            ]),
            match.player_of_match_player_id,
          ])
        )
      )
        .filter((id): id is string => Boolean(id))
        .sort(),
    [innings, match.player_of_match_player_id]
  );
  const { data: playerImages = {} } = useMatchPlayerImages(scorecardPlayerIds);
  const { data: players = [] } = usePlayers();
  const playersById = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players]
  );
  const playersByName = useMemo(
    () =>
      new Map(
        players.map((player) => [
          player.name.trim().toLowerCase().replace(/\s+/g, ' '),
          player,
        ])
      ),
    [players]
  );
  const playerOfTheMatch =
    (match.player_of_match_player_id
      ? playersById.get(match.player_of_match_player_id)
      : null) ??
    playersByName.get(
      (match.player_of_match_name ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
    );
  const playerOfTheMatchName = (match.player_of_match_name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const isPlayerOfTheMatch = (playerId: string | null, playerName: string) =>
    Boolean(
      (match.player_of_match_player_id && playerId === match.player_of_match_player_id) ||
        playerName.trim().toLowerCase().replace(/\s+/g, ' ') === playerOfTheMatchName
    );
  const potmBatting = innings
    .flatMap((inn) =>
      (inn.batting ?? []).map((entry) => ({ entry, teamName: inn.batting_team_name }))
    )
    .filter(
      ({ entry }) =>
        !entry.did_not_bat && isPlayerOfTheMatch(entry.player_id, entry.player_name)
    )
    .sort((a, b) => b.entry.runs - a.entry.runs)[0];
  const potmBowling = innings
    .flatMap((inn) =>
      (inn.bowling ?? []).map((entry) => ({ entry, teamName: inn.bowling_team_name }))
    )
    .filter(({ entry }) => isPlayerOfTheMatch(entry.player_id, entry.player_name))
    .sort(
      (a, b) =>
        b.entry.wickets - a.entry.wickets ||
        a.entry.runs_conceded - b.entry.runs_conceded
    )[0];
  const potmPerformance = potmBatting
    ? {
        label: 'Runs',
        score: `${potmBatting.entry.runs}${potmBatting.entry.is_not_out ? '*' : ''}`,
        detail: `${potmBatting.entry.balls}`,
      }
    : potmBowling
      ? {
          label: 'Bowling',
          score: `${potmBowling.entry.wickets}/${potmBowling.entry.runs_conceded}`,
          detail: isHundredCompetition(match)
            ? formatHundredBalls(
                potmBowling.entry.overs,
                potmBowling.entry.balls_bowled
              )
            : `${potmBowling.entry.overs} ov`,
        }
      : null;
  const resolvePlayerName = (playerId: string | null, fallbackName: string) => {
    const player = (playerId ? playersById.get(playerId) : null)
      ?? playersByName.get(fallbackName.trim().toLowerCase().replace(/\s+/g, ' '));
    return player?.full_name?.trim() || fallbackName;
  };
  const renderPlayerName = (playerId: string | null, fallbackName: string) => {
    const fullName = resolvePlayerName(playerId, fallbackName);
    const name = fullName.replace(/\s*\(wk\)$/i, '');
    const suffix = fullName.slice(name.length);
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const surname = parts.pop();

    return (
      <>
        {parts.length > 0 && <span>{parts.join(' ')} </span>}
        {surname && <span className="font-bold">{surname}</span>}
        {suffix}
      </>
    );
  };
  const {
    data: teamInsightMatches = [],
    isLoading: teamInsightsLoading,
    error: teamInsightsError,
  } = useMatchTeamInsights(match, activeTab === 'info');

  const { data: deliveries = [], isLoading: delLoading } = useMatchDeliveries(
    match.id,
    (activeTab === 'summary' || showDeliveries) && deliveriesCount > 0
  );

  const activeInnings = innings[activeInningsIdx] ?? innings[0] ?? null;
  const partnershipInnings = innings[partnershipInningsIdx] ?? innings[0] ?? null;
  const maxPartnershipRuns = Math.max(
    0,
    ...(partnershipInnings?.partnerships ?? []).map((partnership) => partnership.runs)
  );

  const inningsDeliveries = activeInnings
    ? deliveries.filter((d) => d.innings_id === activeInnings.id)
    : [];

  // Build hero matchup sides (regulation innings only)
  const regulationInnings = innings.filter((inn) => !inn.super_over);
  const orderedRegulationInnings = [...regulationInnings].sort(
    (a, b) => a.innings_number - b.innings_number
  );
  const phaseInnings =
    orderedRegulationInnings.find((inn) => inn.id === phaseInningsId) ??
    orderedRegulationInnings[0] ??
    null;
  const getInningsPhaseScores = (inningsId: string) => {
    let runsAtEnd = 0;
    let wicketsAtEnd = 0;

    return [
      { label: 'Powerplay (1-6)', firstOver: 0, lastOver: 5 },
      { label: 'Overs 7-15', firstOver: 6, lastOver: 14 },
      { label: 'Overs 16-20', firstOver: 15, lastOver: 19 },
    ].flatMap((phase) => {
      const phaseDeliveries = deliveries.filter(
        (delivery) =>
          delivery.innings_id === inningsId &&
          delivery.over_number >= phase.firstOver &&
          delivery.over_number <= phase.lastOver
      );
      if (phaseDeliveries.length === 0) return [];

      const phaseRuns = phaseDeliveries.reduce(
        (total, delivery) => total + delivery.runs_total,
        0
      );
      const legalBalls = phaseDeliveries.filter(
        (delivery) => !/\bwd\s*:|\bwide|\bnb\s*:|\bno.?ball/i.test(delivery.extras_type)
      ).length;
      runsAtEnd += phaseRuns;
      wicketsAtEnd += phaseDeliveries.filter((delivery) => delivery.is_wicket).length;

      return [{
        label: phase.label,
        phaseRuns,
        runRate: legalBalls > 0 ? (phaseRuns * 6) / legalBalls : null,
        endScore: `${runsAtEnd}/${wicketsAtEnd}`,
      }];
    });
  };
  const maxTeamPhaseRuns = Math.max(
    1,
    ...regulationInnings.flatMap((inn) =>
      getInningsPhaseScores(inn.id).map((phase) => phase.phaseRuns)
    )
  );
  const selectedPhaseScores = phaseInnings
    ? getInningsPhaseScores(phaseInnings.id)
    : [];
  const phaseGraphPoints = selectedPhaseScores.map((phase, index) => ({
    phase,
    x: 60 + index * 120,
    y: 112 - (phase.phaseRuns / maxTeamPhaseRuns) * 78,
  }));
  const phaseGraphPath = phaseGraphPoints
    .map(({ x, y }) => `${x},${y}`)
    .join(' ');
  const hundredMatch = isHundredCompetition(match);
  const homeTeam = findMatchTeamCrestData(match, match.home_team_name);
  const awayTeam = findMatchTeamCrestData(match, match.away_team_name);
  const potmTeamName = potmBatting?.teamName ?? potmBowling?.teamName ?? '';
  const potmMatchTeam = teamNamesMatch(potmTeamName, match.home_team_name)
    ? homeTeam
    : teamNamesMatch(potmTeamName, match.away_team_name)
      ? awayTeam
      : null;
  const homeShort = toShortTeamCode(match.home_team_name, homeTeam?.short_code);
  const awayShort = toShortTeamCode(match.away_team_name, awayTeam?.short_code);
  const winnerName = (match.winning_team ?? '').trim();
  const resultLower = (match.match_result ?? '').trim().toLowerCase();
  const heroResultText =
    match.match_result || (winnerName ? `${winnerName} won` : '');

  const homeIsWinner = Boolean(
    winnerName
      ? teamNamesMatch(winnerName, match.home_team_name) ||
          teamNamesMatch(winnerName, homeShort)
      : resultLower &&
          match.home_team_name &&
          resultLower.startsWith(match.home_team_name.toLowerCase()) &&
          resultLower.includes('won')
  );
  const awayIsWinner = Boolean(
    winnerName
      ? teamNamesMatch(winnerName, match.away_team_name) ||
          teamNamesMatch(winnerName, awayShort)
      : resultLower &&
          match.away_team_name &&
          resultLower.startsWith(match.away_team_name.toLowerCase()) &&
          resultLower.includes('won')
  );

  const homeSide: HeroTeamSide = {
    id:
      match.home_team_id ??
      match.home_team?.id ??
      match.home_tournament_team_id ??
      match.home_tournament_team?.id ??
      null,
    name: match.home_team_name || 'Team 1',
    shortCode: homeShort,
    team: homeTeam,
    innings: regulationInnings.filter((inn) =>
      teamNamesMatch(inn.batting_team_name, match.home_team_name)
    ),
    isWinner: homeIsWinner,
  };
  const awaySide: HeroTeamSide = {
    id:
      match.away_team_id ??
      match.away_team?.id ??
      match.away_tournament_team_id ??
      match.away_tournament_team?.id ??
      null,
    name: match.away_team_name || 'Team 2',
    shortCode: awayShort,
    team: awayTeam,
    innings: regulationInnings.filter((inn) =>
      teamNamesMatch(inn.batting_team_name, match.away_team_name)
    ),
    isWinner: awayIsWinner,
  };

  // Place winner on the left just like the reference hero
  const [leftSide, rightSide] =
    awaySide.isWinner && !homeSide.isWinner ? [awaySide, homeSide] : [homeSide, awaySide];
  const leftScore = formatTeamScore(leftSide.innings, hundredMatch);
  const rightScore = formatTeamScore(rightSide.innings, hundredMatch);
  const hasWinner = leftSide.isWinner || rightSide.isWinner;

  const seriesLabel = buildSeriesLabel(match);
  const matchFormat = getMatchDisplayFormat(match);
  const matchOrdinal = formatMatchOrdinal(match.match_number, matchFormat);
  const matchStageLabel = getMatchStageLabel(match.match_number, match.title);
  const matchFooterLabel = [
    ...(match.match_number.trim() ? [matchOrdinal] : []),
    ...(matchStageLabel ? [matchStageLabel] : []),
  ]
    .filter(
      (label, index, labels) =>
        labels.findIndex((candidate) => candidate.toLowerCase() === label.toLowerCase()) === index
    )
    .join(' · ');
  const matchFooterStatus =
    matchFooterLabel || (match.status === 'Completed' ? '' : match.status);
  const matchDate = formatScorecardDate(match.match_date);
  const leagueInfo = getMatchLeagueInfo(match);
  const matchYear =
    match.match_date?.match(/^(\d{4})/)?.[1] ??
    match.season?.match(/(\d{4})/)?.[1] ??
    null;
  const seriesHref = buildResultsUrl(matchYear, leagueInfo.key);
  const homeMatchScore = formatTeamScore(homeSide.innings, hundredMatch);
  const awayMatchScore = formatTeamScore(awaySide.innings, hundredMatch);
  const recentTeamMatches = [...teamInsightMatches].sort(
    (a, b) => b.match_date.localeCompare(a.match_date)
  );
  const leftTeamForm = recentTeamMatches.filter((item) => isMatchForTeam(item, leftSide)).slice(0, 5);
  const rightTeamForm = recentTeamMatches.filter((item) => isMatchForTeam(item, rightSide)).slice(0, 5);
  const headToHeadMatches = recentTeamMatches.filter(
    (item) =>
      isMatchForTeam(item, leftSide) &&
      isMatchForTeam(item, rightSide) &&
      (item.status === 'Completed' || Boolean(item.winning_team || item.match_result))
  );
  const visibleHeadToHeadMatches = showAllHeadToHead
    ? headToHeadMatches
    : headToHeadMatches.slice(0, 10);
  const leftHeadToHeadWins = headToHeadMatches
    .slice(0, 10)
    .filter(
      (item) =>
        teamNamesMatch(item.winning_team, leftSide.name) ||
        teamNamesMatch(item.winning_team, leftSide.shortCode)
    ).length;
  const rightHeadToHeadWins = headToHeadMatches
    .slice(0, 10)
    .filter(
      (item) =>
        teamNamesMatch(item.winning_team, rightSide.name) ||
        teamNamesMatch(item.winning_team, rightSide.shortCode)
    ).length;

  const rawInfoValue = (...keys: string[]) => {
    for (const key of keys) {
      const value = match.raw_metadata?.[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return '';
  };
  const rawInfoList = (...keys: string[]) => {
    for (const key of keys) {
      const value = match.raw_metadata?.[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
      if (Array.isArray(value)) {
        const names = value.filter(
          (item): item is string => typeof item === 'string' && Boolean(item.trim())
        );
        if (names.length > 0) return names.join(', ');
      }
      if (value && typeof value === 'object') {
        const names = Object.values(value as Record<string, unknown>).flatMap((entry) =>
          Array.isArray(entry)
            ? entry.filter(
                (item): item is string => typeof item === 'string' && Boolean(item.trim())
              )
            : typeof entry === 'string' && entry.trim()
              ? [entry.trim()]
              : []
        );
        if (names.length > 0) return Array.from(new Set(names)).join(', ');
      }
    }
    return '';
  };
  const matchTime = rawInfoValue('time', 'start_time', 'startTime', 'match_time');
  const parsedInfoDate = match.match_date
    ? new Date(`${match.match_date.slice(0, 10)}T00:00:00`)
    : null;
  const infoDate = parsedInfoDate
    ? Number.isNaN(parsedInfoDate.getTime())
      ? match.match_date
      : parsedInfoDate.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';
  const tossDecision = match.toss_decision.trim();
  const tossText = match.toss_winner
    ? `${match.toss_winner} won the toss${
        tossDecision
          ? ` and ${
              /^(bat|field)$/i.test(tossDecision)
                ? `elected to ${tossDecision.toLowerCase()}`
                : tossDecision
            }`
          : ''
      }`
    : '';
  const infoRows: Array<{
    label: string;
    value: string;
    isPotm?: boolean;
    icon: React.ReactNode;
  }> = [
    ...(match.tournament?.name || match.series_name
      ? [
          {
            label: 'Competition',
            value: getDisplayCompetitionName(match.tournament?.name || match.series_name),
            icon: <Trophy className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    ...(match.season
      ? [{ label: 'Season', value: match.season, icon: <Calendar className="h-3.5 w-3.5" /> }]
      : []),
    ...(match.format
      ? [{ label: 'Format', value: match.format, icon: <Info className="h-3.5 w-3.5" /> }]
      : []),
    ...(infoDate
      ? [{ label: 'Date', value: infoDate, icon: <Calendar className="h-3.5 w-3.5" /> }]
      : []),
    ...(matchTime
      ? [
          {
            label: 'Time',
            value: matchTime,
            icon: <Clock3 className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    ...(match.venue
      ? [{ label: 'Venue', value: match.venue, icon: <MapPin className="h-3.5 w-3.5" /> }]
      : []),
    ...(tossText
      ? [{ label: 'Toss', value: tossText, icon: <Flag className="h-3.5 w-3.5" /> }]
      : []),
    ...(rawInfoList('umpires', 'officials', 'match_officials', 'referee')
      ? [
          {
            label: 'Match officials',
            value: rawInfoList('umpires', 'officials', 'match_officials', 'referee'),
            icon: <Info className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    ...(rawInfoValue('points')
      ? [
          {
            label: 'Points',
            value: rawInfoValue('points'),
            icon: <Trophy className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    ...(showSourceMetadata
      ? [
          {
            label: 'Source',
            value: `${match.data_source}${match.external_match_id ? ` · Ext ID: ${match.external_match_id}` : ''}`,
            icon: <Info className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    ...(match.player_of_match_name
      ? [
          {
            label: 'Player of the Match',
            value: resolvePlayerName(match.player_of_match_player_id, match.player_of_match_name),
            isPotm: true,
            icon: <Award className="h-3.5 w-3.5" />,
          },
        ]
      : []),
  ];
  const potmCardName =
    playerOfTheMatch?.full_name?.trim() ||
    playerOfTheMatch?.name ||
    match.player_of_match_name ||
    '';
  const potmCardImageUrl = sanitizeUrl(playerOfTheMatch?.card_image_url);
  const potmFallbackImageUrl = sanitizeUrl(playerOfTheMatch?.image_url);
  const potmImageUrl =
    (potmCardImageUrl && failedPotmImageUrl !== potmCardImageUrl
      ? potmCardImageUrl
      : null) ??
    (potmFallbackImageUrl && failedPotmImageUrl !== potmFallbackImageUrl
      ? potmFallbackImageUrl
      : null);
  const potmImageSrc = potmImageUrl || DEFAULT_PLAYER_CARD_IMAGE;
  const usingPotmImagePlaceholder = potmImageSrc === DEFAULT_PLAYER_CARD_IMAGE;
  const potmTeamLogo = sanitizeUrl(potmMatchTeam?.logo_url);
  const potmFooterLabel =
    getMatchStageLabel(match.match_number, match.title) ||
    (match.match_number.trim()
      ? formatMatchOrdinal(match.match_number, 'Match')
      : '');
  return (
    <div className={compactHeader ? 'space-y-4' : 'space-y-0'}>
      <div
        className={
          compactHeader ? '' : 'w-full'
        }
      >
      {/* Match result header */}
      {compactHeader ? (
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E9ED] py-1.5 dark:border-white/[0.08]">
          {/* Top Breadcrumb + Admin Actions */}
          <h1 className="min-w-0 truncate text-[10px] font-normal leading-tight text-[#586474] dark:text-[#A1A1AA]">
            {leftSide.name} vs {rightSide.name}, {matchOrdinal}
            {match.venue ? ` at ${match.venue}` : ''}, {leftSide.shortCode} vs {rightSide.shortCode}
            {matchDate ? `, ${matchDate}` : ''} - Full Scorecard
          </h1>

          {(onEditScorecard || publicLinkTo) && (
            <div className="flex shrink-0 items-center gap-2">
              {onEditScorecard && (
                <button
                  type="button"
                  onClick={onEditScorecard}
                  className="rounded border border-[#D8DEE5] bg-white px-2 py-1 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F7F9FA] dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/[0.08]"
                >
                  <span>{innings.length === 0 ? 'Add Scorecard' : 'Edit Scorecard'}</span>
                </button>
              )}
              {publicLinkTo && (
                <Link
                  to={publicLinkTo}
                  className="inline-flex items-center gap-1 rounded border border-[#D8DEE5] bg-white px-2 py-1 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#F7F9FA] dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/[0.08]"
                >
                  <span>Open Page</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          )}
        </div>

        <div className="pb-1.5 pt-1.5">
          <div className="mb-0.5 text-[9px] font-semibold tracking-[0.12em] text-[#586474] dark:text-[#A1A1AA]">
            RESULT
          </div>
          <div className="mb-2 text-[11px] leading-4 text-[#586474] dark:text-[#A1A1AA]">
            {matchOrdinal}
            {match.venue ? `, ${match.venue}` : ''}
            {matchDate ? `, ${matchDate}` : ''}
            {seriesLabel && (
              <>
                {matchDate || match.venue ? ', ' : ' '}
                <Link to={seriesHref} className="underline underline-offset-2 hover:text-[#1D1D1F] dark:hover:text-white">
                  {seriesLabel}
                </Link>
              </>
            )}
          </div>

          <div className="space-y-1">
            {[{ side: leftSide, score: leftScore }, { side: rightSide, score: rightScore }].map(
              ({ side, score }) => (
                <div key={side.id ?? side.name} className="flex min-w-0 items-center justify-between gap-2">
                  <div className={`flex min-w-0 items-center gap-1.5 ${side.isWinner ? 'text-[#1D1D1F] dark:text-[#F5F5F7]' : 'text-[#737373] dark:text-[#A1A1AA]'}`}>
                    <TeamCrest side={side} size="scoreHeader" />
                    <span className="truncate text-sm font-semibold">{side.name}</span>
                  </div>
                  <div className="shrink-0 whitespace-nowrap text-right">
                    {score.overs && (
                      <span className="mr-1.5 text-[10px] text-[#969EAA]">
                        {score.overs}
                      </span>
                    )}
                    <span className={`text-base font-bold ${side.isWinner ? 'text-[#1D1D1F] dark:text-white' : 'text-[#737373] dark:text-[#A1A1AA]'}`}>
                      {score.score.replace(/-/g, '/')}
                    </span>
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {(match.match_result || match.match_date || !hasWinner) && (
          <div className="border-t border-[#E6E9ED] py-1.5 text-[13px] font-medium text-[#0066CC] dark:border-white/[0.08] dark:text-[#8ABEFF]">
            {match.match_result || match.status}
            {!match.match_result && match.match_date && ` · ${formatHeroDate(match.match_date)}`}
          </div>
        )}
      </section>
      ) : (
        <MatchHeader
          seriesLabel={seriesLabel || getDisplayCompetitionName(match.series_name || match.title)}
          seriesHref={seriesHref}
          matchOrdinal={matchOrdinal || match.title}
          stage={matchStageLabel}
          status={match.status === 'Abandoned' ? 'No result' : match.status}
          result={heroResultText}
          date={matchDate}
          time={matchTime}
          venue={match.venue}
          homeTeam={{
            name: homeSide.name,
            shortCode: homeSide.shortCode,
            logoUrl: homeSide.team?.logo_url ?? null,
            color: homeSide.team?.color_hex ?? null,
            score: homeMatchScore.score.replace(/-/g, '/'),
            overs: homeMatchScore.overs,
            href: match.home_team?.id ? `/teams/${match.home_team.id}` : null,
          }}
          awayTeam={{
            name: awaySide.name,
            shortCode: awaySide.shortCode,
            logoUrl: awaySide.team?.logo_url ?? null,
            color: awaySide.team?.color_hex ?? null,
            score: awayMatchScore.score.replace(/-/g, '/'),
            overs: awayMatchScore.overs,
            href: match.away_team?.id ? `/teams/${match.away_team.id}` : null,
          }}
        />
      )}

      <div className={compactHeader ? 'mx-auto max-w-7xl px-3' : 'mx-auto max-w-6xl px-3 sm:px-4'}>
        <MatchTabs selectedKey={activeTab} onSelectionChange={setActiveTab} />
      </div>
      </div>

      <div
        role="tabpanel"
        id={`match-panel-${activeTab}`}
        aria-labelledby={`match-tab-${activeTab}`}
        tabIndex={0}
        className={`focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#073B2D] ${
          compactHeader ? '' : 'mx-auto max-w-6xl px-3 sm:px-4'
        }`}
      >
      {/* Summary Tab */}
      {activeTab === 'summary' ? (
        <div className="mt-3 flex flex-col gap-6">
          <MatchHighlights
            result={heroResultText}
            playerOfTheMatch={potmCardName}
            tossResult={tossText}
          />
          {regulationInnings.length > 0 && (
            <section
              className={`order-4 ${compactHeader ? 'px-3' : ''}`}
            >
              <div className="py-2.5">
                <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Team Scores by Phase
                </h2>
              </div>
              {delLoading ? (
                <p className="py-3 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Loading phase scores…
                </p>
              ) : deliveriesCount === 0 ? (
                <p className="py-3 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Ball-by-ball data is unavailable for phase scores.
                </p>
              ) : (
                <>
                  {orderedRegulationInnings.length > 1 && (
                    <div className="py-1.5">
                      <div
                        role="group"
                        aria-label="Select innings phase graph"
                        className="flex w-full flex-wrap items-center gap-1 border-b border-[#E1E5E1] dark:border-white/10"
                      >
                        {orderedRegulationInnings.map((inn) => (
                          <button
                            key={inn.id}
                            type="button"
                            onClick={() => setPhaseInningsId(inn.id)}
                            aria-pressed={inn.id === phaseInnings?.id}
                            className={`min-h-9 min-w-[calc(50%-0.25rem)] flex-1 border-b-2 px-3 py-1.5 text-center whitespace-nowrap text-[10px] font-medium transition-colors ${
                              inn.id === phaseInnings?.id
                                ? 'border-[#073B2D] text-[#073B2D] dark:border-[#B7D1BF] dark:text-[#D3E5D8]'
                                : 'border-transparent text-[#78827B] hover:text-[#1B2822] dark:text-[#A9B2AB]'
                            }`}
                          >
                            {toShortTeamCode(inn.batting_team_name)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {phaseInnings && (
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        <span>
                          {toShortTeamCode(phaseInnings.batting_team_name)} · {formatInningsOrdinal(phaseInnings.innings_number)} innings
                        </span>
                        <span>
                          {phaseInnings.total_runs}/{phaseInnings.total_wickets}
                        </span>
                      </div>
                      {selectedPhaseScores.length > 0 ? (
                        <>
                          <svg
                            viewBox="0 0 360 142"
                            role="img"
                            aria-label={`${toShortTeamCode(phaseInnings.batting_team_name)} runs by phase`}
                            className="h-32 w-full overflow-visible text-[#E1E5E1] dark:text-[#343B49]"
                          >
                            {[34, 73, 112].map((y) => (
                              <line
                                key={y}
                                x1="20"
                                x2="340"
                                y1={y}
                                y2={y}
                                stroke="currentColor"
                                strokeDasharray="3 4"
                                strokeWidth="1"
                              />
                            ))}
                            <polyline
                              points={phaseGraphPath}
                              fill="none"
                              stroke="#073B2D"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="3"
                            />
                            {phaseGraphPoints.map(({ phase, x, y }) => (
                              <g key={phase.label}>
                                <text
                                  x={x}
                                  y={Math.max(15, y - 10)}
                                  textAnchor="middle"
                                  className="fill-[#1B2822] text-[10px] font-semibold dark:fill-[#E5E7EB]"
                                >
                                  {phase.phaseRuns}
                                </text>
                                <circle
                                  cx={x}
                                  cy={y}
                                  r="4"
                                  fill="#073B2D"
                                  stroke="white"
                                  strokeWidth="2"
                                />
                                <text
                                  x={x}
                                  y="134"
                                  textAnchor="middle"
                                  className="fill-[#586474] text-[9px] dark:fill-[#A1A1AA]"
                                >
                                  {phase.label}
                                </text>
                              </g>
                            ))}
                          </svg>
                          <div className="grid grid-cols-3 gap-3 text-center text-[9px] text-[#1B2822] dark:text-[#D1D5D8]">
                            {selectedPhaseScores.map((phase) => (
                              <div key={phase.label} className="flex justify-center gap-2">
                                <span>{phase.endScore}</span>
                                <span>RR {phase.runRate?.toFixed(2) ?? '—'}</span>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="py-2 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                          No phase delivery data recorded.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          <section className="order-3">
            <div className={compactHeader ? 'px-4 py-3' : 'py-3'}>
              <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Playing XI
              </h2>
            </div>
            <MatchSquadTab
              match={match}
              innings={innings}
              leftTeam={leftSide}
              rightTeam={rightSide}
              playerImages={playerImages}
            />
          </section>

          <section className="order-1">
            <div className="flex items-center justify-between gap-3 px-1 py-2 sm:py-3">
              <h2 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-lg">
                Top Performers
              </h2>
            </div>
            {regulationInnings.length === 0 ? (
              <div className="py-6 text-sm text-[#6E6E73] dark:text-[#A1A1AA]">
                No innings performance data recorded for this match.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-1 sm:gap-6">
                {[...regulationInnings]
                  .sort((a, b) => a.innings_number - b.innings_number)
                  .map((inn) => {
                    const battingPerformers = [...(inn.batting ?? [])]
                      .filter((entry) => !entry.did_not_bat)
                      .sort(
                        (a, b) =>
                          b.runs - a.runs ||
                          a.balls - b.balls ||
                          a.batting_position - b.batting_position
                      )
                      .slice(0, 2)
                      .map((entry) => ({
                        key: `${inn.id}-bat-${entry.id}`,
                        playerId: entry.player_id,
                        name: resolvePlayerName(entry.player_id, entry.player_name),
                        type: 'Batting' as const,
                        figure: `${entry.runs}${entry.is_not_out ? '*' : ''} (${entry.balls})`,
                        metric: `SR: ${Number(entry.strike_rate).toFixed(2)}`,
                      }));
                    const bowlingPerformers = [...(inn.bowling ?? [])]
                      .filter((entry) => entry.wickets > 0)
                      .sort(
                        (a, b) =>
                          b.wickets - a.wickets ||
                          a.runs_conceded - b.runs_conceded ||
                          Number(a.overs) - Number(b.overs)
                      )
                      .slice(0, 1)
                      .map((entry) => ({
                        key: `${inn.id}-bowl-${entry.id}`,
                        playerId: entry.player_id,
                        name: resolvePlayerName(entry.player_id, entry.player_name),
                        type: 'Bowling' as const,
                        figure: `${entry.wickets}-${entry.runs_conceded} (${hundredMatch ? formatHundredBalls(entry.overs, entry.balls_bowled) : entry.overs})`,
                        metric: `ER: ${Number(entry.economy).toFixed(2)}`,
                      }));
                    const battingTeam = toShortTeamCode(inn.batting_team_name);
                    const performerGroups = [
                      { type: 'Batting' as const, items: battingPerformers },
                      { type: 'Bowling' as const, items: bowlingPerformers },
                    ];

                    return (
                      <div key={inn.id} className="min-w-0">
                        <div className="flex flex-col items-start gap-0.5 px-1 py-2 border-b border-black/[0.08] text-[11px] font-medium leading-4 text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:py-3 sm:text-sm sm:leading-normal">
                          <span>
                            {battingTeam} - {formatInningsOrdinal(inn.innings_number)} Inns
                          </span>
                        </div>
                        {battingPerformers.length + bowlingPerformers.length === 0 ? (
                          <div className="py-2 text-xs text-[#78827B] dark:text-[#A9B2AB] sm:py-3">
                            No batting or bowling figures recorded.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2 sm:py-3">
                            {performerGroups.map(({ type, items }) =>
                              items.length > 0 ? (
                                <div key={type} className="min-w-0">
                                  <h3 className="pb-1 text-xs font-medium text-[#78827B] dark:text-[#A9B2AB]">
                                    {type}
                                  </h3>
                                  {items.map((performer) => (
                                    <PerformerCard
                                      key={performer.key}
                                      playerId={performer.playerId}
                                      name={performer.name}
                                      cardImageUrl={
                                        performer.playerId
                                          ? playerImages[performer.playerId]?.cardImageUrl ?? null
                                          : null
                                      }
                                      fallbackImageUrl={
                                        performer.playerId
                                          ? playerImages[performer.playerId]?.imageUrl ?? null
                                          : null
                                      }
                                      figure={performer.figure}
                                      metric={performer.metric}
                                      type={type}
                                    />
                                  ))}
                                </div>
                              ) : null
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
          <InningsSummary
            innings={innings}
            hundredMatch={hundredMatch}
            resolvePlayerName={resolvePlayerName}
          />
        </div>
      ) : activeTab === 'info' ? (
        <div className="space-y-6">
          <section>
            <dl className="divide-y divide-[#E1E5E1] dark:divide-white/[0.08]">
              {infoRows.map((row) => (
                <div key={row.label} className="flex items-start gap-3 py-3">
                  <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center text-[#073B2D] dark:text-[#B7D1BF]">
                    {row.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <dt className="text-xs leading-4 text-[#78827B] dark:text-[#A9B2AB]">
                      {row.label}
                    </dt>
                    {!row.isPotm && (
                      <dd className="text-sm leading-5 text-[#1B2822] dark:text-[#F0F2EF]">
                        {row.value}
                      </dd>
                    )}
                    {row.isPotm && (
                      <article className="mt-2 flex w-full max-w-lg items-center gap-4 border-y border-[#E1E5E1] py-3 dark:border-white/10">
                        <img
                          src={potmImageSrc}
                          alt=""
                          aria-hidden="true"
                          className="h-16 w-16 shrink-0 rounded-full bg-[#E8ECE8] object-cover dark:bg-[#252B27]"
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => {
                            if (!usingPotmImagePlaceholder && potmImageUrl) {
                              setFailedPotmImageUrl(potmImageUrl);
                            }
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {potmTeamLogo && (
                              <img
                                src={potmTeamLogo}
                                alt=""
                                aria-hidden="true"
                                className="h-5 w-5 shrink-0 object-contain"
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <div className="min-w-0 truncate text-sm font-medium text-[#1B2822] dark:text-[#F0F2EF]">
                              {playerOfTheMatch?.id ? (
                                <Link
                                  to={`/players/${playerOfTheMatch.id}`}
                                  className="hover:text-[#073B2D] hover:underline dark:hover:text-white"
                                >
                                  {potmCardName || row.value}
                                </Link>
                              ) : (
                                potmCardName || row.value
                              )}
                            </div>
                          </div>
                          {potmPerformance && (
                            <p className="mt-1 text-xs text-[#78827B] dark:text-[#A9B2AB]">
                              {potmPerformance.label}: {potmPerformance.score}
                              {potmPerformance.label === 'Runs'
                                ? ` from ${potmPerformance.detail} balls`
                                : ` in ${potmPerformance.detail}`}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-[#78827B] dark:text-[#A9B2AB]">
                            {potmFooterLabel && `${potmFooterLabel} · `}
                            {homeShort} vs {awayShort}
                          </p>
                        </div>
                      </article>
                    )}
                  </div>
                </div>
              ))}
            </dl>
          </section>
          <MatchTeamFormAndHistory
            leftSide={leftSide}
            rightSide={rightSide}
            matches={teamInsightMatches}
            isLoading={teamInsightsLoading}
            error={teamInsightsError}
          />
        </div>
      ) : !activeInnings ? (
        <div className="space-y-3 border-y border-[#E1E5E1] bg-white/70 p-8 text-center dark:border-white/10 dark:bg-white/[0.03]">
          <div className="text-sm text-[#78827B] dark:text-[#A9B2AB]">
            No detailed innings records stored for this match yet.
          </div>
          {onEditScorecard && (
            <button
              type="button"
              onClick={onEditScorecard}
              className="apple-btn-primary rounded-xl px-4 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <ClipboardEdit className="w-3.5 h-3.5" />
              <span>Add Scorecard</span>
            </button>
          )}
        </div>
      ) : (
        <div
          className={
            compactHeader
              ? 'rounded-2xl bg-white dark:bg-[#1C1C21]'
              : 'bg-transparent dark:bg-transparent'
          }
        >
        <div
          className={
            compactHeader
              ? 'space-y-4 p-3 text-[#1D1D1F] dark:p-4 dark:text-[#D1D5D8] sm:p-5'
              : 'space-y-2 px-0 pb-2 pt-3 text-[#1D1D1F] dark:text-[#D1D5D8]'
          }
        >
          {/* Team and innings score switcher */}
          <div className="w-full">
            <InningsSelector
              innings={innings}
              match={match}
              selectedInningsId={activeInnings.id}
              homeShort={homeShort}
              awayShort={awayShort}
              onChange={(inningsId) =>
                setActiveInningsIdx(innings.findIndex((inn) => inn.id === inningsId))
              }
            />
          </div>

          {showDeliveries ? (
            <div className="space-y-1">
              <div className="py-2.5 border-b border-black/[0.08] dark:border-white/[0.1] flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Ball-by-Ball Commentary — {activeInnings.batting_team_name}
                </h3>
                <span className="text-xs text-[#6E6E73] ">
                  {inningsDeliveries.length} deliveries
                </span>
              </div>
              {delLoading ? (
                <div className="py-6 text-xs text-[#6E6E73]">Loading deliveries…</div>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {inningsDeliveries.map((d) => (
                    <div
                      key={d.id}
                      className="py-2 text-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]  w-10 shrink-0">
                          {d.over_number}.{d.ball_number}
                        </span>
                        <span className="text-[#6E6E73] truncate">
                          <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
                            {renderPlayerName(d.bowler_player_id, d.bowler_name)}
                          </span>{' '}
                          to{' '}
                          <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
                            {renderPlayerName(d.batter_player_id, d.batter_name)}
                          </span>
                          {d.extras_type ? ` (${d.extras_type})` : ''}
                        </span>
                      </div>
                      <div className="shrink-0 flex items-center gap-2 ">
                        {d.is_wicket ? (
                          <span className="px-2 py-0.5 rounded bg-[#FEECEE] text-[#1D1D1F] font-semibold">
                            W ({d.wicket_kind})
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              d.runs_total >= 4
                                ? 'bg-[#EEF5FF] text-[#1D1D1F]'
                                : 'bg-[#F5F5F7] dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#F5F5F7]'
                            }`}
                          >
                            {d.runs_total}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Batting Table */}
              <section
                className={`overflow-hidden border-y border-[#E1E5E1] bg-transparent dark:border-white/10 dark:bg-transparent ${
                  compactHeader ? '-mx-1 sm:mx-0' : '-mx-1 sm:mx-0'
                }`}
              >
                <div className="w-full">
                  <table className="w-full table-fixed text-left text-[11px] tabular-nums">
                    <colgroup>
                      <col className="w-[42%]" />
                      <col className="w-[9%]" />
                      <col className="w-[9%]" />
                      <col className="w-[9%]" />
                      <col className="w-[9%]" />
                      <col className="w-[22%]" />
                    </colgroup>
                    <thead>
                      <tr className="border-b border-[#E1E5E1] bg-[#F0F2EF] text-[#526158] dark:border-white/10 dark:bg-[#10151D] dark:text-[#D1D5D8]">
                        <th className="bg-[#F0F2EF] py-2 px-2 font-semibold sm:px-3 dark:bg-[#10151D]">
                          Batting
                        </th>
                        <th className="py-2 px-1 text-right font-medium">R</th>
                        <th className="py-2 px-1 text-right font-medium">B</th>
                        <th className="py-2 px-1 text-right font-medium">4s</th>
                        <th className="py-2 px-1 text-right font-medium">6s</th>
                        <th className="py-2 px-1 text-right font-medium">SR</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#1B2822] dark:text-[#D1D5D8]">
                      {(activeInnings.batting ?? [])
                        .map((b) => {
                          if (b.did_not_bat) {
                            return (
                              <tr
                                key={b.id}
                                className="border-b border-[#E5E7EB] text-[#65748B] dark:border-[#1D2830] dark:text-[#8B98AA]"
                              >
                                <td className="min-w-0 px-2 py-2 sm:px-3">
                                  <div className="flex min-w-0 items-center gap-2">
                                    {b.player_id && (
                                      <span className="hidden sm:block">
                                      <ScorecardPlayerImage
                                        image={playerImages[b.player_id]}
                                        bare
                                        size="sm"
                                      />
                                      </span>
                                    )}
                                    <span className="truncate font-medium text-[11px]">
                                      {renderPlayerName(b.player_id, b.player_name)}
                                    </span>
                                  </div>
                                </td>
                                <td colSpan={5} />
                              </tr>
                            );
                          }

                          return (
                            <tr
                              key={b.id}
                              className="border-b border-[#E1E5E1] hover:bg-[#F5F6F3] dark:border-white/10 dark:hover:bg-white/[0.025]"
                            >
                            <td className="min-w-0 px-2 py-0 sm:px-3">
                              <div className="flex min-w-0 items-center gap-2">
                                {b.player_id && (
                                  <span className="hidden sm:block">
                                  <ScorecardPlayerImage
                                    image={playerImages[b.player_id]}
                                    bare
                                    size="sm"
                                  />
                                  </span>
                                )}
                                <div className="min-w-0 flex-1 py-2">
                                  <div className="truncate font-semibold text-[11px] leading-4 text-[#1B2822] dark:text-[#E5E7EB]">
                                    {b.player_id ? (
                                      <Link to={`/players/${b.player_id}`} className="hover:underline">
                                        {renderPlayerName(b.player_id, b.player_name)}
                                      </Link>
                                    ) : (
                                      renderPlayerName(b.player_id, b.player_name)
                                    )}
                                  </div>
                                  <div className="mt-px truncate text-[11px] leading-4 text-[#64748B] dark:text-[#8B98AA]">
                                    {b.dismissal_text
                                      ? formatDismissalText(b.dismissal_text, [
                                          resolvePlayerName(b.bowler_player_id, b.bowler_name),
                                          resolvePlayerName(b.fielder_player_id, b.fielder_name),
                                        ])
                                      : b.is_not_out
                                      ? 'not out'
                                      : '—'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-1 text-right align-middle font-semibold">
                              {b.runs}
                            </td>
                            <td className="py-3 px-1 text-right align-middle">
                              {b.balls}
                            </td>
                            <td className="py-3 px-1 text-right align-middle">{b.fours}</td>
                            <td
                              className={`py-3 px-1 text-right align-middle ${
                                b.sixes === 0
                                  ? 'text-[#A1A1AA] dark:text-[#71717A]'
                                  : ''
                              }`}
                            >
                              {b.sixes}
                            </td>
                            <td className="py-3 px-1 text-right align-middle">
                              {Number(b.strike_rate).toFixed(2)}
                            </td>
                          </tr>
                          );
                        })}

                      {activeInnings.extras && (
                        <tr className="border-b border-[#E1E5E1] bg-[#F0F2EF] text-[#1B2822] dark:border-b-white/10 dark:bg-[#14213A] dark:text-[#E5E7EB]">
                          <td className="bg-[#F0F2EF] py-2 px-2 font-semibold sm:px-3 dark:bg-[#14213A]">Extras</td>
                          <td className="py-2 px-1 text-right font-semibold">
                            {activeInnings.extras.total_extras}
                          </td>
                          <td colSpan={4} className="py-2 px-2 text-[10px] text-[#64748B] dark:text-[#A1AAB8] sm:px-3">
                            b: {activeInnings.extras.byes}, lb: {activeInnings.extras.leg_byes}, wd: {activeInnings.extras.wides}, nb: {activeInnings.extras.no_balls}
                          </td>
                        </tr>
                      )}

                      <tr className="bg-[#073B2D] font-semibold text-white">
                        <td className="bg-[#073B2D] py-2.5 px-2 sm:px-3">Total</td>
                        <td colSpan={5} className="py-2.5 px-2 text-left sm:px-3">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-bold">
                              {activeInnings.total_runs}/{activeInnings.total_wickets}
                            </span>
                            <span className="text-[10px] font-normal text-white/80">
                              {hundredMatch
                                ? formatHundredBalls(activeInnings.overs)
                                : `${activeInnings.overs} ov`}, RR: {Number(activeInnings.run_rate).toFixed(2)}
                              {activeInnings.target_runs
                                ? `, Target ${activeInnings.target_runs}`
                                : ''}
                            </span>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Bowling Table */}
              <section
                className={`overflow-hidden border-y border-[#E1E5E1] bg-transparent dark:border-white/10 dark:bg-transparent ${
                  compactHeader ? '-mx-1 sm:mx-0' : '-mx-1 sm:mx-0'
                }`}
              >
                <div className="w-full">
                  <table className="w-full table-fixed text-left text-[11px] tabular-nums">
                    <colgroup>
                      <col className="w-[36%]" />
                      <col className="w-[8%]" />
                      <col className="w-[6%]" />
                      <col className="w-[9%]" />
                      <col className="w-[7%]" />
                      <col className="w-[12%]" />
                      <col className="w-[7%]" />
                      <col className="w-[7%]" />
                      <col className="w-[8%]" />
                    </colgroup>
                    <thead>
                      <tr className="border-b border-[#E1E5E1] bg-[#F0F2EF] text-[#526158] dark:border-white/10 dark:bg-[#10151D] dark:text-[#D1D5D8]">
                        <th className="bg-[#F0F2EF] py-2 px-2 font-semibold sm:px-3 dark:bg-[#10151D]">Bowler</th>
                        <th className="py-2 px-1 text-right font-medium">
                          {hundredMatch ? 'Balls' : 'O'}
                        </th>
                        <th className="py-2 px-1 text-right font-medium">M</th>
                        <th className="py-2 px-1 text-right font-medium">R</th>
                        <th className="py-2 px-1 text-right font-medium">W</th>
                        <th className="py-2 px-1 text-right font-medium">ECON</th>
                        <th className="py-2 px-1 text-right font-medium">0s</th>
                        <th className="py-2 px-1 text-right font-medium">WD</th>
                        <th className="py-2 px-1 text-right font-medium">NB</th>
                      </tr>
                    </thead>
                    <tbody className="text-[#1B2822] dark:text-[#D1D5D8]">
                      {(activeInnings.bowling ?? []).map((bw) => (
                        <tr
                          key={bw.id}
                          className="border-b border-[#E1E5E1] last:border-0 hover:bg-[#F5F6F3] dark:border-white/10 dark:hover:bg-white/[0.025]"
                        >
                          <td className="min-w-0 px-2 py-0 sm:px-3">
                            <div className="flex items-center gap-2">
                              {bw.player_id && (
                                <span className="hidden sm:block">
                                <ScorecardPlayerImage
                                  image={playerImages[bw.player_id]}
                                  bare
                                  size="sm"
                                />
                                </span>
                              )}
                              <div className="min-w-0 flex-1 py-2">
                                {bw.player_id ? (
                                  <Link
                                    to={`/players/${bw.player_id}`}
                                    className="block truncate font-semibold text-[11px] leading-4 text-[#1B2822] hover:underline dark:text-[#E5E7EB]"
                                  >
                                    {renderPlayerName(bw.player_id, bw.player_name)}
                                  </Link>
                                ) : (
                                  <div className="truncate font-semibold text-[11px] leading-4 text-[#1B2822] dark:text-[#E5E7EB]">
                                    {renderPlayerName(bw.player_id, bw.player_name)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-1 text-right align-middle">
                            {hundredMatch ? bw.balls_bowled : bw.overs}
                          </td>
                          <td
                            className={`py-3 px-1 text-right align-middle ${
                              bw.maidens === 0
                                ? 'text-[#A1A1AA] dark:text-[#71717A]'
                                : ''
                            }`}
                          >
                            {bw.maidens}
                          </td>
                          <td className="py-3 px-1 text-right align-middle">
                            {bw.runs_conceded}
                          </td>
                          <td className="py-3 px-1 text-right align-middle font-semibold">
                            {bw.wickets}
                          </td>
                          <td className="py-3 px-1 text-right align-middle">
                            {Number(bw.economy).toFixed(2)}
                          </td>
                          <td className="py-3 px-1 text-right align-middle">
                            {bw.dots}
                          </td>
                          <td
                            className={`py-3 px-1 text-right align-middle ${
                              bw.wides === 0 ? 'text-[#A1A1AA] dark:text-[#71717A]' : ''
                            }`}
                          >
                            {bw.wides}
                          </td>
                          <td
                            className={`py-3 px-1 text-right align-middle ${
                              bw.no_balls === 0
                                ? 'text-[#A1A1AA] dark:text-[#71717A]'
                                : ''
                            }`}
                          >
                            {bw.no_balls}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Fall of Wickets */}
              <div className="grid grid-cols-1 gap-4">
                {/* Fall of Wickets */}
                <section className="overflow-hidden border-y border-[#E1E5E1] bg-transparent dark:border-white/10 dark:bg-transparent">
                  <h3 className="bg-[#E9EDF1] dark:bg-[#252B33] px-3 py-2.5 text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Fall of Wickets
                  </h3>
                  {(activeInnings.fall_of_wickets ?? []).length === 0 ? (
                    <div className="px-3 py-3 text-xs text-[#586474] dark:text-[#A1A1AA]">
                      No fall-of-wickets timeline recorded.
                    </div>
                  ) : (
                    <div className="w-full">
                      <table className="w-full table-fixed text-left text-[10px] tabular-nums">
                        <colgroup>
                          <col className="w-[12%]" />
                          <col className="w-[16%]" />
                          <col className="w-[42%]" />
                          <col className="w-[30%]" />
                        </colgroup>
                        <thead className="bg-[#F0F2EF] text-[#526158] dark:bg-[#10151D] dark:text-[#D1D5D8]">
                          <tr className="border-b border-[#E1E5E1] dark:border-white/[0.1]">
                            <th className="py-2 px-2 font-semibold sm:px-3">Wkt</th>
                            <th className="py-2 px-2 text-right font-medium sm:px-3">Score</th>
                            <th className="py-2 px-2 font-semibold sm:px-3">Batter</th>
                            <th className="py-2 px-2 text-right font-medium sm:px-3">
                              {hundredMatch ? 'Balls' : 'Overs'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="text-[#1B2822] dark:text-[#D1D5D8]">
                          {(activeInnings.fall_of_wickets ?? []).map((f) => (
                            <tr key={f.id} className="border-b border-[#E1E5E1] last:border-0 dark:border-white/[0.08]">
                              <td className="py-2 px-2 sm:px-3">{f.wicket_number}</td>
                              <td className="py-2 px-2 text-right sm:px-3">{f.score}</td>
                              <td className="py-2 px-2 font-semibold sm:px-3">
                                {renderPlayerName(f.out_player_id, f.out_player_name)}
                              </td>
                              <td className="py-2 px-2 text-right sm:px-3">
                                {hundredMatch ? formatHundredBalls(f.overs) : f.overs}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>

              <section className="space-y-3">
                <h3 className="px-1 text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Partnerships
                </h3>
                <div
                  role="group"
                  aria-label="Select partnership innings"
                  className="mx-auto flex w-full max-w-[440px] border-b border-[#E1E5E1] dark:border-white/10"
                >
                  {innings.map((inn, idx) => {
                    const code = teamNamesMatch(inn.batting_team_name, match.home_team_name)
                      ? homeShort
                      : teamNamesMatch(inn.batting_team_name, match.away_team_name)
                        ? awayShort
                        : toShortTeamCode(inn.batting_team_name);

                    return (
                      <button
                        key={inn.id}
                        type="button"
                        onClick={() => setPartnershipInningsIdx(idx)}
                        aria-pressed={idx === partnershipInningsIdx}
                        className={`min-h-9 min-w-0 flex-1 border-b-2 px-3 py-1.5 text-[10px] font-medium transition-colors ${
                          idx === partnershipInningsIdx
                            ? 'border-[#073B2D] text-[#073B2D] dark:border-[#B7D1BF] dark:text-[#D3E5D8]'
                            : 'border-transparent text-[#78827B] hover:text-[#1B2822] dark:text-[#A9B2AB]'
                        }`}
                      >
                        {inn.super_over ? `SO ${code}` : `${code} Inns`}
                      </button>
                    );
                  })}
                </div>
                {(partnershipInnings?.partnerships ?? []).length === 0 ? (
                  <div className="border-y border-[#E1E5E1] px-3 py-3 text-xs text-[#78827B] dark:border-white/10 dark:text-[#A9B2AB]">
                    No partnership data recorded.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(partnershipInnings?.partnerships ?? []).map((p) => {
                      const batter1Runs = Math.max(0, p.batter1_runs);
                      const batter2Runs = Math.max(0, p.batter2_runs);
                      const batterRuns = batter1Runs + batter2Runs;
                      const partnershipWidth =
                        maxPartnershipRuns > 0
                          ? (Math.max(0, p.runs) / maxPartnershipRuns) * 100
                          : 0;
                      const batter1Share =
                        batterRuns > 0 ? (batter1Runs / batterRuns) * 100 : 0;

                      return (
                        <div
                          key={p.id}
                          className="grid min-h-[50px] grid-cols-[minmax(0,1fr)_minmax(76px,0.9fr)_minmax(0,1fr)] items-center gap-2 border-b border-[#E1E5E1] px-2.5 py-1.5 text-[10px] dark:border-white/10 sm:grid-cols-[minmax(0,1fr)_minmax(120px,0.9fr)_minmax(0,1fr)]"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[#1B2822] dark:text-[#E5E7EB]">
                              {p.batter1_player_id ? (
                                <Link
                                  to={`/players/${p.batter1_player_id}`}
                                  className="hover:underline"
                                >
                                  {renderPlayerName(p.batter1_player_id, p.batter1_name)}
                                </Link>
                              ) : (
                                renderPlayerName(p.batter1_player_id, p.batter1_name)
                              )}
                            </div>
                            <div className="mt-1 text-[#1B2822] dark:text-[#D1D5D8]">
                              {batter1Runs}
                            </div>
                          </div>

                          <div className="flex min-w-0 flex-col items-center gap-1.5">
                            <div className="whitespace-nowrap font-semibold text-[#1B2822] dark:text-[#E5E7EB]">
                              {p.runs} <span className="font-normal">({p.balls})</span>
                            </div>
                            {partnershipWidth > 0 && batterRuns > 0 && (
                              <div
                                role="img"
                                aria-label={`${resolvePlayerName(p.batter1_player_id, p.batter1_name)}: ${batter1Runs} runs; ${resolvePlayerName(p.batter2_player_id, p.batter2_name)}: ${batter2Runs} runs`}
                                className="flex h-[9px] max-w-full overflow-hidden rounded-full"
                                style={{ width: `${partnershipWidth}%` }}
                              >
                                {batter1Runs > 0 && (
                                  <span
                                    className="h-full border-r-2 border-white bg-[#073B2D]"
                                    style={{ width: `${batter1Share}%` }}
                                  />
                                )}
                                {batter2Runs > 0 && (
                                  <span
                                    className="h-full bg-[#AFC7B5]"
                                    style={{ width: `${100 - batter1Share}%` }}
                                  />
                                )}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 text-right">
                            <div className="truncate font-semibold text-[#1B2822] dark:text-[#E5E7EB]">
                              {p.batter2_player_id ? (
                                <Link
                                  to={`/players/${p.batter2_player_id}`}
                                  className="hover:underline"
                                >
                                  {renderPlayerName(p.batter2_player_id, p.batter2_name)}
                                </Link>
                              ) : (
                                renderPlayerName(p.batter2_player_id, p.batter2_name)
                              )}
                            </div>
                            <div className="mt-1 text-[#1B2822] dark:text-[#D1D5D8]">
                              {batter2Runs}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {deliveriesCount > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowDeliveries((v) => !v)}
                className="apple-btn-secondary w-full sm:w-auto rounded-lg px-4 py-2 text-xs"
              >
                {showDeliveries
                  ? 'Hide Ball-by-Ball'
                  : `View Ball-by-Ball (${deliveriesCount} balls)`}
              </button>
            </div>
          )}
        </div>
        </div>
      )}
    </div>
    </div>
  );
}
