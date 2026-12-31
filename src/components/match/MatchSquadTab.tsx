import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Plane } from '../ui/muiIcons';
import { PillNavTabs } from '../ui/PillNavTabs';
import {
  useMatchPlayingXIPlayers,
  type MatchPlayerImageInfo,
  type SquadPlayerInfo,
} from '../../hooks/useMatchQueries';
import { DEFAULT_PLAYER_CARD_IMAGE, sanitizeUrl } from '../../lib/constants';
import type { CricketMatch, MatchInnings, Team } from '../../types/database';

interface SquadTeamMeta {
  id: string | null;
  name: string;
  shortCode: string;
  team: Pick<Team, 'id' | 'name' | 'short_code' | 'color_hex' | 'logo_url'> | null;
}

interface MatchSquadTabProps {
  match: CricketMatch;
  innings: MatchInnings[];
  leftTeam: SquadTeamMeta;
  rightTeam: SquadTeamMeta;
  playerImages: Record<string, MatchPlayerImageInfo>;
}

interface SquadRowPlayer {
  key: string;
  playerId: string | null;
  name: string;
  fullName: string | null;
  roleLabel: string;
  battingStyle: string | null;
  bowlingStyle: string | null;
  isOverseas: boolean;
  cardImageUrl: string | null;
  fallbackImageUrl: string | null;
  change?: 'in' | 'out' | null;
}

function normalizeName(val?: string | null): string {
  return (val ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function teamNamesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  return Boolean(na && nb && na === nb);
}

function normalizeCountry(value?: string | null): string {
  const normalized = (value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['uae', 'unitedarabemirates'].includes(normalized)) return 'unitedarabemirates';
  if (['usa', 'unitedstates', 'unitedstatesofamerica'].includes(normalized)) {
    return 'unitedstates';
  }
  return normalized;
}

function getRoleLabel(role?: SquadPlayerInfo['role'] | null): string {
  switch (role) {
    case 'WK':
      return 'WK-Batter';
    case 'BAT':
      return 'Batter';
    case 'BOWL':
      return 'Bowler';
    case 'AR':
      return 'Allrounder';
    default:
      return 'Player';
  }
}

function SmallTeamLogo({ meta }: { meta: SquadTeamMeta }) {
  const logo = sanitizeUrl(meta.team?.logo_url);
  if (logo) {
    return (
      <img
        src={logo}
        alt={meta.name}
        referrerPolicy="no-referrer"
        className="h-4 w-4 object-contain shrink-0 select-none"
      />
    );
  }
  return (
    <div
      className="h-4 w-4 rounded-sm flex items-center justify-center text-white text-[7px] font-semibold shrink-0 border border-white/15 select-none"
      style={{ backgroundColor: meta.team?.color_hex || '#073B2D' }}
      aria-hidden="true"
    >
      {meta.shortCode.slice(0, 3)}
    </div>
  );
}

function formatDisplayName(player: SquadRowPlayer): ReactNode {
  const base = player.fullName?.trim() || player.name.trim();
  const name = base.replace(/\s*\(wk\)$/i, '');
  const parts = name.split(/\s+/).filter(Boolean);
  const surname = parts.pop();

  return (
    <>
      {parts.length > 0 && <span>{parts.join(' ')} </span>}
      {surname && <span className="font-bold">{surname}</span>}
    </>
  );
}

function PlayerRow({ player }: { player: SquadRowPlayer }) {
  const cardImageUrl = sanitizeUrl(player.cardImageUrl);
  const fallbackImageUrl = sanitizeUrl(player.fallbackImageUrl);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const photoUrl =
    (cardImageUrl && failedImageUrl !== cardImageUrl ? cardImageUrl : null) ??
    (fallbackImageUrl && failedImageUrl !== fallbackImageUrl ? fallbackImageUrl : null);
  const imageSrc = photoUrl || DEFAULT_PLAYER_CARD_IMAGE;
  const displayName = formatDisplayName(player);

  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-[#E1E5E1] py-2.5 dark:border-white/10">
      <img
        src={imageSrc}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (photoUrl) setFailedImageUrl(photoUrl);
        }}
        className="h-10 w-10 shrink-0 rounded-full bg-[#E8ECE8] object-cover dark:bg-[#252B27]"
      />
      <div className="min-w-0 flex-1">
        <div title={player.name} className="truncate text-sm font-medium text-[#1B2822] dark:text-[#F0F2EF]">
          {player.playerId ? (
            <Link to={`/players/${player.playerId}`} className="hover:text-[#073B2D] hover:underline dark:hover:text-white">
              {displayName}
            </Link>
          ) : displayName}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#78827B] dark:text-[#A9B2AB]">
          <span>{player.roleLabel}</span>
          {player.isOverseas && (
            <span className="inline-flex items-center gap-1">
              <Plane className="h-3 w-3 rotate-45" aria-hidden="true" />
              Overseas
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function MatchSquadTab({
  match,
  innings,
  leftTeam,
  rightTeam,
  playerImages,
}: MatchSquadTabProps) {
  const [selectedTeam, setSelectedTeam] = useState<'left' | 'right'>('left');

  // Derive ordered Playing XI raw entries per team from regulation innings (batting order incl. DNB, then bowlers)
  const rawLineups = useMemo(() => {
    const regulation = innings.filter((inn) => !inn.super_over);
    const buildTeamList = (teamName: string) => {
      const seenKey = new Set<string>();
      const list: Array<{ playerId: string | null; name: string }> = [];

      const add = (playerId: string | null, name: string) => {
        const cleanName = (name || '').trim();
        if (!cleanName && !playerId) return;
        const key = playerId ? `id:${playerId}` : `name:${normalizeName(cleanName)}`;
        if (seenKey.has(key)) return;
        seenKey.add(key);
        // Also guard against duplicate name matching an existing entry with ID
        const norm = normalizeName(cleanName);
        if (playerId && norm && list.some((x) => normalizeName(x.name) === norm)) return;
        if (!playerId && norm && list.some((x) => normalizeName(x.name) === norm)) return;
        list.push({ playerId, name: cleanName });
      };

      for (const inn of regulation) {
        if (teamNamesMatch(inn.batting_team_name, teamName)) {
          const sortedBat = [...(inn.batting ?? [])].sort(
            (a, b) => (a.batting_position ?? 99) - (b.batting_position ?? 99)
          );
          for (const b of sortedBat) {
            add(b.player_id, b.player_name);
          }
        }
      }
      for (const inn of regulation) {
        if (teamNamesMatch(inn.bowling_team_name, teamName)) {
          const sortedBowl = [...(inn.bowling ?? [])].sort(
            (a, b) => (a.bowling_order ?? 99) - (b.bowling_order ?? 99)
          );
          for (const bw of sortedBowl) {
            add(bw.player_id, bw.player_name);
          }
        }
      }
      return list;
    };

    const leftRaw = buildTeamList(leftTeam.name);
    const rightRaw = buildTeamList(rightTeam.name);
    const allIds = [...leftRaw, ...rightRaw]
      .map((x) => x.playerId)
      .filter((id): id is string => Boolean(id));
    return { leftRaw, rightRaw, allIds };
  }, [innings, leftTeam.name, rightTeam.name]);

  // Fast single query so Playing XI card images load immediately
  const {
    data: xiData,
    isLoading: xiLoading,
    error: xiError,
  } = useMatchPlayingXIPlayers({
    matchId: match.id,
    playerIds: rawLineups.allIds,
    enabled: true,
  });

  const leagueCountry = match.league?.country;
  const isLoading = xiLoading;

  const { leftXI, rightXI } = useMemo(() => {
    const byId = {
      ...(xiData?.playersById ?? {}),
    };
    const byName = {
      ...(xiData?.playersByNormName ?? {}),
    };

    const toRow = (
      raw: { playerId: string | null; name: string },
      idx: number
    ): SquadRowPlayer => {
      const info =
        (raw.playerId ? byId[raw.playerId] : undefined) ??
        byName[normalizeName(raw.name)];
      const pid = info?.id ?? raw.playerId;
      const displayName = raw.name || info?.name || 'Unknown';
      return {
        key: info?.id ?? `${normalizeName(raw.name)}-${idx}`,
        playerId: pid,
        name: displayName,
        fullName: info?.full_name?.trim() || null,
        roleLabel: getRoleLabel(info?.role),
        battingStyle: info?.batting_style?.trim() || null,
        bowlingStyle: info?.bowling_style?.trim() || null,
        isOverseas:
          info?.nationality && leagueCountry
            ? normalizeCountry(info.nationality) !== normalizeCountry(leagueCountry)
            : Boolean(info?.is_overseas),
        cardImageUrl: pid ? playerImages[pid]?.cardImageUrl ?? null : null,
        fallbackImageUrl:
          info?.image_url || (pid ? playerImages[pid]?.imageUrl : null) || null,
        change: null,
      };
    };

    return {
      leftXI: rawLineups.leftRaw.map((r, i) => toRow(r, i)),
      rightXI: rawLineups.rightRaw.map((r, i) => toRow(r, i)),
    };
  }, [leagueCountry, playerImages, rawLineups, xiData]);

  const selectedXI = selectedTeam === 'left' ? leftXI : rightXI;

  if (leftXI.length === 0 && rightXI.length === 0 && !isLoading && !xiError) {
    return (
      <section className="py-8 text-center text-sm text-[#6E6E73] dark:text-[#AEAEB2]">
        No Playing XI records available for this match yet.
      </section>
    );
  }

  return (
    <section aria-busy={isLoading} className="overflow-hidden">
      <div className="py-1">
        <PillNavTabs
          ariaLabel="Select team Playing XI"
          selectedKey={selectedTeam}
          onSelectionChange={(key) => setSelectedTeam(key as 'left' | 'right')}
          items={[
            { key: 'left', label: leftTeam.shortCode, icon: <SmallTeamLogo meta={leftTeam} /> },
            { key: 'right', label: rightTeam.shortCode, icon: <SmallTeamLogo meta={rightTeam} /> },
          ]}
          size="sm"
          collapse="never"
          className="playing-xi-nav"
        />
      </div>

      {xiError && (
        <p role="alert" className="px-2 py-3 text-xs text-[#8F3D32] dark:text-[#E2A69C]">
          Unable to load player details: {xiError instanceof Error ? xiError.message : 'Unknown error'}
        </p>
      )}
      <div className="grid grid-cols-1 gap-x-6 px-2 py-1 sm:grid-cols-2 sm:px-0 lg:grid-cols-3">
        {isLoading
          ? Array.from({ length: 6 }, (_, index) => (
              <div key={index} aria-hidden="true" className="flex items-center gap-3 border-b border-[#E1E5E1] py-2.5 dark:border-white/10">
                <div className="h-10 w-10 animate-pulse rounded-full bg-[#E1E5E1] dark:bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 animate-pulse rounded bg-[#E1E5E1] dark:bg-white/10" />
                  <div className="h-2.5 w-1/3 animate-pulse rounded bg-[#E1E5E1] dark:bg-white/10" />
                </div>
              </div>
            ))
          : selectedXI.map((player) => <PlayerRow key={player.key} player={player} />)}
        {selectedXI.length === 0 && !isLoading && !xiError && (
          <div className="px-2 py-4 text-center text-[10px] text-[#6E6E73] dark:text-[#AEAEB2]">
            No Playing XI records available for {selectedTeam === 'left' ? leftTeam.shortCode : rightTeam.shortCode}.
          </div>
        )}
      </div>

    </section>
  );
}
