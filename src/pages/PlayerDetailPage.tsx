import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, ChevronLeft, ChevronRight, ExternalLink } from '../components/ui/muiIcons';
import { Alert, Box, Button, Container, Skeleton, Typography } from '@mui/material';
import { NationalityFlag } from '../components/NationalityFlag';
import { expandPlayerStyleLabel } from '../components/PlayerRoleStats';
import { SetupBanner } from '../components/SetupBanner';
import {
  PlayerTeamPerformanceStack,
  PlayerTeamSeasonStack,
  type PlayerTeamPerformance,
} from '../components/player/PlayerTeamPerformanceStack';
import { PillNavTabs } from '../components/ui/PillNavTabs';
import {
  usePlayerBattingDeliveryStats,
  usePlayerMatchInnings,
  usePlayerMatchScores,
  usePlayerBowlingDeliveryStats,
  type PlayerBattingPhaseStats,
  type PlayerBowlingPhaseStats,
  type PlayerMatchScoreEntry,
} from '../hooks/useMatchQueries';
import { useLeagues, usePlayerById } from '../hooks/useQueries';
import { DEFAULT_PLAYER_CARD_IMAGE, ROLE_META, sanitizeUrl } from '../lib/constants';
import { getAvailablePlayerFormats, getPlayerFormatStats } from '../lib/formatStats';
import { formatPlayerTeamSeasons } from '../lib/playerTeamSeasons';
import { splitWikipediaBioAttribution } from '../lib/wikipediaPlayerInfo';
import {
  calculatePlayerMatchAnalytics,
  type PlayerMatchAnalyticsSplit,
} from '../lib/playerMatchAnalytics';
import {
  buildResultsUrl,
  getCompetitionDisplayFormat,
  getDisplayCompetitionName,
  getMatchDisplayFormat,
  getMatchLeagueInfo,
} from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';
import type { CricketFormat, CricketMatch, League, PlayerTeamSummary } from '../types/database';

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

const SERIES_BADGE_THEMES = [
  'from-[#1E3A8A] to-[#2563EB] text-white',
  'from-[#0F766E] to-[#14B8A6] text-white',
  'from-[#312E81] to-[#6366F1] text-white',
  'from-[#1F2937] to-[#4B5563] text-white',
  'from-[#9A3412] to-[#EA580C] text-white',
  'from-[#581C87] to-[#9333EA] text-white',
];

function getMatchYear(m: CricketMatch): string {
  const fromDate = (m.match_date ?? '').match(/^(\d{4})/);
  if (fromDate) return fromDate[1];
  const fromSeason = (m.season ?? '').match(/(\d{4})/);
  return fromSeason ? fromSeason[1] : 'Unknown';
}

function toShortTeamCode(name?: string | null): string {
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

function normalizeTeamLookupName(name?: string | null): string {
  return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function findPlayerTeamLogo(match: CricketMatch, teamName: string): string | null {
  const teamKeys = new Set(
    [teamName, toShortTeamCode(teamName)]
      .map(normalizeTeamLookupName)
      .filter(Boolean)
  );
  const candidates = [
    { sideName: match.home_team_name, team: match.home_team },
    { sideName: match.away_team_name, team: match.away_team },
    { sideName: match.home_team_name, team: match.home_tournament_team },
    { sideName: match.away_team_name, team: match.away_tournament_team },
  ].filter(
    ({ sideName, team }) =>
      team &&
      [sideName, team.name, team.short_code].some((name) =>
        teamKeys.has(normalizeTeamLookupName(name))
      )
  );

  return (
    candidates
      .map(({ team }) => sanitizeUrl(team?.logo_url))
      .find((logo): logo is string => Boolean(logo)) ?? null
  );
}

function formatDayMonth(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatBirthDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getPlayerAge(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const [year, month, day] = dateStr.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  const birthDate = new Date(year, month - 1, day);
  if (
    birthDate.getFullYear() !== year ||
    birthDate.getMonth() !== month - 1 ||
    birthDate.getDate() !== day
  ) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function formatMonthDay(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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

function parseOversToBalls(overs: number | string | null | undefined, ballsBowled?: number | null): number {
  if (typeof ballsBowled === 'number' && ballsBowled > 0) return ballsBowled;
  const num = Number(overs ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const whole = Math.floor(num);
  const rem = Math.round((num - whole) * 10);
  return whole * 6 + Math.min(rem, 5);
}

function formatBallsAsOvers(balls: number): string {
  const whole = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${whole}.${rem}`;
}

function formatAnalyticsValue(value: number | null, suffix = ''): string {
  return value === null || !Number.isFinite(value) ? '—' : `${value.toFixed(2)}${suffix}`;
}

function getMatchCompetitionFilter(match: CricketMatch): { value: string; label: string } {
  const tournamentCode = match.tournament?.short_code?.trim();
  const tournamentName = match.tournament?.name?.trim();
  const leagueCode = match.league?.code?.trim();
  const leagueName = match.league?.name?.trim();
  const rawLabel =
    tournamentCode ||
    tournamentName ||
    leagueCode ||
    leagueName ||
    match.series_name?.trim() ||
    'Other';
  const label = getDisplayCompetitionName(rawLabel);
  const value = match.tournament_id
    ? `tournament:${match.tournament_id}`
    : match.league_id
    ? `league:${match.league_id}`
    : `label:${label.toLowerCase()}`;
  return { value, label };
}

function getMatchSeasonLabel(match: CricketMatch): string {
  return match.tournament?.season?.trim() || match.season?.trim() || getMatchYear(match);
}

function buildMatchContextBreakdowns(
  entries: PlayerMatchScoreEntry[],
  getLabel: (entry: PlayerMatchScoreEntry) => string
): MatchContextBreakdown[] {
  const contextMap = new Map<string, Omit<MatchContextBreakdown, 'battingAverage' | 'strikeRate' | 'bowlingAverage' | 'economy'>>();

  for (const entry of entries) {
    const label = getLabel(entry).trim() || 'Unknown';
    const key = label.toLowerCase();
    let stats = contextMap.get(key);
    if (!stats) {
      stats = {
        label,
        matches: 0,
        innings: 0,
        runs: 0,
        dismissals: 0,
        ballsFaced: 0,
        wickets: 0,
        runsConceded: 0,
        ballsBowled: 0,
      };
      contextMap.set(key, stats);
    }

    stats.matches += 1;
    for (const batting of entry.battingEntries) {
      if (batting.did_not_bat || batting.innings?.super_over) continue;
      stats.innings += 1;
      stats.runs += Number(batting.runs) || 0;
      stats.ballsFaced += Number(batting.balls) || 0;
      if (!batting.is_not_out) stats.dismissals += 1;
    }
    for (const bowling of entry.bowlingEntries) {
      if (bowling.innings?.super_over) continue;
      stats.wickets += Number(bowling.wickets) || 0;
      stats.runsConceded += Number(bowling.runs_conceded) || 0;
      stats.ballsBowled += parseOversToBalls(bowling.overs, bowling.balls_bowled);
    }
  }

  return [...contextMap.values()]
    .map((stats) => ({
      ...stats,
      battingAverage:
        stats.dismissals > 0
          ? stats.runs / stats.dismissals
          : stats.innings > 0
          ? stats.runs
          : 0,
      strikeRate: stats.ballsFaced > 0 ? (stats.runs / stats.ballsFaced) * 100 : 0,
      bowlingAverage: stats.wickets > 0 ? stats.runsConceded / stats.wickets : 0,
      economy:
        stats.ballsBowled > 0 ? stats.runsConceded / (stats.ballsBowled / 6) : 0,
    }))
    .sort((a, b) => b.matches - a.matches || a.label.localeCompare(b.label));
}

interface PerformanceContextIdentity {
  key: string;
  label: string;
  shortCode: string;
  logoUrl: string | null;
}

function buildPlayerPerformanceGroups(
  entries: PlayerMatchScoreEntry[],
  getContext: (entry: PlayerMatchScoreEntry) => PerformanceContextIdentity
): PlayerTeamPerformance[] {
  const groups = new Map<
    string,
    {
      context: PerformanceContextIdentity;
      matches: number;
      innings: number;
      runs: number;
      dismissals: number;
      ballsFaced: number;
      notOuts: number;
      ducks: number;
      highestScore: number;
      playerOfTheMatch: number;
      fastestFiftyBalls: number | null;
      fastestHundredBalls: number | null;
      fours: number;
      sixes: number;
      fifties: number;
      hundreds: number;
      wickets: number;
      runsConceded: number;
      ballsBowled: number;
      bestBowling: { wickets: number; runsConceded: number } | null;
      threeWicketHauls: number;
      fourWicketHauls: number;
      fiveWicketHauls: number;
    }
  >();

  for (const entry of entries) {
    const context = getContext(entry);
    const key = context.key.trim().toLowerCase();
    if (!key || context.label.trim().toLowerCase() === 'unknown') continue;

    let stats = groups.get(key);
    if (!stats) {
      stats = {
        context,
        matches: 0,
        innings: 0,
        runs: 0,
        dismissals: 0,
        ballsFaced: 0,
        notOuts: 0,
        ducks: 0,
        highestScore: 0,
        playerOfTheMatch: 0,
        fastestFiftyBalls: null,
        fastestHundredBalls: null,
        fours: 0,
        sixes: 0,
        fifties: 0,
        hundreds: 0,
        wickets: 0,
        runsConceded: 0,
        ballsBowled: 0,
        bestBowling: null,
        threeWicketHauls: 0,
        fourWicketHauls: 0,
        fiveWicketHauls: 0,
      };
      groups.set(key, stats);
    } else if (!stats.context.logoUrl && context.logoUrl) {
      stats.context.logoUrl = context.logoUrl;
    }

    stats.matches += 1;
    if (entry.isPotm) stats.playerOfTheMatch += 1;
    if (entry.fastestFiftyBalls !== null) {
      stats.fastestFiftyBalls =
        stats.fastestFiftyBalls === null
          ? entry.fastestFiftyBalls
          : Math.min(stats.fastestFiftyBalls, entry.fastestFiftyBalls);
    }
    if (entry.fastestHundredBalls !== null) {
      stats.fastestHundredBalls =
        stats.fastestHundredBalls === null
          ? entry.fastestHundredBalls
          : Math.min(stats.fastestHundredBalls, entry.fastestHundredBalls);
    }

    for (const batting of entry.battingEntries) {
      if (batting.did_not_bat || batting.innings?.super_over) continue;
      const runs = Number(batting.runs) || 0;
      stats.innings += 1;
      stats.runs += runs;
      stats.ballsFaced += Number(batting.balls) || 0;
      stats.fours += Number(batting.fours) || 0;
      stats.sixes += Number(batting.sixes) || 0;
      stats.notOuts += batting.is_not_out ? 1 : 0;
      stats.highestScore = Math.max(stats.highestScore, runs);
      if (!batting.is_not_out) stats.dismissals += 1;
      if (runs === 0 && !batting.is_not_out) stats.ducks += 1;
      if (runs >= 100) stats.hundreds += 1;
      else if (runs >= 50) stats.fifties += 1;
    }

    for (const bowling of entry.bowlingEntries) {
      if (bowling.innings?.super_over) continue;
      const wickets = Number(bowling.wickets) || 0;
      const runsConceded = Number(bowling.runs_conceded) || 0;
      stats.wickets += wickets;
      stats.runsConceded += runsConceded;
      stats.ballsBowled += parseOversToBalls(bowling.overs, bowling.balls_bowled);
      if (
        !stats.bestBowling ||
        wickets > stats.bestBowling.wickets ||
        (wickets === stats.bestBowling.wickets &&
          runsConceded < stats.bestBowling.runsConceded)
      ) {
        stats.bestBowling = { wickets, runsConceded };
      }
      if (wickets === 3) stats.threeWicketHauls += 1;
      else if (wickets === 4) stats.fourWicketHauls += 1;
      else if (wickets >= 5) stats.fiveWicketHauls += 1;
    }
  }

  return [...groups.values()]
    .map(({ context, ...stats }) => ({
      label: context.label,
      shortCode: context.shortCode,
      logoUrl: context.logoUrl,
      matches: stats.matches,
      innings: stats.innings,
      ballsBowled: stats.ballsBowled,
      ballsFaced: stats.ballsFaced,
      notOuts: stats.notOuts,
      ducks: stats.ducks,
      highestScore: stats.highestScore,
      playerOfTheMatch: stats.playerOfTheMatch,
      fastestFiftyBalls: stats.fastestFiftyBalls,
      fastestHundredBalls: stats.fastestHundredBalls,
      bestBowling: stats.bestBowling,
      threeWicketHauls: stats.threeWicketHauls,
      fourWicketHauls: stats.fourWicketHauls,
      fiveWicketHauls: stats.fiveWicketHauls,
      runs: stats.runs,
      fours: stats.fours,
      sixes: stats.sixes,
      fifties: stats.fifties,
      hundreds: stats.hundreds,
      wickets: stats.wickets,
      bowlingStrikeRate: stats.wickets > 0 ? stats.ballsBowled / stats.wickets : 0,
      battingAverage:
        stats.dismissals > 0
          ? stats.runs / stats.dismissals
          : stats.innings > 0
            ? stats.runs
            : 0,
      strikeRate: stats.ballsFaced > 0 ? (stats.runs / stats.ballsFaced) * 100 : 0,
      bowlingAverage: stats.wickets > 0 ? stats.runsConceded / stats.wickets : 0,
      economy:
        stats.ballsBowled > 0 ? stats.runsConceded / (stats.ballsBowled / 6) : 0,
    }))
    .sort((a, b) => b.matches - a.matches || a.label.localeCompare(b.label));
}

function getPlayerMatchResult(entry: PlayerMatchScoreEntry): 'W' | 'L' | null {
  const winner = entry.match.winning_team.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!winner) return null;
  const playerTeam = entry.playerTeamName.trim().toLowerCase().replace(/\s+/g, ' ');
  const opponent = entry.opponentName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (winner === playerTeam) return 'W';
  if (winner === opponent) return 'L';
  return null;
}

function PlayerMatchPerformanceCard({
  entry,
  activeCraft,
}: {
  entry: PlayerMatchScoreEntry;
  activeCraft: 'batting' | 'bowling';
}) {
  const battingEntries = entry.battingEntries.filter(
    (batting) => !batting.did_not_bat && !batting.innings?.super_over
  );
  const bowlingEntries = entry.bowlingEntries.filter(
    (bowling) => !bowling.innings?.super_over
  );
  const result = getPlayerMatchResult(entry);
  const matchSummary =
    activeCraft === 'batting'
      ? battingEntries.length > 0
        ? `${battingEntries.reduce((total, batting) => total + (Number(batting.runs) || 0), 0)} runs · ${battingEntries.reduce((total, batting) => total + (Number(batting.balls) || 0), 0)} balls`
        : entry.battingEntries.some((batting) => batting.did_not_bat)
        ? 'Did not bat'
        : 'No batting data'
      : bowlingEntries.length > 0
      ? `${bowlingEntries.reduce((total, bowling) => total + (Number(bowling.wickets) || 0), 0)}/${bowlingEntries.reduce((total, bowling) => total + (Number(bowling.runs_conceded) || 0), 0)}`
      : 'Did not bowl';

  return (
    <article className="overflow-hidden rounded-2xl bg-white shadow-[inset_0_0_0_1px_#0000000a] dark:bg-[#101012]">
      <div className="flex items-center justify-between gap-3 px-3 py-3">
        <span className="min-w-0">
          <span className="block truncate text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
            vs {entry.opponentName || 'Opponent'}
          </span>
          <span className="mt-0.5 block text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
            {formatDayMonth(entry.match.match_date)} · {entry.match.match_number || 'Match'}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {matchSummary}
          </span>
          {result && (
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                result === 'W'
                  ? 'bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300'
                  : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {result}
            </span>
          )}
        </span>
      </div>

      <div className="space-y-2 border-t border-black/[0.06] px-3 py-2.5 dark:border-white/[0.08]">
        {activeCraft === 'batting' ? (
          battingEntries.length > 0 ? (
            battingEntries.map((batting) => {
              const runs = Number(batting.runs) || 0;
              const balls = Number(batting.balls) || 0;
              const strikeRate =
                Number(batting.strike_rate) ||
                (balls > 0 ? (runs / balls) * 100 : 0);
              return (
                <div
                  key={batting.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]"
                >
                  <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Innings {batting.innings?.innings_number ?? '—'} · {runs}
                    {batting.is_not_out ? '*' : ''}
                  </span>
                  <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                    {balls} balls · {batting.fours} fours · {batting.sixes} sixes · SR{' '}
                    {strikeRate.toFixed(2)}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
              {entry.battingEntries.some((batting) => batting.did_not_bat)
                ? 'Did not bat'
                : 'No batting data'}
            </p>
          )
        ) : bowlingEntries.length > 0 ? (
          bowlingEntries.map((bowling) => {
            const ballsBowled =
              Number(bowling.balls_bowled) || parseOversToBalls(bowling.overs);
            const runsConceded = Number(bowling.runs_conceded) || 0;
            const economy =
              Number(bowling.economy) ||
              (ballsBowled > 0 ? runsConceded / (ballsBowled / 6) : 0);
            return (
              <div
                key={bowling.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]"
              >
                <span className="font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Innings {bowling.innings?.innings_number ?? '—'} · {bowling.wickets}/{runsConceded}
                </span>
                <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                  {bowling.overs} overs · Econ {economy.toFixed(2)}
                </span>
              </div>
            );
          })
        ) : (
          <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">Did not bowl</p>
        )}
      </div>
    </article>
  );
}

function getDismissalLabel(entry: { dismissal_kind: string; dismissal_text: string }): string {
  const raw = entry.dismissal_kind.trim() || entry.dismissal_text.trim();
  if (!raw) return 'Unspecified';
  return raw
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function buildSeriesTitle(baseName: string, season: string, year: string): string {
  const cleanName = baseName.trim() || 'Matches';
  const cleanSeason = season.trim();
  if (cleanSeason) {
    if (cleanName.toLowerCase().includes(cleanSeason.toLowerCase())) return cleanName;
    if (year !== 'Unknown' && cleanName.includes(year)) return cleanName;
    return `${cleanName} ${cleanSeason}`;
  }
  if (year !== 'Unknown' && !cleanName.includes(year)) {
    return `${cleanName} ${year}`;
  }
  return cleanName;
}

function getSeriesBadgeMeta(shortCode: string | null | undefined, title: string) {
  const label = (shortCode || '').trim().toUpperCase() ||
    title
      .replace(/\b\d{4}(?:-\d{2,4})?\b/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 3)
      .toUpperCase() ||
    'CR';
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  const theme = SERIES_BADGE_THEMES[Math.abs(hash) % SERIES_BADGE_THEMES.length];
  return { label: label.slice(0, 4), theme };
}

function findLeagueLogoUrl(
  leagues: League[],
  shortCode: string | null | undefined,
  baseName: string,
  title: string,
  badgeLabel: string
): string | null {
  const leaguesWithLogo = leagues
    .map((league) => ({ league, logo: sanitizeUrl(league.logo_url) }))
    .filter((item): item is { league: League; logo: string } => Boolean(item.logo));

  if (leaguesWithLogo.length === 0) return null;

  const stripYear = (s: string) =>
    s.replace(/\b\d{4}(?:-\d{2,4})?\b/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

  const cleanCode = stripYear(shortCode || '');
  const cleanBase = stripYear(baseName);
  const cleanTitle = stripYear(title);
  const cleanBadge = badgeLabel.trim().toLowerCase();

  // 1. Exact code match
  for (const { league, logo } of leaguesWithLogo) {
    const code = league.code.trim().toLowerCase();
    if (!code) continue;
    if ((cleanCode && code === cleanCode) || (cleanBadge && code === cleanBadge)) {
      return logo;
    }
  }

  // 2. Exact name match
  for (const { league, logo } of leaguesWithLogo) {
    const name = stripYear(league.name);
    if (!name) continue;
    if (name === cleanBase || name === cleanTitle) {
      return logo;
    }
  }

  // 3. Name contains / word-boundary code match
  for (const { league, logo } of leaguesWithLogo) {
    const name = stripYear(league.name);
    const code = league.code.trim().toLowerCase();
    if (name.length >= 3 && (cleanBase.includes(name) || cleanTitle.includes(name))) {
      return logo;
    }
    if (code.length >= 2) {
      const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(shortCode || '') || re.test(title)) {
        return logo;
      }
    }
  }

  return null;
}

interface SeriesMatchGroup {
  key: string;
  title: string;
  year: string;
  leagueKey: string;
  dateSpan: string;
  teamPlayedFor: string;
  logoUrl: string | null;
  badgeLabel: string;
  badgeTheme: string;
  latestDate: string;
  matches: PlayerMatchScoreEntry[];
  runs: number;
  batInns: number;
  batAvg: string;
  strikeRate: string;
  wickets: number;
  ballsBowled: number;
  overs: string;
  economy: string;
  bowlAvg: string;
  showBowlingSummary: boolean;
}

interface MatchContextBreakdown {
  label: string;
  matches: number;
  innings: number;
  runs: number;
  dismissals: number;
  ballsFaced: number;
  wickets: number;
  runsConceded: number;
  ballsBowled: number;
  battingAverage: number;
  strikeRate: number;
  bowlingAverage: number;
  economy: number;
}

interface LeagueCareerGroup {
  key: string;
  label: string;
  shortCode: string;
  logoUrl: string | null;
  matches: number;
  innings: number;
  bowlingInnings: number;
  runs: number;
  notOuts: number;
  ducks: number;
  thirties: number;
  highest: string;
  avg: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  wickets: number;
  threeWickets: number;
  fiveWickets: number;
  ballsBowled: number;
  runsConceded: number;
  bestBowling: string;
  economy: number;
  bowlingAvg: number;
  bowlingStrikeRate: number;
  hasBowling: boolean;
}

interface CareerFormatRow {
  key: string;
  label: string;
  matches: number;
  battingInnings: number;
  runs: number;
  notOuts: number;
  ducks: number | null;
  thirties: number | null;
  fours: number;
  sixes: number;
  hundreds: number;
  fifties: number;
  highest: string;
  strikeRate: number;
  battingAvg: number;
  bowlingInnings: number;
  wickets: number;
  economy: number;
  bowlingAvg: number;
  bestBowling: string;
  threeWickets: number;
  fiveWickets: number;
  bowlingStrikeRate: number;
}

function hasCareerBowlingStats(row: CareerFormatRow): boolean {
  return (
    row.bowlingInnings > 0 ||
    row.wickets > 0 ||
    row.economy > 0 ||
    row.bowlingAvg > 0 ||
    row.bowlingStrikeRate > 0 ||
    row.threeWickets > 0 ||
    row.fiveWickets > 0 ||
    !['', '0/0', '-'].includes(row.bestBowling.trim())
  );
}

function MatchContextBreakdownTable({
  title,
  rows,
}: {
  title: string;
  rows: MatchContextBreakdown[];
}) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No match data available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.08] text-[#6E6E73] dark:text-[#A1A1AA]">
                {['Opponent / Venue', 'Mat', 'Runs', 'Avg', 'SR', 'Wkts', 'Bowl Avg', 'Econ'].map(
                  (label) => (
                    <th key={label} className="px-2 py-2 text-right first:text-left font-medium">
                      {label}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-black/[0.05] dark:border-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA]"
                >
                  <td className="px-2 py-2 font-medium">{row.label}</td>
                  <td className="px-2 py-2 text-right">{row.matches}</td>
                  <td className="px-2 py-2 text-right">{row.runs}</td>
                  <td className="px-2 py-2 text-right">
                    {row.innings > 0 ? row.battingAverage.toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">
                    {row.ballsFaced > 0 ? row.strikeRate.toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">{row.wickets}</td>
                  <td className="px-2 py-2 text-right">
                    {row.wickets > 0 ? row.bowlingAverage.toFixed(2) : '—'}
                  </td>
                  <td className="px-2 py-2 text-right">
                    {row.ballsBowled > 0 ? row.economy.toFixed(2) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MatchCategoryCountTable({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No dismissal data available.</p>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 py-1.5 text-xs text-[#1D1D1F] dark:text-[#E5E5EA]"
            >
              <span>{row.label}</span>
              <span className="font-semibold">{row.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AnalyticsMetricGroup({
  title,
  metrics,
}: {
  title: string;
  metrics: { label: string; value: string }[];
}) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-black/[0.06] dark:bg-white/[0.08]">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="min-w-0 px-2.5 py-2 bg-white dark:bg-[#1A1C1B]"
          >
            <dt className="text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">{metric.label}</dt>
            <dd className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PerformanceSplitTable({
  title,
  rows,
}: {
  title: string;
  rows: PlayerMatchAnalyticsSplit[];
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-[#1D1D1F] dark:text-white">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">No match-log data available.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-black/[0.08] dark:border-white/[0.08] text-[#6E6E73] dark:text-[#A1A1AA]">
                {['Split', 'Mat', 'Runs', 'Avg', 'SR', 'HS', 'Wkts', 'Bowl Avg', 'Econ', 'BBI'].map(
                  (label) => (
                    <th key={label} className="px-2 py-2 text-right first:text-left font-medium">
                      {label}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-black/[0.05] dark:border-white/[0.06] text-[#1D1D1F] dark:text-[#E5E5EA]"
                >
                  <td className="px-2 py-2 font-medium">{row.label}</td>
                  <td className="px-2 py-2 text-right">{row.matches}</td>
                  <td className="px-2 py-2 text-right">{row.runs}</td>
                  <td className="px-2 py-2 text-right">{row.battingAverage?.toFixed(2) ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{row.strikeRate?.toFixed(2) ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{row.highestScore ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{row.wickets}</td>
                  <td className="px-2 py-2 text-right">
                    {row.bowlingAverage?.toFixed(2) ?? '—'}
                  </td>
                  <td className="px-2 py-2 text-right">{row.economy?.toFixed(2) ?? '—'}</td>
                  <td className="px-2 py-2 text-right">{row.bestBowling ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [activePageTab, setActivePageTab] = useState<
    'overview' | 'matches' | 'performance' | 'info'
  >('overview');
  const { data: player, isLoading, isError, error } = usePlayerById(id);
  const {
    data: matchScores = [],
    isLoading: isMatchScoresLoading,
    isError: isMatchScoresError,
  } = usePlayerMatchScores(id);
  const { data: battingDeliveryStats = new Map(), isLoading: isBattingDeliveryStatsLoading } =
    usePlayerBattingDeliveryStats(id);
  const { data: bowlingDeliveryStats = new Map(), isLoading: isBowlingDeliveryStatsLoading } =
    usePlayerBowlingDeliveryStats(id);
  const playerMatchIds = matchScores.map((entry) => entry.match.id);
  const { data: playerMatchInnings = [], isLoading: isPlayerMatchInningsLoading } =
    usePlayerMatchInnings(playerMatchIds);
  const { data: leagues = [] } = useLeagues();
  const [selectedFormat, setSelectedFormat] = useState<CricketFormat>('T20');
  const [selectedCareerStatsKey, setSelectedCareerStatsKey] = useState<string | null>(null);
  const [isBiographyExpanded, setIsBiographyExpanded] = useState(false);
  const [tournamentTabs, setTournamentTabs] = useState<Record<string, 'batting' | 'bowling'>>({});
  const [seriesCraftSelection, setSeriesCraftSelection] = useState<'batting' | 'bowling' | null>(
    null
  );
  const [seriesMatchIndexes, setSeriesMatchIndexes] = useState<Record<string, number>>({});
  const [failedPlayerImageUrl, setFailedPlayerImageUrl] = useState<string | null>(null);
  const [matchLeagueFilter, setMatchLeagueFilter] = useState('all');
  const [matchSeasonFilter, setMatchSeasonFilter] = useState('all');
  const [matchOpponentFilter, setMatchOpponentFilter] = useState('all');
  const [matchVenueFilter, setMatchVenueFilter] = useState('all');
  const [matchScoresLeagueTab, setMatchScoresLeagueTab] = useState('all');

  const availableFormats = useMemo(() => {
    const base = player ? getAvailablePlayerFormats(player) : [];
    const set = new Set<CricketFormat>(base);
    for (const ms of matchScores) {
      if (ms.match.format) set.add(ms.match.format);
    }
    return set.size > 0 ? [...set] : base;
  }, [player, matchScores]);

  useEffect(() => {
    if (player && availableFormats.length > 0 && !availableFormats.includes(selectedFormat)) {
      setSelectedFormat(availableFormats[0]);
    }
  }, [player?.id, availableFormats.join(',')]);

  const activeFormat = availableFormats.includes(selectedFormat)
    ? selectedFormat
    : availableFormats[0] ?? 'T20';

  const formatMatchScores = useMemo(
    () => matchScores.filter((entry) => entry.match.format === activeFormat),
    [matchScores, activeFormat]
  );
  const formatDeliveryStats = useMemo(() => {
    let ballsFaced = 0;
    let dotBalls = 0;
    let nonBoundaryScoringBalls = 0;
    const expectedEntries = formatMatchScores.filter((entry) =>
        entry.battingEntries.some(
          (batting) => !batting.did_not_bat && !batting.innings?.super_over
        )
      );
    for (const entry of expectedEntries) {
      const stats = battingDeliveryStats.get(entry.match.id);
      if (!stats) continue;
      ballsFaced += stats.ballsFaced;
      dotBalls += stats.dotBalls;
      nonBoundaryScoringBalls += stats.nonBoundaryScoringBalls;
    }
    return {
      ballsFaced,
      dotBalls,
      nonBoundaryScoringBalls,
      hasDeliveryData:
        expectedEntries.length > 0 &&
        expectedEntries.every((entry) => battingDeliveryStats.has(entry.match.id)),
    };
  }, [battingDeliveryStats, formatMatchScores]);
  const formatBattingEntries = useMemo(
    () =>
      formatMatchScores.flatMap((entry) =>
        entry.battingEntries.filter(
          (batting) => !batting.did_not_bat && !batting.innings?.super_over
        )
      ),
    [formatMatchScores]
  );
  const formatBowlingSummary = useMemo(() => {
    const bowling = formatMatchScores.flatMap((entry) =>
      entry.bowlingEntries.filter((row) => !row.innings?.super_over)
    );
    return {
      wickets: bowling.reduce((total, row) => total + (Number(row.wickets) || 0), 0),
      balls: bowling.reduce(
        (total, row) => total + parseOversToBalls(row.overs, row.balls_bowled),
        0
      ),
    };
  }, [formatMatchScores]);
  const battingPhaseDefinitions =
    activeFormat === 'T10'
      ? [
          { key: 'powerplay', label: 'Powerplay', overs: '1–3', firstOver: 0, lastOver: 2 },
          { key: 'middle', label: 'Middle Overs', overs: '4–7', firstOver: 3, lastOver: 6 },
          { key: 'death', label: 'Death Overs', overs: '8–10', firstOver: 7, lastOver: 9 },
        ]
      : activeFormat === 'ODI'
        ? [
            { key: 'powerplay', label: 'Powerplay', overs: '1–10', firstOver: 0, lastOver: 9 },
            { key: 'middle', label: 'Middle Overs', overs: '11–40', firstOver: 10, lastOver: 39 },
            { key: 'death', label: 'Death Overs', overs: '41–50', firstOver: 40, lastOver: 49 },
          ]
        : activeFormat === 'T20' || activeFormat === 'T20I'
          ? [
              { key: 'powerplay', label: 'Powerplay', overs: '1–6', firstOver: 0, lastOver: 5 },
              { key: 'middle', label: 'Middle Overs', overs: '7–15', firstOver: 6, lastOver: 14 },
              { key: 'death', label: 'Death Overs', overs: '16–20', firstOver: 15, lastOver: 19 },
            ]
          : [];
  const formatPhaseStats = useMemo(() => {
    const totals = new Map<string, PlayerBattingPhaseStats>();
    for (const phase of battingPhaseDefinitions) {
      totals.set(phase.key, {
        runs: 0,
        ballsFaced: 0,
        dotBalls: 0,
        fours: 0,
        sixes: 0,
        dismissals: 0,
      });
    }
    const expectedEntries = formatMatchScores.filter((entry) =>
      entry.battingEntries.some(
        (batting) => !batting.did_not_bat && !batting.innings?.super_over
      )
    );
    const hasDeliveryData =
      expectedEntries.length > 0 &&
      expectedEntries.every((entry) => battingDeliveryStats.has(entry.match.id));
    for (const entry of expectedEntries) {
      const matchStats = battingDeliveryStats.get(entry.match.id);
      if (!matchStats) continue;
      for (const phase of battingPhaseDefinitions) {
        const total = totals.get(phase.key);
        if (!total) continue;
        for (let over = phase.firstOver; over <= phase.lastOver; over += 1) {
          const overStats = matchStats.overs[over];
          if (!overStats) continue;
          total.runs += overStats.runs;
          total.ballsFaced += overStats.ballsFaced;
          total.dotBalls += overStats.dotBalls;
          total.fours += overStats.fours;
          total.sixes += overStats.sixes;
          total.dismissals += overStats.dismissals;
        }
      }
    }
    return {
      hasDeliveryData,
      phases: battingPhaseDefinitions.map((phase) => ({
        ...phase,
        stats: totals.get(phase.key)!,
      })),
    };
  }, [battingDeliveryStats, battingPhaseDefinitions, formatMatchScores]);
  const formatBowlingPhaseStats = useMemo(() => {
    const totals = new Map<string, PlayerBowlingPhaseStats>();
    for (const phase of battingPhaseDefinitions) {
      totals.set(phase.key, {
        ballsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        dotBalls: 0,
        fours: 0,
        sixes: 0,
        wides: 0,
        noBalls: 0,
      });
    }
    const expectedEntries = formatMatchScores.filter((entry) =>
      entry.bowlingEntries.some((bowling) => !bowling.innings?.super_over)
    );
    const hasDeliveryData =
      expectedEntries.length > 0 &&
      expectedEntries.every((entry) => bowlingDeliveryStats.has(entry.match.id));
    for (const entry of expectedEntries) {
      const matchStats = bowlingDeliveryStats.get(entry.match.id);
      if (!matchStats) continue;
      for (const phase of battingPhaseDefinitions) {
        const total = totals.get(phase.key);
        if (!total) continue;
        for (let over = phase.firstOver; over <= phase.lastOver; over += 1) {
          const overStats = matchStats.overs[over];
          if (!overStats) continue;
          total.ballsBowled += overStats.ballsBowled;
          total.runsConceded += overStats.runsConceded;
          total.wickets += overStats.wickets;
          total.dotBalls += overStats.dotBalls;
          total.fours += overStats.fours;
          total.sixes += overStats.sixes;
          total.wides += overStats.wides;
          total.noBalls += overStats.noBalls;
        }
      }
    }
    return {
      hasDeliveryData,
      phases: battingPhaseDefinitions.map((phase) => ({
        ...phase,
        stats: totals.get(phase.key)!,
      })),
    };
  }, [battingPhaseDefinitions, bowlingDeliveryStats, formatMatchScores]);
  const matchSituationStats = useMemo(() => {
    const inningsByMatch = new Map<string, typeof playerMatchInnings>();
    for (const innings of playerMatchInnings) {
      const list = inningsByMatch.get(innings.match_id) ?? [];
      list.push(innings);
      inningsByMatch.set(innings.match_id, list);
    }
    const chase = { runs: 0, balls: 0, dismissals: 0 };
    const successfulChase = { runs: 0, dismissals: 0 };
    const failedChase = { runs: 0, dismissals: 0 };
    const highTarget = { runs: 0, dismissals: 0 };
    const lowTarget = { runs: 0, dismissals: 0 };
    const outcomeRuns = { wins: 0, losses: 0 };
    const outcomeWickets = { wins: 0, losses: 0 };
    let firstInningsRuns = 0;
    let secondInningsRuns = 0;
    let defendedRunsConceded = 0;
    let defendedBallsBowled = 0;
    const targetBands =
      activeFormat === 'ODI'
        ? { high: 300, low: 220 }
        : activeFormat === 'T10'
          ? { high: 100, low: 75 }
          : activeFormat === 'TEST'
            ? { high: 300, low: 200 }
            : { high: 180, low: 140 };

    const sumBatting = (rows: PlayerMatchScoreEntry['battingEntries']) => ({
      runs: rows.reduce((total, row) => total + (Number(row.runs) || 0), 0),
      balls: rows.reduce((total, row) => total + (Number(row.balls) || 0), 0),
      dismissals: rows.filter((row) => !row.is_not_out).length,
    });
    const average = (runs: number, dismissals: number) =>
      dismissals > 0 ? (runs / dismissals).toFixed(2) : runs > 0 ? runs.toFixed(2) : '—';

    for (const entry of formatMatchScores) {
      const batting = entry.battingEntries.filter(
        (row) => !row.did_not_bat && !row.innings?.super_over
      );
      const firstInnings = batting.filter((row) => row.innings?.innings_number === 1);
      const secondInnings = batting.filter((row) => row.innings?.innings_number === 2);
      const first = sumBatting(firstInnings);
      const second = sumBatting(secondInnings);
      const result = getPlayerMatchResult(entry);
      firstInningsRuns += first.runs;
      secondInningsRuns += second.runs;
      chase.runs += second.runs;
      chase.balls += second.balls;
      chase.dismissals += second.dismissals;

      if (secondInnings.length > 0 && result === 'W') {
        successfulChase.runs += second.runs;
        successfulChase.dismissals += second.dismissals;
      } else if (secondInnings.length > 0 && result === 'L') {
        failedChase.runs += second.runs;
        failedChase.dismissals += second.dismissals;
      }

      const matchInnings = (inningsByMatch.get(entry.match.id) ?? [])
        .filter((innings) => !innings.super_over)
        .sort((a, b) => a.innings_number - b.innings_number);
      const firstTeamInnings = matchInnings[0];
      const target = firstTeamInnings ? Number(firstTeamInnings.total_runs) + 1 : null;
      if (secondInnings.length > 0 && target !== null) {
        if (target >= targetBands.high) {
          highTarget.runs += second.runs;
          highTarget.dismissals += second.dismissals;
        } else if (target <= targetBands.low) {
          lowTarget.runs += second.runs;
          lowTarget.dismissals += second.dismissals;
        }
      }

      if (result === 'W') {
        outcomeRuns.wins += batting.reduce((total, row) => total + (Number(row.runs) || 0), 0);
        outcomeWickets.wins += entry.bowlingEntries.reduce(
          (total, row) => total + (row.innings?.super_over ? 0 : Number(row.wickets) || 0),
          0
        );
        const playerBattedFirst = normalizeTeamLookupName(entry.playerTeamName) ===
          normalizeTeamLookupName(firstTeamInnings?.batting_team_name);
        const secondTeamInnings = matchInnings[1];
        if (firstTeamInnings && secondTeamInnings && playerBattedFirst) {
          for (const bowling of entry.bowlingEntries) {
            if (bowling.innings_id !== secondTeamInnings.id) continue;
            defendedRunsConceded += Number(bowling.runs_conceded) || 0;
            defendedBallsBowled += parseOversToBalls(bowling.overs, bowling.balls_bowled);
          }
        }
      } else if (result === 'L') {
        outcomeRuns.losses += batting.reduce((total, row) => total + (Number(row.runs) || 0), 0);
        outcomeWickets.losses += entry.bowlingEntries.reduce(
          (total, row) => total + (row.innings?.super_over ? 0 : Number(row.wickets) || 0),
          0
        );
      }
    }

    const phaseAverage = (key: string) => {
      const phase = formatPhaseStats.phases.find((item) => item.key === key)?.stats;
      return formatPhaseStats.hasDeliveryData && phase
        ? average(phase.runs, phase.dismissals)
        : '—';
    };
    return {
      targetBands,
      values: [
        ['First Innings Runs', String(firstInningsRuns)],
        ['Second Innings Runs', String(secondInningsRuns)],
        ['Successful Chase Average', average(successfulChase.runs, successfulChase.dismissals)],
        ['Failed Chase Average', average(failedChase.runs, failedChase.dismissals)],
        ['Chase Strike Rate', chase.balls > 0 ? ((chase.runs / chase.balls) * 100).toFixed(2) : '—'],
        ['Powerplay Average', phaseAverage('powerplay')],
        ['Middle Overs Average', phaseAverage('middle')],
        ['Death Overs Average', phaseAverage('death')],
        [`High Target Performance (≥${targetBands.high})`, average(highTarget.runs, highTarget.dismissals)],
        [`Low Target Performance (≤${targetBands.low})`, average(lowTarget.runs, lowTarget.dismissals)],
        [
          'Defended Match Economy',
          defendedBallsBowled > 0
            ? (defendedRunsConceded / (defendedBallsBowled / 6)).toFixed(2)
            : '—',
        ],
        ['Winning Match Runs', String(outcomeRuns.wins)],
        ['Losing Match Runs', String(outcomeRuns.losses)],
        ['Winning Match Wickets', String(outcomeWickets.wins)],
        ['Losing Match Wickets', String(outcomeWickets.losses)],
      ] as Array<[string, string]>,
    };
  }, [activeFormat, formatMatchScores, formatPhaseStats.phases, playerMatchInnings]);
  const recentFormStats = useMemo(() => {
    const summarize = (limit: number) => {
      const entries = formatMatchScores.slice(0, limit);
      const batting = entries.flatMap((entry) =>
        entry.battingEntries.filter(
          (row) => !row.did_not_bat && !row.innings?.super_over
        )
      );
      const bowling = entries.flatMap((entry) =>
        entry.bowlingEntries.filter((row) => !row.innings?.super_over)
      );
      const runs = batting.reduce((total, row) => total + (Number(row.runs) || 0), 0);
      const ballsFaced = batting.reduce((total, row) => total + (Number(row.balls) || 0), 0);
      const dismissals = batting.filter((row) => !row.is_not_out).length;
      const wickets = bowling.reduce((total, row) => total + (Number(row.wickets) || 0), 0);
      const runsConceded = bowling.reduce(
        (total, row) => total + (Number(row.runs_conceded) || 0),
        0
      );
      const ballsBowled = bowling.reduce(
        (total, row) => total + parseOversToBalls(row.overs, row.balls_bowled),
        0
      );
      const highest = batting.reduce<{ runs: number; notOut: boolean } | null>(
        (best, row) => {
          const score = Number(row.runs) || 0;
          return !best || score > best.runs || (score === best.runs && row.is_not_out)
            ? { runs: score, notOut: row.is_not_out }
            : best;
        },
        null
      );
      const bestBowling = bowling.reduce<{ wickets: number; runs: number } | null>(
        (best, row) => {
          const figure = { wickets: Number(row.wickets) || 0, runs: Number(row.runs_conceded) || 0 };
          return !best || figure.wickets > best.wickets ||
            (figure.wickets === best.wickets && figure.runs < best.runs)
            ? figure
            : best;
        },
        null
      );
      const average = dismissals > 0 ? runs / dismissals : batting.length > 0 ? runs : null;
      const values: Record<string, string> = {
        Runs: String(runs),
        Average: average === null ? '—' : average.toFixed(2),
        'Strike Rate': ballsFaced > 0 ? ((runs / ballsFaced) * 100).toFixed(2) : '—',
        'Highest Score': highest ? `${highest.runs}${highest.notOut ? '*' : ''}` : '—',
        '50s': String(batting.filter((row) => Number(row.runs) >= 50 && Number(row.runs) < 100).length),
        Wickets: String(wickets),
        Economy: ballsBowled > 0 ? (runsConceded / (ballsBowled / 6)).toFixed(2) : '—',
        'Bowling Average': wickets > 0 ? (runsConceded / wickets).toFixed(2) : '—',
        'Bowling Strike Rate': wickets > 0 ? (ballsBowled / wickets).toFixed(2) : '—',
        'Best Bowling': bestBowling ? `${bestBowling.wickets}/${bestBowling.runs}` : '—',
        'Match Rating': '—',
      };
      return values;
    };
    return {
      last5: summarize(5),
      last10: summarize(10),
      last20: summarize(20),
    };
  }, [formatMatchScores]);

  const matchFilterOptions = useMemo(() => {
    const competitions = new Map<string, string>();
    const seasons = new Set<string>();
    const opponents = new Map<string, string>();
    const venues = new Map<string, string>();

    for (const entry of matchScores) {
      const competition = getMatchCompetitionFilter(entry.match);
      competitions.set(competition.value, competition.label);
      seasons.add(getMatchSeasonLabel(entry.match));
      const opponent = entry.opponentName.trim();
      if (opponent) opponents.set(opponent.toLowerCase(), opponent);
      const venue = entry.match.venue.trim();
      if (venue) venues.set(venue.toLowerCase(), venue);
    }

    const sortOptions = (options: Map<string, string>) =>
      [...options.entries()]
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));

    return {
      competitions: sortOptions(competitions),
      seasons: [...seasons].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })),
      opponents: sortOptions(opponents),
      venues: sortOptions(venues),
    };
  }, [matchScores]);

  const filteredFormatMatchScores = useMemo(
    () =>
      formatMatchScores.filter((entry) => {
        const competition = getMatchCompetitionFilter(entry.match);
        const season = getMatchSeasonLabel(entry.match);
        const opponent = entry.opponentName.trim().toLowerCase();
        const venue = entry.match.venue.trim().toLowerCase();
        return (
          (matchLeagueFilter === 'all' || competition.value === matchLeagueFilter) &&
          (matchSeasonFilter === 'all' || season === matchSeasonFilter) &&
          (matchOpponentFilter === 'all' || opponent === matchOpponentFilter) &&
          (matchVenueFilter === 'all' || venue === matchVenueFilter)
        );
      }),
    [
      formatMatchScores,
      matchLeagueFilter,
      matchOpponentFilter,
      matchSeasonFilter,
      matchVenueFilter,
    ]
  );
  const matchAnalytics = useMemo(
    () => calculatePlayerMatchAnalytics(filteredFormatMatchScores),
    [filteredFormatMatchScores]
  );

  const groupedMatchScores = useMemo<SeriesMatchGroup[]>(() => {
    const map = new Map<string, PlayerMatchScoreEntry[]>();

    for (const entry of formatMatchScores) {
      const m = entry.match;
      const leagueInfo = getMatchLeagueInfo(m);
      const baseName = getDisplayCompetitionName(
        m.tournament?.name?.trim() ||
        m.series_name?.trim() ||
        m.tournament?.short_code?.trim() ||
        `${getMatchDisplayFormat(m)} Matches`
      );
      const season = (m.tournament?.season || m.season || '').trim();
      const year = getMatchYear(m);
      const seasonKey = season || year;
      const key = `${leagueInfo.key}::${baseName.toLowerCase()}::${seasonKey.toLowerCase()}`;
      const list = map.get(key);
      if (list) {
        list.push(entry);
      } else {
        map.set(key, [entry]);
      }
    }

    const groups: SeriesMatchGroup[] = [];
    for (const [key, list] of map.entries()) {
      const sorted = [...list].sort((a, b) =>
        (b.match.match_date || '').localeCompare(a.match.match_date || '')
      );
      const sample = sorted[0].match;
      const baseName = getDisplayCompetitionName(
        sample.tournament?.name?.trim() ||
        sample.series_name?.trim() ||
        sample.tournament?.short_code?.trim() ||
        `${getMatchDisplayFormat(sample)} Matches`
      );
      const season = (sample.tournament?.season || sample.season || '').trim();
      const year = getMatchYear(sample);
      const title = buildSeriesTitle(baseName, season, year);
      const badge = getSeriesBadgeMeta(sample.tournament?.short_code, title);
      const logoUrl = findLeagueLogoUrl(
        leagues,
        sample.tournament?.short_code,
        baseName,
        title,
        badge.label
      );

      const dated = sorted
        .map((e) => e.match.match_date)
        .filter((d): d is string => Boolean(d))
        .sort();
      const minDate = dated[0] ?? '';
      const maxDate = dated[dated.length - 1] ?? '';
      const dateSpan =
        minDate && maxDate
          ? minDate === maxDate
            ? formatMonthDay(minDate)
            : `${formatMonthDay(minDate)} - ${formatMonthDay(maxDate)}`
          : '';

      const teamCounts = new Map<string, number>();
      for (const e of sorted) {
        const code = toShortTeamCode(e.playerTeamName);
        if (code && code !== 'TBD') {
          teamCounts.set(code, (teamCounts.get(code) ?? 0) + 1);
        }
      }
      const teamPlayedFor =
        [...teamCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';

      let runs = 0;
      let ballsFaced = 0;
      let batInns = 0;
      let dismissals = 0;
      let wickets = 0;
      let runsConceded = 0;
      let ballsBowled = 0;

      for (const e of sorted) {
        for (const b of e.battingEntries) {
          if (b.did_not_bat) continue;
          batInns += 1;
          runs += Number(b.runs) || 0;
          ballsFaced += Number(b.balls) || 0;
          if (!b.is_not_out) dismissals += 1;
        }
        for (const bw of e.bowlingEntries) {
          wickets += Number(bw.wickets) || 0;
          runsConceded += Number(bw.runs_conceded) || 0;
          ballsBowled += parseOversToBalls(bw.overs, bw.balls_bowled);
        }
      }

      const batAvg =
        dismissals > 0 ? (runs / dismissals).toFixed(2) : batInns > 0 ? runs.toFixed(2) : '0.00';
      const strikeRate = ballsFaced > 0 ? ((runs / ballsFaced) * 100).toFixed(2) : '0.00';
      const overs = formatBallsAsOvers(ballsBowled);
      const economy = ballsBowled > 0 ? (runsConceded / (ballsBowled / 6)).toFixed(2) : '0.00';
      const bowlAvg = wickets > 0 ? (runsConceded / wickets).toFixed(2) : '0.00';

      const showBowlingSummary =
        player?.role === 'BOWL' &&
        batInns <= 1 &&
        runs < 10 &&
        (wickets > 0 || ballsBowled > 0);

      const leagueInfo = getMatchLeagueInfo(sample);

      groups.push({
        key,
        title,
        year,
        leagueKey: leagueInfo.key,
        dateSpan,
        teamPlayedFor,
        logoUrl,
        badgeLabel: badge.label,
        badgeTheme: badge.theme,
        latestDate: maxDate,
        matches: sorted,
        runs,
        batInns,
        batAvg,
        strikeRate,
        wickets,
        ballsBowled,
        overs,
        economy,
        bowlAvg,
        showBowlingSummary,
      });
    }

    return groups.sort((a, b) => b.latestDate.localeCompare(a.latestDate));
  }, [formatMatchScores, leagues, player?.role]);

  const matchScoresLeagueTabs = useMemo(() => {
    const tabs = new Map<string, string>();
    for (const group of groupedMatchScores) {
      const sampleMatch = group.matches[0]?.match;
      if (sampleMatch) {
        const leagueInfo = getMatchLeagueInfo(sampleMatch);
        tabs.set(group.leagueKey, leagueInfo.shortCode);
      }
    }
    return [...tabs.entries()]
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [groupedMatchScores]);
  const activeMatchScoresLeagueTab = matchScoresLeagueTabs.some(
    (tab) => tab.key === matchScoresLeagueTab
  )
    ? matchScoresLeagueTab
    : 'all';
  const filteredMatchScoreGroups = groupedMatchScores.filter(
    (group) =>
      activeMatchScoresLeagueTab === 'all' || group.leagueKey === activeMatchScoresLeagueTab
  );
  const activeSeriesCraft =
    seriesCraftSelection ?? (filteredMatchScoreGroups[0]?.showBowlingSummary ? 'bowling' : 'batting');

  const careerContextBreakdowns = useMemo(
    () => ({
      opponents: buildMatchContextBreakdowns(
        filteredFormatMatchScores,
        (entry) => entry.opponentName
      ),
      venues: buildMatchContextBreakdowns(
        filteredFormatMatchScores,
        (entry) => entry.match.venue
      ),
    }),
    [filteredFormatMatchScores]
  );
  const teamPerformanceGroups = useMemo(
    () =>
      buildPlayerPerformanceGroups(filteredFormatMatchScores, (entry) => {
        const label = entry.playerTeamName.trim() || 'Unknown';
        return {
          key: normalizeTeamLookupName(label),
          label,
          shortCode: toShortTeamCode(label),
          logoUrl: findPlayerTeamLogo(entry.match, label),
        };
      }),
    [filteredFormatMatchScores]
  );
  const leaguePerformanceGroups = useMemo(
    () =>
      buildPlayerPerformanceGroups(filteredFormatMatchScores, (entry) => {
        const leagueInfo = getMatchLeagueInfo(entry.match);
        return {
          key: leagueInfo.key,
          label: leagueInfo.label,
          shortCode: leagueInfo.shortCode,
          logoUrl: findLeagueLogoUrl(
            leagues,
            leagueInfo.code ?? leagueInfo.shortCode,
            leagueInfo.label,
            leagueInfo.label,
            leagueInfo.shortCode
          ),
        };
      }),
    [filteredFormatMatchScores, leagues]
  );

  const dismissalBreakdowns = useMemo(() => {
    const battingKinds = new Map<string, number>();
    const bowlingKinds = new Map<string, number>();
    const batterHands = new Map<string, number>();

    for (const entry of filteredFormatMatchScores) {
      for (const batting of entry.battingEntries) {
        if (batting.did_not_bat || batting.is_not_out || batting.innings?.super_over) continue;
        const label = getDismissalLabel(batting);
        battingKinds.set(label, (battingKinds.get(label) ?? 0) + 1);
      }

      for (const wicket of entry.bowlingWicketEntries) {
        if (wicket.innings?.super_over) continue;
        const label = getDismissalLabel(wicket);
        bowlingKinds.set(label, (bowlingKinds.get(label) ?? 0) + 1);
        const style = wicket.battingStyle?.toLowerCase() ?? '';
        const hand = style.includes('left')
          ? 'Left-hand batter'
          : style.includes('right')
          ? 'Right-hand batter'
          : '';
        if (hand) batterHands.set(hand, (batterHands.get(hand) ?? 0) + 1);
      }
    }

    const toRows = (counts: Map<string, number>) =>
      [...counts.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    return {
      batting: toRows(battingKinds),
      bowling: toRows(bowlingKinds),
      batterHands: toRows(batterHands),
    };
  }, [filteredFormatMatchScores]);

  const leagueCareerGroups = useMemo<LeagueCareerGroup[]>(() => {
    const map = new Map<
      string,
      {
        label: string;
        shortCode: string;
        entries: PlayerMatchScoreEntry[];
      }
    >();

    for (const entry of formatMatchScores) {
      const info = getMatchLeagueInfo(entry.match);
      const existing = map.get(info.key);
      if (existing) {
        existing.entries.push(entry);
      } else {
        map.set(info.key, {
          label: info.label,
          shortCode: info.shortCode,
          entries: [entry],
        });
      }
    }

    const result: LeagueCareerGroup[] = [];
    for (const [key, group] of map.entries()) {
      const uniqueMatchIds = new Set<string>();
      let innings = 0;
      let bowlingInnings = 0;
      let notOuts = 0;
      let ducks = 0;
      let thirties = 0;
      let runs = 0;
      let ballsFaced = 0;
      let fours = 0;
      let sixes = 0;
      let fifties = 0;
      let hundreds = 0;
      let highestRuns = -1;
      let highestNotOut = false;

      let wickets = 0;
      let threeWickets = 0;
      let fiveWickets = 0;
      let runsConceded = 0;
      let ballsBowled = 0;
      let bestWickets = -1;
      let bestRuns = Number.POSITIVE_INFINITY;

      for (const entry of group.entries) {
        uniqueMatchIds.add(entry.match.id);

        for (const b of entry.battingEntries) {
          if (b.did_not_bat || b.innings?.super_over) continue;
          const r = Number(b.runs) || 0;
          innings += 1;
          runs += r;
          ballsFaced += Number(b.balls) || 0;
          fours += Number(b.fours) || 0;
          sixes += Number(b.sixes) || 0;
          if (b.is_not_out) notOuts += 1;
          else if (r === 0) ducks += 1;
          if (r >= 100) hundreds += 1;
          else if (r >= 50) fifties += 1;
          else if (r >= 30) thirties += 1;
          if (r > highestRuns || (r === highestRuns && b.is_not_out && !highestNotOut)) {
            highestRuns = r;
            highestNotOut = Boolean(b.is_not_out);
          }
        }

        for (const bw of entry.bowlingEntries) {
          if (bw.innings?.super_over) continue;
          const w = Number(bw.wickets) || 0;
          const rc = Number(bw.runs_conceded) || 0;
          bowlingInnings += 1;
          wickets += w;
          if (w >= 5) fiveWickets += 1;
          else if (w === 3) threeWickets += 1;
          runsConceded += rc;
          ballsBowled += parseOversToBalls(bw.overs, bw.balls_bowled);
          if (w > bestWickets || (w === bestWickets && rc < bestRuns)) {
            bestWickets = w;
            bestRuns = rc;
          }
        }
      }

      const dismissals = innings - notOuts;
      const avg = dismissals > 0 ? runs / dismissals : innings > 0 ? runs : 0;
      const strikeRate = ballsFaced > 0 ? (runs / ballsFaced) * 100 : 0;
      const highest = highestRuns >= 0 ? `${highestRuns}${highestNotOut ? '*' : ''}` : '0';
      const bestBowling = bestWickets >= 0 && Number.isFinite(bestRuns) ? `${bestWickets}/${bestRuns}` : '0/0';
      const economy = ballsBowled > 0 ? runsConceded / (ballsBowled / 6) : 0;
      const bowlingAvg = wickets > 0 ? runsConceded / wickets : 0;
      const hasBowling = wickets > 0 || ballsBowled > 0;
      const logoUrl = findLeagueLogoUrl(
        leagues,
        group.shortCode,
        group.label,
        group.label,
        group.shortCode
      );

      result.push({
        key,
        label: group.label,
        shortCode: group.shortCode,
        logoUrl,
        matches: uniqueMatchIds.size,
        innings,
        bowlingInnings,
        runs,
        notOuts,
        ducks,
        thirties,
        highest,
        avg,
        strikeRate,
        fifties,
        hundreds,
        fours,
        sixes,
        wickets,
        threeWickets,
        fiveWickets,
        ballsBowled,
        runsConceded,
        bestBowling,
        economy,
        bowlingAvg,
        bowlingStrikeRate: wickets > 0 ? ballsBowled / wickets : 0,
        hasBowling,
      });
    }

    return result.sort((a, b) => b.matches - a.matches);
  }, [formatMatchScores, leagues]);

  const careerFormatRows = useMemo<CareerFormatRow[]>(() => {
    if (!player) return [];

    const formatRows = availableFormats.flatMap((format) => {
      const stats = getPlayerFormatStats(player, format);
      const hasLeagueBreakdown = format === activeFormat && leagueCareerGroups.length > 0;
      if (
        hasLeagueBreakdown ||
        (stats.matches === 0 && stats.runs === 0 && stats.wickets === 0)
      ) {
        return [];
      }

      const provenance = player.stats_provenance?.[format];
      const battingEntries = matchScores
        .filter((entry) => entry.match.format === format)
        .flatMap((entry) =>
          entry.battingEntries.filter(
            (batting) => !batting.did_not_bat && !batting.innings?.super_over
          )
        );
      const bowlingInnings = matchScores.reduce(
        (count, entry) =>
          entry.match.format === format
            ? count + entry.bowlingEntries.filter((bowling) => !bowling.innings?.super_over).length
            : count,
        0
      );

      return [{
        key: format,
        label: format === 'TEST' ? 'Test' : format,
        matches: stats.matches,
        battingInnings: stats.innings,
        runs: stats.runs,
        notOuts: stats.not_outs,
        ducks: battingEntries.length
          ? battingEntries.filter((batting) => !batting.is_not_out && Number(batting.runs) === 0).length
          : null,
        thirties: battingEntries.length
          ? battingEntries.filter((batting) => Number(batting.runs) >= 30 && Number(batting.runs) < 50).length
          : null,
        fours: stats.fours,
        sixes: stats.sixes,
        hundreds: stats.hundreds,
        fifties: stats.fifties,
        highest: stats.highest,
        strikeRate: stats.strike_rate,
        battingAvg: stats.avg,
        bowlingInnings,
        wickets: stats.wickets,
        economy: stats.economy,
        bowlingAvg: stats.bowling_avg,
        bestBowling: stats.best_bowling,
        threeWickets: provenance?.three_wickets ?? 0,
        fiveWickets: provenance?.five_wickets ?? 0,
        bowlingStrikeRate: provenance?.bowling_strike_rate ?? 0,
      }];
    });

    const leagueRows = leagueCareerGroups.map((group) => ({
      key: `${activeFormat}-${group.key}`,
      label: group.shortCode || group.label,
      matches: group.matches,
      battingInnings: group.innings,
      runs: group.runs,
      notOuts: group.notOuts,
      ducks: group.ducks,
      thirties: group.thirties,
      fours: group.fours,
      sixes: group.sixes,
      hundreds: group.hundreds,
      fifties: group.fifties,
      highest: group.highest,
      strikeRate: group.strikeRate,
      battingAvg: group.avg,
      bowlingInnings: group.bowlingInnings,
      wickets: group.wickets,
      economy: group.economy,
      bowlingAvg: group.bowlingAvg,
      bestBowling: group.bestBowling,
      threeWickets: group.threeWickets,
      fiveWickets: group.fiveWickets,
      bowlingStrikeRate: group.bowlingStrikeRate,
    }));

    return [...leagueRows, ...formatRows];
  }, [activeFormat, availableFormats, leagueCareerGroups, matchScores, player]);
  const activeCareerStatsKey = careerFormatRows.some((row) => row.key === selectedCareerStatsKey)
    ? selectedCareerStatsKey
    : null;
  const visibleCareerFormatRows = activeCareerStatsKey
    ? careerFormatRows.filter((row) => row.key === activeCareerStatsKey)
    : careerFormatRows;
  const careerBowlingRows = visibleCareerFormatRows.filter(hasCareerBowlingStats);

  if (!isSupabaseConfigured) {
    return (
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
        <SetupBanner />
      </Container>
    );
  }

  if (isLoading) {
    return (
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 } }}>
        <Box role="status" aria-label="Loading player profile" sx={{ display: 'grid', gap: 2 }}>
          <Skeleton variant="rounded" width={160} height={36} />
          <Skeleton variant="rounded" height={224} />
          <Skeleton variant="rounded" height={256} />
        </Box>
      </Container>
    );
  }

  if (isError || !player) {
    return (
      <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 6 } }}>
        <Alert
          severity={isError ? 'error' : 'warning'}
          action={
            <Button component={Link} to="/players" color="inherit" size="small">
              Back to players
            </Button>
          }
        >
          <Typography component="h1" variant="subtitle1" sx={{ fontWeight: 600 }}>
            Player not found
          </Typography>
          <Typography variant="body2">
            {isError && error instanceof Error
              ? error.message
              : 'This player record does not exist or could not be loaded.'}
          </Typography>
        </Alert>
      </Container>
    );
  }

  const playerImageUrl = sanitizeUrl(player.image_url);
  const playerImageFailed = Boolean(playerImageUrl && failedPlayerImageUrl === playerImageUrl);
  const playerImageSrc =
    playerImageUrl && !playerImageFailed ? playerImageUrl : DEFAULT_PLAYER_CARD_IMAGE;
  const usingPlayerImagePlaceholder = playerImageSrc === DEFAULT_PLAYER_CARD_IMAGE;
  const roleMeta = ROLE_META[player.role];
  const assignedTeams: PlayerTeamSummary[] =
    player.teams && player.teams.length > 0
      ? player.teams
      : player.team
      ? [player.team]
      : [];
  const leagueCodes = Array.from(
    new Set(
      [player.league?.code, ...assignedTeams.map((team) => team.league?.code)].filter(
        (code): code is string => Boolean(code)
      )
    )
  );
  const playerHeroBlue = '#06265C';
  const roleChipLabel =
    player.role === 'WK' ? 'WicketKeeper Batter' : roleMeta.fullName;

  const playerFullName = player.full_name?.trim() || player.name;
  const playerAge = getPlayerAge(player.date_of_birth);
  const legacyBioAttribution = splitWikipediaBioAttribution(player.bio ?? '');
  const playerBio = legacyBioAttribution.bio;
  const bioSourceTitle = player.bio_source_title?.trim() || legacyBioAttribution.title;
  const bioSourceUrl = player.bio_source_url?.trim() || legacyBioAttribution.url;

  const FormatSelector =
    availableFormats.length > 1 ? (
      <PillNavTabs
        items={availableFormats.map((format) => ({ key: format, label: format }))}
        selectedKey={activeFormat}
        onSelectionChange={(format) => setSelectedFormat(format as CricketFormat)}
        ariaLabel="Player statistics format"
        size="sm"
        surface="solid"
      />
    ) : null;
  const overviewFormatStats = getPlayerFormatStats(player, activeFormat);
  const overviewFieldingStats = player.stats_provenance?.[activeFormat];
  const overviewCatches = overviewFieldingStats?.catches ?? 0;
  const overviewRunOuts = overviewFieldingStats?.run_outs ?? 0;
  const overviewStumpings = overviewFieldingStats?.stumpings ?? 0;
  const overviewFieldingDismissals = overviewCatches + overviewRunOuts + overviewStumpings;
  const overviewBoundaryCount = overviewFormatStats.fours + overviewFormatStats.sixes;
  const overviewBoundaryRuns = overviewFormatStats.fours * 4 + overviewFormatStats.sixes * 6;
  const overviewStrikeRotation =
    formatDeliveryStats.hasDeliveryData && formatDeliveryStats.ballsFaced > 0
      ? `${((formatDeliveryStats.nonBoundaryScoringBalls / formatDeliveryStats.ballsFaced) * 100).toFixed(1)}%`
      : '—';
  const overviewScoringRate =
    formatDeliveryStats.hasDeliveryData && formatDeliveryStats.ballsFaced > 0
      ? (overviewFormatStats.runs / (formatDeliveryStats.ballsFaced / 6)).toFixed(2)
      : '—';
  const phaseContribution = (() => {
    if (!formatPhaseStats.hasDeliveryData || !formatBowlingPhaseStats.hasDeliveryData) return '—';
    const totalPhaseRuns = formatPhaseStats.phases.reduce((total, phase) => total + phase.stats.runs, 0);
    const totalPhaseWickets = formatBowlingPhaseStats.phases.reduce(
      (total, phase) => total + phase.stats.wickets,
      0
    );
    return formatPhaseStats.phases
      .map((phase, index) => {
        const wickets = formatBowlingPhaseStats.phases[index]?.stats.wickets ?? 0;
        const runsShare = totalPhaseRuns > 0 ? `${((phase.stats.runs / totalPhaseRuns) * 100).toFixed(0)}%` : '—';
        const wicketsShare = totalPhaseWickets > 0 ? `${((wickets / totalPhaseWickets) * 100).toFixed(0)}%` : '—';
        return `${phase.label}: ${runsShare} runs / ${wicketsShare} wickets`;
      })
      .join(' · ');
  })();
  const overviewDucks = formatBattingEntries.filter(
    (batting) => !batting.is_not_out && Number(batting.runs) === 0
  ).length;
  const overviewDotBallPercentage =
    !isBattingDeliveryStatsLoading &&
    formatDeliveryStats.hasDeliveryData &&
    formatDeliveryStats.ballsFaced > 0
      ? `${((formatDeliveryStats.dotBalls / formatDeliveryStats.ballsFaced) * 100).toFixed(1)}%`
      : '—';
  const overviewBoundaryPercentage =
    overviewFormatStats.runs > 0
      ? `${((overviewBoundaryRuns / overviewFormatStats.runs) * 100).toFixed(1)}%`
      : '—';
  const overviewBallsPerBoundary =
    formatDeliveryStats.hasDeliveryData &&
    formatDeliveryStats.ballsFaced > 0 &&
    overviewBoundaryCount > 0
      ? (formatDeliveryStats.ballsFaced / overviewBoundaryCount).toFixed(1)
      : '—';
  const renderOverviewStatGrid = (items: Array<{ label: string; value: string }>) => (
    <div className="grid grid-cols-4 [&>div]:border-b [&>div]:border-r [&>div]:border-black/[0.08] [&>div:nth-child(4n)]:border-r-0 [&>div:nth-last-child(-n+4)]:border-b-0 dark:[&>div]:border-white/[0.1]">
      {items.map((item) => (
        <div key={item.label} className="flex min-h-[68px] flex-col items-center justify-center gap-1 px-2 py-2 text-center">
          <span className="text-[10px] font-medium text-[#6E6E73] dark:text-[#A1A1AA]">{item.label}</span>
          <span className="text-base font-semibold tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{item.value}</span>
        </div>
      ))}
    </div>
  );

  const playerDetailTabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'matches', label: 'Matches' },
    { key: 'performance', label: 'Performance' },
    { key: 'info', label: 'Info' },
  ] as const;

  return (
    <main className="min-h-screen w-full bg-background pb-8 text-foreground">
      <div className="relative left-1/2 w-screen -translate-x-1/2 bg-background pb-4 text-foreground">
        <section className="mx-auto max-w-7xl px-3 pb-0.5 pt-3 sm:px-8 sm:pt-4">
          <div className="mb-4 flex items-center gap-1.5 text-[11px] font-medium text-[#555]">
            <Link to="/" className="transition-colors hover:text-white">
              Home
            </Link>
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
            <span className="truncate text-foreground">{playerFullName}</span>
          </div>

          <article className="relative isolate flex flex-col items-center overflow-hidden pb-4 text-center text-foreground">
            <div
              aria-hidden="true"
              className="absolute inset-0 z-0 hidden opacity-30"
              style={{
                backgroundImage:
                  'repeating-conic-gradient(from 220deg at 50% 100%, rgba(32,92,170,.45) 0deg 7deg, transparent 7deg 23deg)',
              }}
            />

            <img
              src={playerImageSrc}
              alt={player.name}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => {
                if (!usingPlayerImagePlaceholder && playerImageUrl) {
                  setFailedPlayerImageUrl(playerImageUrl);
                }
              }}
              className="pointer-events-none relative z-0 mx-auto block h-[260px] w-full max-w-[360px] object-contain object-bottom [mask-image:linear-gradient(to_bottom,#000_70%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_bottom,#000_70%,transparent_100%)] sm:h-[310px]"
            />

            <div
              className="relative z-10 mx-auto w-full max-w-xl px-2 text-center"
              style={{
                backgroundImage: 'none',
              }}
            >
              <h1 className="mb-2 font-display text-lg font-bold leading-tight sm:text-2xl">
                {playerFullName}
              </h1>
              <dl className="grid w-full grid-cols-2">
                {[
                  {
                    label: 'Nationality',
                    value: (
                      <span className="inline-flex items-center gap-1.5">
                        <NationalityFlag nationality={player.nationality} size="xs" />
                        <span>{player.nationality || 'Unknown'}</span>
                      </span>
                    ),
                  },
                  { label: 'Role', value: roleChipLabel },
                  {
                    label: 'Born',
                    value: formatBirthDate(player.date_of_birth),
                  },
                  {
                    label: 'Age',
                    value:
                      playerAge === null
                        ? '—'
                        : `${playerAge} ${playerAge === 1 ? 'year' : 'years'}`,
                  },
                  {
                    label: 'Bowling Style',
                    value: expandPlayerStyleLabel(player.bowling_style) || '—',
                  },
                  {
                    label: 'Batting Style',
                    value: expandPlayerStyleLabel(player.batting_style) || '—',
                  },
                ].map((item, index, items) => (
                  <div
                    key={item.label}
                    className={`min-w-0 px-2 py-1.5 ${
                      index % 2 === 0 && index < items.length - 1
                        ? 'border-r border-black/[0.08] dark:border-white/[0.1]'
                        : ''
                    } ${
                      index < items.length - 2
                        ? 'border-b border-black/[0.08] dark:border-white/[0.1]'
                        : ''
                    }`}
                  >
                    <dt className="text-[9px] font-medium leading-4 text-muted-foreground sm:text-[10px]">
                      {item.label}
                    </dt>
                    <dd className="break-words text-xs font-semibold leading-4 text-foreground sm:text-[13px]">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </article>
        </section>
      </div>

      <div className="border-y border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 py-2 sm:px-8">
          <PillNavTabs
            items={playerDetailTabs.map((tab) => ({ key: tab.key, label: tab.label }))}
            selectedKey={activePageTab}
            onSelectionChange={(key) => setActivePageTab(key as typeof activePageTab)}
            ariaLabel="Player sections"
            size="sm"
            collapse="never"
            className="player-detail-nav"
          />
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">

      {activePageTab === 'overview' && (
        <section className="space-y-5">
          {playerBio.trim() && <section className="border-b border-border pb-5"><h2 className="mb-2 text-xs font-bold">Biography</h2><p className={`text-left text-xs leading-snug text-muted-foreground ${isBiographyExpanded ? '' : 'line-clamp-3'}`}>{playerBio.trim()}</p><button type="button" onClick={() => setIsBiographyExpanded((expanded) => !expanded)} className="mt-1 text-xs font-semibold text-primary hover:underline">{isBiographyExpanded ? 'View less' : 'View more'}</button></section>}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Overall Stats <span className="ml-1 text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA]">{activeFormat}</span>
              </h2>
              {FormatSelector}
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <h3 className="px-1 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#A1A1AA]">Batting</h3>
                {renderOverviewStatGrid([
                  { label: 'Matches', value: String(overviewFormatStats.matches) },
                  { label: 'Innings', value: String(overviewFormatStats.innings) },
                  { label: 'Runs', value: String(overviewFormatStats.runs) },
                  { label: 'Average', value: overviewFormatStats.avg.toFixed(2) },
                  { label: 'Strike Rate', value: overviewFormatStats.strike_rate.toFixed(2) },
                  { label: 'Highest', value: overviewFormatStats.highest },
                  { label: '50s', value: String(overviewFormatStats.fifties) },
                  { label: '100s', value: String(overviewFormatStats.hundreds) },
                  { label: '4s', value: String(overviewFormatStats.fours) },
                  { label: '6s', value: String(overviewFormatStats.sixes) },
                  { label: 'Not Outs', value: String(overviewFormatStats.not_outs) },
                  {
                    label: 'Ducks',
                    value:
                      isMatchScoresLoading ||
                      isMatchScoresError ||
                      (overviewFormatStats.innings > 0 && formatBattingEntries.length === 0)
                        ? '—'
                        : String(overviewDucks),
                  },
                  {
                    label: 'Balls Faced',
                    value: formatDeliveryStats.hasDeliveryData
                      ? String(formatDeliveryStats.ballsFaced)
                      : '—',
                  },
                  { label: 'Dot Ball %', value: overviewDotBallPercentage },
                  { label: 'Boundary %', value: overviewBoundaryPercentage },
                  { label: 'Balls / Boundary', value: overviewBallsPerBoundary },
                ])}
              </div>
              <div className="space-y-1.5">
                <h3 className="px-1 text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#A1A1AA]">Bowling</h3>
                {renderOverviewStatGrid([
                  { label: 'Wickets', value: String(overviewFormatStats.wickets) },
                  { label: 'Average', value: overviewFormatStats.bowling_avg.toFixed(2) },
                  { label: 'Economy', value: overviewFormatStats.economy.toFixed(2) },
                  { label: 'Best', value: overviewFormatStats.best_bowling },
                ])}
              </div>
            </div>
          </section>
          {assignedTeams.length > 0 && <PlayerTeamSeasonStack teams={assignedTeams} />}
        </section>
      )}

      {activePageTab === 'performance' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">{playerFullName} Performance</h2>
            {FormatSelector}
          </div>

          {isMatchScoresLoading ? (
            <Box role="status" aria-label="Loading player performance" sx={{ display: 'grid', gap: 1.5 }}>
              <Skeleton variant="rounded" height={140} />
              <Skeleton variant="rounded" height={140} />
            </Box>
          ) : isMatchScoresError ? (
            <Alert severity="error">Could not load player performance. Please try again.</Alert>
          ) : (
            <>
          {teamPerformanceGroups.length > 0 && (
            <PlayerTeamPerformanceStack teams={teamPerformanceGroups} />
          )}
          {leaguePerformanceGroups.length > 0 && (
            <PlayerTeamPerformanceStack
              teams={leaguePerformanceGroups}
              contextLabel="league"
            />
          )}
          {battingPhaseDefinitions.length > 0 && (
            <section className="space-y-2 pt-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Batting phase statistics
                </h3>
                <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Analyse performance by innings phase.
                </p>
              </div>
              {isBattingDeliveryStatsLoading ? (
                <Skeleton variant="rounded" height={280} />
              ) : !formatPhaseStats.hasDeliveryData ? (
                <p className="py-4 text-center text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Ball-by-ball data is unavailable for batting phase statistics.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-left text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                        <th scope="col" className="py-2 pr-3 font-semibold">Statistic</th>
                        {formatPhaseStats.phases.map((phase) => (
                          <th key={phase.key} scope="col" className="px-3 py-2 text-center font-semibold">
                            <span className="block text-[#1D1D1F] dark:text-[#F5F5F7]">{phase.label}</span>
                            <span className="mt-0.5 block text-[10px] font-normal">Overs {phase.overs}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: 'Runs', value: (stats: PlayerBattingPhaseStats) => String(stats.runs) },
                        { label: 'Balls Faced', value: (stats: PlayerBattingPhaseStats) => String(stats.ballsFaced) },
                        {
                          label: 'Average',
                          value: (stats: PlayerBattingPhaseStats) =>
                            stats.dismissals > 0
                              ? (stats.runs / stats.dismissals).toFixed(2)
                              : stats.runs > 0
                                ? stats.runs.toFixed(2)
                                : '—',
                        },
                        {
                          label: 'Strike Rate',
                          value: (stats: PlayerBattingPhaseStats) =>
                            stats.ballsFaced > 0
                              ? ((stats.runs / stats.ballsFaced) * 100).toFixed(2)
                              : '—',
                        },
                        { label: 'Fours', value: (stats: PlayerBattingPhaseStats) => String(stats.fours) },
                        { label: 'Sixes', value: (stats: PlayerBattingPhaseStats) => String(stats.sixes) },
                        { label: 'Dot Balls', value: (stats: PlayerBattingPhaseStats) => String(stats.dotBalls) },
                        {
                          label: 'Boundary %',
                          value: (stats: PlayerBattingPhaseStats) => {
                            const boundaryRuns = stats.fours * 4 + stats.sixes * 6;
                            return stats.runs > 0
                              ? `${((boundaryRuns / stats.runs) * 100).toFixed(1)}%`
                              : '—';
                          },
                        },
                        { label: 'Dismissals', value: (stats: PlayerBattingPhaseStats) => String(stats.dismissals) },
                      ].map((row) => (
                        <tr key={row.label} className="border-b border-black/[0.06] last:border-0 dark:border-white/[0.08]">
                          <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{row.label}</th>
                          {formatPhaseStats.phases.map((phase) => (
                            <td key={phase.key} className="px-3 py-2.5 text-center tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {row.value(phase.stats)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {battingPhaseDefinitions.length > 0 && (
            <section className="space-y-2 pt-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Bowling phase statistics
                </h3>
              </div>
              {isBowlingDeliveryStatsLoading ? (
                <Skeleton variant="rounded" height={340} />
              ) : !formatBowlingPhaseStats.hasDeliveryData ? (
                <p className="py-4 text-center text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                  Ball-by-ball data is unavailable for bowling phase statistics.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] text-left text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                        <th scope="col" className="py-2 pr-3 font-semibold">Statistic</th>
                        {formatBowlingPhaseStats.phases.map((phase) => (
                          <th key={phase.key} scope="col" className="px-3 py-2 text-center font-semibold">
                            <span className="block text-[#1D1D1F] dark:text-[#F5F5F7]">{phase.label}</span>
                            <span className="mt-0.5 block text-[10px] font-normal">Overs {phase.overs}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: 'Overs', value: (stats: PlayerBowlingPhaseStats) => formatBallsAsOvers(stats.ballsBowled) },
                        { label: 'Runs Conceded', value: (stats: PlayerBowlingPhaseStats) => String(stats.runsConceded) },
                        { label: 'Wickets', value: (stats: PlayerBowlingPhaseStats) => String(stats.wickets) },
                        {
                          label: 'Economy',
                          value: (stats: PlayerBowlingPhaseStats) =>
                            stats.ballsBowled > 0
                              ? (stats.runsConceded / (stats.ballsBowled / 6)).toFixed(2)
                              : '—',
                        },
                        {
                          label: 'Average',
                          value: (stats: PlayerBowlingPhaseStats) =>
                            stats.wickets > 0 ? (stats.runsConceded / stats.wickets).toFixed(2) : '—',
                        },
                        {
                          label: 'Strike Rate',
                          value: (stats: PlayerBowlingPhaseStats) =>
                            stats.wickets > 0 ? (stats.ballsBowled / stats.wickets).toFixed(2) : '—',
                        },
                        { label: 'Dot Balls', value: (stats: PlayerBowlingPhaseStats) => String(stats.dotBalls) },
                        {
                          label: 'Dot Ball %',
                          value: (stats: PlayerBowlingPhaseStats) =>
                            stats.ballsBowled > 0
                              ? `${((stats.dotBalls / stats.ballsBowled) * 100).toFixed(1)}%`
                              : '—',
                        },
                        { label: 'Fours Conceded', value: (stats: PlayerBowlingPhaseStats) => String(stats.fours) },
                        { label: 'Sixes Conceded', value: (stats: PlayerBowlingPhaseStats) => String(stats.sixes) },
                        { label: 'Wides', value: (stats: PlayerBowlingPhaseStats) => String(stats.wides) },
                        { label: 'No Balls', value: (stats: PlayerBowlingPhaseStats) => String(stats.noBalls) },
                      ].map((row) => (
                        <tr key={row.label} className="border-b border-black/[0.06] last:border-0 dark:border-white/[0.08]">
                          <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{row.label}</th>
                          {formatBowlingPhaseStats.phases.map((phase) => (
                            <td key={phase.key} className="px-3 py-2.5 text-center tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">
                              {row.value(phase.stats)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          <section className="space-y-2 pt-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Fielding statistics
              </h3>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Direct-hit run-outs are not identified in the available scorecard data.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-left text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                    <th scope="col" className="py-2 pr-3 font-semibold">Statistic</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Catches', overviewFieldingStats ? String(overviewCatches) : '—'],
                    ['Credited Run Outs', overviewFieldingStats ? String(overviewRunOuts) : '—'],
                    ['Direct Hit Run Outs', '—'],
                    ['Stumpings', overviewFieldingStats ? String(overviewStumpings) : '—'],
                    ['Dismissals', overviewFieldingStats ? String(overviewFieldingDismissals) : '—'],
                    [
                      'Catches per Match',
                      overviewFieldingStats && overviewFormatStats.matches > 0
                        ? (overviewCatches / overviewFormatStats.matches).toFixed(2)
                        : '—',
                    ],
                    [
                      'Fielding Dismissals per Match',
                      overviewFieldingStats && overviewFormatStats.matches > 0
                        ? (overviewFieldingDismissals / overviewFormatStats.matches).toFixed(2)
                        : '—',
                    ],
                  ].map(([label, value]) => (
                    <tr key={label} className="border-b border-black/[0.06] last:border-0 dark:border-white/[0.08]">
                      <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{label}</th>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="space-y-2 pt-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Recent form statistics
              </h3>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Recent match windows for {activeFormat}.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-left text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                    <th scope="col" className="py-2 pr-3 font-semibold">Statistic</th>
                    <th scope="col" className="px-3 py-2 text-center font-semibold">Last 5</th>
                    <th scope="col" className="px-3 py-2 text-center font-semibold">Last 10</th>
                    <th scope="col" className="px-3 py-2 text-center font-semibold">Last 20</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    'Runs',
                    'Average',
                    'Strike Rate',
                    'Highest Score',
                    '50s',
                    'Wickets',
                    'Economy',
                    'Bowling Average',
                    'Bowling Strike Rate',
                    'Best Bowling',
                    'Match Rating',
                  ].map((label) => (
                    <tr key={label} className="border-b border-black/[0.06] last:border-0 dark:border-white/[0.08]">
                      <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{label}</th>
                      <td className="px-3 py-2.5 text-center tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{recentFormStats.last5[label]}</td>
                      <td className="px-3 py-2.5 text-center tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{recentFormStats.last10[label]}</td>
                      <td className="px-3 py-2.5 text-center tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{recentFormStats.last20[label]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-[#86868B] dark:text-[#8E8E93]">
              Match rating is not currently tracked.
            </p>
          </section>
          <section className="space-y-2 pt-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Match situation statistics
              </h3>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Batting and bowling performance across match situations.
              </p>
              <p className="mt-1 text-[10px] text-[#86868B] dark:text-[#8E8E93]">
                High targets: {matchSituationStats.targetBands.high}+ runs; low targets: up to {matchSituationStats.targetBands.low} runs.
              </p>
            </div>
            {isPlayerMatchInningsLoading ? (
              <Skeleton variant="rounded" height={360} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-black/[0.08] text-left text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                      <th scope="col" className="py-2 pr-3 font-semibold">Statistic</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matchSituationStats.values.map(([label, value]) => (
                      <tr key={label} className="border-b border-black/[0.06] last:border-0 dark:border-white/[0.08]">
                        <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{label}</th>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section className="space-y-2 pt-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Advanced analytical statistics
              </h3>
              <p className="mt-1 text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                Deeper scoring, bowling, and match impact measures for {activeFormat}.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-left text-[#6E6E73] dark:border-white/[0.1] dark:text-[#A1A1AA]">
                    <th scope="col" className="py-2 pr-3 font-semibold">Statistic</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['Batting Impact', '—'],
                    ['Bowling Impact', '—'],
                    ['Runs Above Expected', '—'],
                    ['Wickets Above Expected', '—'],
                    ['Boundary Dependency', overviewBoundaryPercentage],
                    ['Strike Rotation %', overviewStrikeRotation],
                    ['Dot Ball Pressure', overviewDotBallPercentage],
                    [
                      'Scoring Rate',
                      overviewScoringRate === '—' ? '—' : `${overviewScoringRate} runs/over`,
                    ],
                    [
                      'Wicket Frequency',
                      formatBowlingSummary.wickets > 0
                        ? `${(formatBowlingSummary.balls / formatBowlingSummary.wickets).toFixed(1)} balls/wicket`
                        : '—',
                    ],
                    ['Phase Contribution', phaseContribution],
                    ['Performance Consistency', '—'],
                    ['Match Impact Rating', '—'],
                    ['Win Probability Added', '—'],
                    ['Competition Percentile', '—'],
                    ['Season Percentile', '—'],
                  ].map(([label, value]) => (
                    <tr key={label} className="border-b border-black/[0.06] last:border-0 dark:border-white/[0.08]">
                      <th scope="row" className="py-2.5 pr-3 text-left font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{label}</th>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[#1D1D1F] dark:text-[#F5F5F7]">{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-[#86868B] dark:text-[#8E8E93]">
              Impact, expected-value, rating, and percentile measures need comparison models that are not currently available.
            </p>
          </section>
            </>
          )}

        </section>
      )}

      {/* MATCHES TAB: Match Scores for Active Format grouped by Series / Year */}
      {activePageTab === 'matches' && (
        <section className="space-y-4">
          {FormatSelector && <div className="flex justify-end px-1">{FormatSelector}</div>}

          {isMatchScoresLoading ? (
            <Box role="status" aria-label="Loading player matches" sx={{ display: 'grid', gap: 1.5 }}>
              <Skeleton variant="rounded" height={38} />
              <Skeleton variant="rounded" height={180} />
              <Skeleton variant="rounded" height={180} />
            </Box>
          ) : isMatchScoresError ? (
            <Alert severity="error">Could not load player match history. Please try again.</Alert>
          ) : <>
          {matchScoresLeagueTabs.length > 0 && (
            <PillNavTabs
              ariaLabel="Filter match scores by league"
              selectedKey={activeMatchScoresLeagueTab}
              onSelectionChange={setMatchScoresLeagueTab}
              items={[
                { key: 'all', label: 'All Leagues' },
                ...matchScoresLeagueTabs,
              ]}
              size="sm"
              className="player-league-filter"
            />
          )}

          {filteredMatchScoreGroups.length > 0 && (
            <div className="flex justify-end px-1">
              <PillNavTabs
                ariaLabel="Match score statistics"
                items={[
                  { key: 'batting', label: 'Batting' },
                  { key: 'bowling', label: 'Bowling' },
                ]}
                selectedKey={activeSeriesCraft}
                onSelectionChange={(key) =>
                  setSeriesCraftSelection(key === 'bowling' ? 'bowling' : 'batting')
                }
                collapse="never"
                size="sm"
                className="player-match-craft-nav"
              />
            </div>
          )}

          {formatMatchScores.length === 0 ? (
            <div className="apple-card bg-white dark:bg-[#1C1C21] p-8 text-center text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
              No {activeFormat} match scorecards linked to {player.name} yet.
            </div>
          ) : null}

          <div className="space-y-2 sm:space-y-4">
            {filteredMatchScoreGroups.map((group) => {
              const matchCount = group.matches.length;
              const matchIndex = Math.min(
                seriesMatchIndexes[group.key] ?? 0,
                Math.max(0, matchCount - 1)
              );
              const selectedMatch = group.matches[matchIndex];
              const resultsHref = buildResultsUrl(group.year, group.leagueKey);
              const changeMatch = (direction: number) => {
                if (matchCount < 2) return;
                setSeriesMatchIndexes((previous) => {
                  const current = (previous[group.key] ?? 0) % matchCount;
                  return {
                    ...previous,
                    [group.key]: (current + direction + matchCount) % matchCount,
                  };
                });
              };

              const summaryCells =
                activeSeriesCraft === 'bowling'
                  ? [
                      { value: group.wickets, label: 'WICKETS' },
                      { value: group.overs, label: 'OVERS' },
                      { value: group.economy, label: 'ECONOMY' },
                      { value: group.bowlAvg, label: 'AVG' },
                    ]
                  : [
                      { value: group.runs, label: 'RUNS' },
                      { value: group.batInns, label: 'INNS' },
                      { value: group.batAvg, label: 'AVG' },
                      { value: group.strikeRate, label: 'STRIKE RATE' },
                    ];

              return (
                <div
                  key={group.key}
                  className="space-y-3 overflow-hidden rounded-[22px] border border-black/[0.06] bg-[#F5F5F6] p-3 shadow-[0_2px_3px_#0000000a,0_10px_24px_-10px_#00000030] dark:border-white/[0.08] dark:bg-[#19191B] sm:space-y-3.5 sm:p-4"
                >
                  {/* Series Header */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                      {group.logoUrl ? (
                        <img
                          src={group.logoUrl}
                          alt={group.title}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 object-contain select-none sm:h-12 sm:w-12"
                        />
                      ) : (
                        <div
                          className={`h-9 w-9 shrink-0 rounded-lg bg-gradient-to-br ${group.badgeTheme} flex items-center justify-center shadow-xs select-none sm:h-12 sm:w-12 sm:rounded-xl`}
                          aria-hidden="true"
                        >
                          <span className="text-[9px] font-semibold tracking-tight sm:text-xs">
                            {group.badgeLabel}
                          </span>
                        </div>
                      )}

                      <div className="min-w-0">
                        <Link
                          to={resultsHref}
                          className="block truncate text-sm font-medium leading-tight text-[#1D1D1F] hover:underline dark:text-[#F5F5F7] sm:text-base sm:leading-snug"
                        >
                          {group.title}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0 text-[11px] font-normal leading-tight text-[#6E6E73] dark:text-[#A1A1AA] sm:gap-x-1.5 sm:gap-y-0.5 sm:text-[13px] sm:leading-normal">
                          {group.dateSpan && <span>{group.dateSpan}</span>}
                          {group.dateSpan && group.teamPlayedFor && (
                            <span aria-hidden="true">·</span>
                          )}
                          {group.teamPlayedFor && (
                            <span>Played for {group.teamPlayedFor}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {matchCount > 1 && (
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className="min-w-8 text-center text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]"
                          aria-live="polite"
                        >
                          {matchIndex + 1} / {matchCount}
                        </span>
                        <button
                          type="button"
                          aria-label={`Previous match in ${group.title}`}
                          onClick={() => changeMatch(-1)}
                          className="grid h-8 w-8 place-items-center rounded-lg text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F5F5F7]"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Next match in ${group.title}`}
                          onClick={() => changeMatch(1)}
                          className="grid h-8 w-8 place-items-center rounded-lg text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F5F5F7]"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Thin Divider */}
                  <div className="border-t border-black/[0.06] dark:border-white/[0.08]" />

                  {/* Format Label + Batting / Bowling Tabs + Tinted 4-Column Summary Box */}
                  <div className="space-y-2 sm:space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-sm">
                        {activeFormat}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 divide-x divide-black/[0.08] rounded-2xl bg-white px-1 py-1 shadow-[inset_0_0_0_1px_#0000000a] dark:divide-white/[0.08] dark:bg-[#101012]">
                      {summaryCells.map((cell) => (
                        <div
                          key={cell.label}
                          className="flex h-16 min-w-0 flex-col items-center justify-center px-1 sm:h-[72px] sm:px-2"
                        >
                          <div className="inline-flex flex-col items-center text-center">
                            <div className="whitespace-nowrap text-[8px] font-medium leading-3 text-[#6E6E73] dark:text-[#A1A1AA] sm:text-[10px] sm:leading-3">
                              {cell.label}
                            </div>
                            <div className="whitespace-nowrap text-xl font-semibold leading-7 text-[#1D1D1F] dark:text-[#F5F5F7] sm:text-[30px] sm:leading-9">
                              {cell.value}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {selectedMatch && (
                    <PlayerMatchPerformanceCard
                      key={selectedMatch.match.id}
                      entry={selectedMatch}
                      activeCraft={activeSeriesCraft}
                    />
                  )}
                </div>
              );
            })}
          </div>
          </>}
        </section>
      )}

      {/* PLAYER INFO TAB */}
      {activePageTab === 'info' && (
        <>
          {playerBio.trim() && (
            <section className="space-y-2 px-1">
              <h2 className="font-display text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Biography
              </h2>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#6E6E73] dark:text-[#A1A1AA]">
                {playerBio.trim()}
              </p>
              {bioSourceTitle && bioSourceUrl && (
                <p className="text-[10px] text-[#86868B]">
                  Source:{' '}
                  <a
                    href={bioSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2 hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    Wikipedia: {bioSourceTitle}
                  </a>
                  {' · '}
                  <a
                    href="https://creativecommons.org/licenses/by-sa/4.0/"
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2 hover:text-[#1D1D1F] dark:hover:text-white"
                  >
                    CC BY-SA 4.0
                  </a>
                </p>
              )}
            </section>
          )}
          <section className="space-y-3">
            <h2 className="px-1 font-display text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Player Information
            </h2>
          <dl className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {[
              { label: 'Full Name', value: playerFullName },
              { label: 'Role', value: roleChipLabel },
              {
                label: 'Nationality',
                value: (
                  <span className="inline-flex items-center gap-1.5">
                    <NationalityFlag nationality={player.nationality} size="xs" />
                    <span>{player.nationality || 'Unknown'}</span>
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      ({player.is_overseas ? 'Overseas' : 'Domestic'})
                    </span>
                  </span>
                ),
              },
              {
                label: 'Batting Style',
                value: (
                  <span title={expandPlayerStyleLabel(player.batting_style)}>
                    {player.batting_style || 'Not specified'}
                  </span>
                ),
              },
              {
                label: 'Bowling Style',
                value: (
                  <span title={expandPlayerStyleLabel(player.bowling_style)}>
                    {player.bowling_style || 'Not specified'}
                  </span>
                ),
              },
              {
                label: 'Teams',
                value:
                  assignedTeams.length > 0 ? (
                    <span className="flex w-full flex-col gap-2 text-left">
                      {assignedTeams.map((team) => {
                        const logo = sanitizeUrl(team.logo_url);
                        const seasons = formatPlayerTeamSeasons(team.seasons);
                        return (
                          <span
                            key={team.id}
                            className="flex w-full min-w-0 items-center justify-between gap-3"
                          >
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              {logo && (
                                <img
                                  src={logo}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="h-4 w-4 shrink-0 rounded object-contain"
                                />
                              )}
                              <span className="break-words">
                                {team.short_code} — {team.name}
                              </span>
                            </span>
                            {seasons && (
                              <span className="shrink-0 text-xs text-[#6E6E73]">
                                {seasons}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </span>
                  ) : (
                    'Free Agent'
                  ),
              },
              {
                label: 'Leagues',
                value: leagueCodes.length > 0 ? leagueCodes.join(' · ') : 'All Leagues',
              },
              ...(player.overall_rating !== null && player.overall_rating !== undefined
                ? [{ label: 'Overall Rating', value: String(player.overall_rating) }]
                : []),
              { label: 'Status', value: player.is_active ? 'Active' : 'Inactive' },
            ].map((row) => (
              <div
                key={row.label}
                className="px-1 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-6"
              >
                <dt className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1AA] shrink-0">
                  {row.label}
                </dt>
                <dd
                  className={`text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] ${
                    row.label === 'Teams' ? 'text-left sm:flex-1' : 'sm:text-right'
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        </>
      )}
      </div>
    </main>
  );
}
