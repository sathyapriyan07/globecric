import type {
  NormalizedScorecardPayload,
  Player,
  PlayerExternalId,
} from '../types/database';

export function normalizePlayerName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a.length > b.length) [a, b] = [b, a];
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;

  let previous = Array.from({ length: m + 1 }, (_, index) => index);
  let current = new Array<number>(m + 1);
  for (let j = 1; j <= n; j += 1) {
    current[0] = j;
    for (let i = 1; i <= m; i += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[i] = Math.min(
        previous[i] + 1,
        current[i - 1] + 1,
        previous[i - 1] + cost
      );
    }
    [previous, current] = [current, previous];
  }
  return previous[m];
}

function computeNormalizedNameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;

  const maxLen = Math.max(a.length, b.length);
  const levScore = maxLen > 0 ? 1 - levenshtein(a, b) / maxLen : 0;

  const tokensA = a.split(' ').filter(Boolean);
  const tokensB = b.split(' ').filter(Boolean);
  const lastA = tokensA[tokensA.length - 1] ?? '';
  const lastB = tokensB[tokensB.length - 1] ?? '';
  const firstA = tokensA[0] ?? '';
  const firstB = tokensB[0] ?? '';

  let initialBonus = 0;
  if (lastA && lastA === lastB) {
    if (firstA && firstB && firstA[0] === firstB[0]) {
      initialBonus = 0.85;
    } else {
      initialBonus = 0.65;
    }
  }

  return Number(Math.max(levScore, initialBonus).toFixed(3));
}

export function computeNameSimilarity(rawA: string, rawB: string): number {
  return computeNormalizedNameSimilarity(
    normalizePlayerName(rawA),
    normalizePlayerName(rawB)
  );
}

export interface PlayerIdentityCandidate {
  player: Player;
  score: number;
  reason: string;
}

export type PlayerMatchStatus =
  | 'exact_external_id'
  | 'exact_name'
  | 'ambiguous'
  | 'unmatched';

const normalizedNameByPlayer = new WeakMap<Player, string>();

function getNormalizedPlayerName(player: Player): string {
  const cached = normalizedNameByPlayer.get(player);
  if (cached !== undefined) return cached;
  const normalized = normalizePlayerName(player.name);
  normalizedNameByPlayer.set(player, normalized);
  return normalized;
}

export interface PlayerIdentityResolutionRow {
  key: string;
  externalName: string;
  externalPlayerId: string;
  teamNames: string[];
  rolesSeen: string[];
  status: PlayerMatchStatus;
  matchedPlayerId: string | null;
  candidates: PlayerIdentityCandidate[];
}

export function getCandidatePlayerSuggestions(
  externalName: string,
  players: Player[],
  limit = 5
): PlayerIdentityCandidate[] {
  const normTarget = normalizePlayerName(externalName);
  const scored: PlayerIdentityCandidate[] = [];

  for (const player of players) {
    const normP = getNormalizedPlayerName(player);
    if (normP === normTarget) {
      scored.push({ player, score: 1, reason: 'Exact normalized name' });
      continue;
    }
    const sim = computeNormalizedNameSimilarity(normTarget, normP);
    if (sim >= 0.45) {
      scored.push({
        player,
        score: sim,
        reason: sim >= 0.82 ? 'Initial + surname / close match' : 'Approximate similarity',
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Resolves all unique external player identities across a batch of scorecards.
 * Follows strict safety rules:
 * 1. Exact match by saved external_player_id in `player_external_ids`
 * 2. Exact normalized player name (only if uniquely matched to 1 player)
 * 3. NEVER auto-merges based solely on approximate/fuzzy similarity; surfaces
 *    ambiguous/approximate suggestions for explicit admin decision.
 */
export function buildMatchPlayerPlan(
  scorecards: NormalizedScorecardPayload[],
  existingPlayers: Player[],
  existingExternalIds: PlayerExternalId[],
  dataSource: string,
  includeSuggestions = true
): PlayerIdentityResolutionRow[] {
  const externalLookup = new Map<string, string>();
  for (const ext of existingExternalIds) {
    if (ext.data_source === dataSource) {
      externalLookup.set(ext.external_player_id, ext.player_id);
    }
  }

  const playersById = new Map(existingPlayers.map((p) => [p.id, p]));
  const playersByNormalizedName = new Map<string, Player[]>();
  for (const p of existingPlayers) {
    const norm = getNormalizedPlayerName(p);
    const list = playersByNormalizedName.get(norm) ?? [];
    list.push(p);
    playersByNormalizedName.set(norm, list);
  }

  interface SeenPlayer {
    externalName: string;
    externalPlayerId: string;
    teams: Set<string>;
    roles: Set<string>;
  }

  const seen = new Map<string, SeenPlayer>();
  const register = (
    name: string,
    extId: string | undefined,
    teamName: string,
    roleTag: string
  ) => {
    const cleanName = name.trim();
    if (!cleanName || cleanName === '-') return;
    const normKey = extId ? `id:${extId}` : `name:${normalizePlayerName(cleanName)}`;
    let entry = seen.get(normKey);
    if (!entry) {
      entry = {
        externalName: cleanName,
        externalPlayerId: extId || normalizePlayerName(cleanName).replace(/\s+/g, '_'),
        teams: new Set<string>(),
        roles: new Set<string>(),
      };
      seen.set(normKey, entry);
    }
    if (teamName) entry.teams.add(teamName);
    if (roleTag) entry.roles.add(roleTag);
  };

  for (const sc of scorecards) {
    const registry = sc.player_registry ?? {};
    if (sc.player_of_match_name) {
      register(
        sc.player_of_match_name,
        registry[sc.player_of_match_name],
        '',
        'POTM'
      );
    }
    for (const inn of sc.innings) {
      for (const b of inn.batting) {
        register(
          b.player_name,
          b.external_player_id ?? registry[b.player_name],
          inn.batting_team_name,
          'BAT'
        );
        if (b.bowler_name) {
          register(
            b.bowler_name,
            registry[b.bowler_name],
            inn.bowling_team_name,
            'BOWL'
          );
        }
        if (b.fielder_name) {
          register(
            b.fielder_name,
            registry[b.fielder_name],
            inn.bowling_team_name,
            'FIELD'
          );
        }
      }
      for (const bw of inn.bowling) {
        register(
          bw.player_name,
          bw.external_player_id ?? registry[bw.player_name],
          inn.bowling_team_name,
          'BOWL'
        );
      }
    }
  }

  const rows: PlayerIdentityResolutionRow[] = [];

  for (const [key, item] of seen.entries()) {
    // Step 1: Saved external ID lookup
    const mappedId = externalLookup.get(item.externalPlayerId);
    if (mappedId && playersById.has(mappedId)) {
      rows.push({
        key,
        externalName: item.externalName,
        externalPlayerId: item.externalPlayerId,
        teamNames: [...item.teams],
        rolesSeen: [...item.roles],
        status: 'exact_external_id',
        matchedPlayerId: mappedId,
        candidates: [
          {
            player: playersById.get(mappedId)!,
            score: 1,
            reason: 'Matched via saved external ID',
          },
        ],
      });
      continue;
    }

    // Step 2: Exact normalized name match (unique only)
    const norm = normalizePlayerName(item.externalName);
    const exactMatches = playersByNormalizedName.get(norm) ?? [];
    if (exactMatches.length === 1) {
      rows.push({
        key,
        externalName: item.externalName,
        externalPlayerId: item.externalPlayerId,
        teamNames: [...item.teams],
        rolesSeen: [...item.roles],
        status: 'exact_name',
        matchedPlayerId: exactMatches[0].id,
        candidates: [
          {
            player: exactMatches[0],
            score: 1,
            reason: 'Exact normalized name match',
          },
        ],
      });
      continue;
    }

    if (exactMatches.length > 1) {
      rows.push({
        key,
        externalName: item.externalName,
        externalPlayerId: item.externalPlayerId,
        teamNames: [...item.teams],
        rolesSeen: [...item.roles],
        status: 'ambiguous',
        matchedPlayerId: null,
        candidates: exactMatches.map((p) => ({
          player: p,
          score: 1,
          reason: 'Multiple players share exact normalized name',
        })),
      });
      continue;
    }

    // Step 3: Approximate candidates only (NEVER auto-merged)
    const suggestions = includeSuggestions
      ? getCandidatePlayerSuggestions(item.externalName, existingPlayers, 5)
      : [];
    rows.push({
      key,
      externalName: item.externalName,
      externalPlayerId: item.externalPlayerId,
      teamNames: [...item.teams],
      rolesSeen: [...item.roles],
      status: suggestions.length > 0 ? 'ambiguous' : 'unmatched',
      matchedPlayerId: null,
      candidates: suggestions,
    });
  }

  // Sort unmatched/ambiguous first so admin sees items requiring attention immediately
  const rank: Record<PlayerMatchStatus, number> = {
    unmatched: 0,
    ambiguous: 1,
    exact_name: 2,
    exact_external_id: 3,
  };
  return rows.sort((a, b) => rank[a.status] - rank[b.status] || a.externalName.localeCompare(b.externalName));
}
