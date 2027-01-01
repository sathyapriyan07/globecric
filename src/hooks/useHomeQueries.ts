import { useQuery } from '@tanstack/react-query';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';
import type { CricketMatch } from '../types/database';

interface MatchArchiveRow {
  match_date: string | null;
  season: string | null;
}

export function useMatchArchiveSummary() {
  return useQuery({
    queryKey: ['match-archive-summary'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const supabase = getSupabase();
      const years = new Set<string>();
      let matchCount = 0;
      const pageSize = 1000;

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('matches')
          .select('match_date, season')
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) throw new Error(error.message);
        const rows = (data ?? []) as MatchArchiveRow[];
        matchCount += rows.length;
        for (const row of rows) {
          const year = row.match_date?.match(/^(\d{4})/)?.[1] ?? row.season?.match(/(\d{4})/)?.[1];
          if (year) years.add(year);
        }
        if (rows.length < pageSize) break;
      }

      return { matchCount, seasonCount: years.size };
    },
  });
}

export interface HomeStandingRow {
  name: string;
  played: number;
  wins: number;
  losses: number;
  noResults: number;
  points: number;
  netRunRate: number | null;
  logoUrl: string | null;
  colorHex: string;
  shortCode: string;
}

export interface HomeMatchesAndStandings {
  liveMatches: CricketMatch[];
  recentMatches: CricketMatch[];
  upcomingMatches: CricketMatch[];
  standings: HomeStandingRow[];
}

export interface HomePlayerSearchResult {
  id: string;
  name: string;
  role: string;
  nationality: string;
}

export function useHomePlayerSearch(search: string) {
  const term = search.trim().replace(/[%_]/g, '');

  return useQuery<HomePlayerSearchResult[]>({
    queryKey: ['home-player-search', term],
    enabled: isSupabaseConfigured && term.length >= 2,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('players')
        .select('id, name, role, nationality')
        .eq('is_active', true)
        .ilike('name', `%${term}%`)
        .order('name', { ascending: true })
        .limit(6);

      if (error) throw new Error(error.message);
      return (data ?? []) as HomePlayerSearchResult[];
    },
  });
}

function normalizeTeam(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function oversToBalls(overs: string): number {
  const parts = overs.split('.');
  return (parseInt(parts[0], 10) || 0) * 6 + (parseInt(parts[1], 10) || 0);
}

export function useHomeMatchesAndStandings() {
  return useQuery<HomeMatchesAndStandings>({
    queryKey: ['home-matches-standings'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const { data, error } = await sb
        .from('matches')
        .select(
          `id, title, league_id, tournament_id, home_team_name, away_team_name, match_date, match_result,
           winning_team, status, format, match_number, venue, season, series_name,
           player_of_match_name, player_of_match_player_id,
           league:leagues(id, code, name),
           tournament:tournaments(id, name, short_code, format, season),
           home_team:teams!matches_home_team_id_fkey(id, name, short_code, color_hex, logo_url),
           away_team:teams!matches_away_team_id_fkey(id, name, short_code, color_hex, logo_url),
           home_tournament_team:tournament_teams!matches_home_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
           away_tournament_team:tournament_teams!matches_away_tournament_team_id_fkey(id, name, short_code, color_hex, logo_url),
           innings:match_innings(id, innings_number, batting_team_name, bowling_team_name, total_runs, total_wickets, overs, run_rate, target_runs, declared, super_over)`
        )
        .order('match_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) throw new Error(error.message);
      const matches = (data ?? []) as unknown as CricketMatch[];

      const leagueIds = [...new Set(matches.map((match) => match.league_id).filter((id): id is string => Boolean(id)))];
      const tournamentIds = [...new Set(matches.map((match) => match.tournament_id).filter((id): id is string => Boolean(id)))];
      const [leagueTeamsResult, tournamentTeamsResult] = await Promise.all([
        leagueIds.length
          ? sb.from('teams').select('id, league_id, name, short_code, color_hex, logo_url').in('league_id', leagueIds)
          : Promise.resolve({ data: [], error: null }),
        tournamentIds.length
          ? sb.from('tournament_teams').select('id, tournament_id, name, short_code, color_hex, logo_url').in('tournament_id', tournamentIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (leagueTeamsResult.error) throw new Error(leagueTeamsResult.error.message);
      if (tournamentTeamsResult.error) throw new Error(tournamentTeamsResult.error.message);

      const teamMetaByScope = new Map<string, CricketMatch['home_team']>();
      const addTeamMeta = (scopeId: string, team: NonNullable<CricketMatch['home_team']>) => {
        for (const value of [team.name, team.short_code]) {
          const key = `${scopeId}:${normalizeTeam(value)}`;
          if (normalizeTeam(value) && !teamMetaByScope.has(key)) teamMetaByScope.set(key, team);
        }
      };
      for (const team of (leagueTeamsResult.data ?? []) as Array<NonNullable<CricketMatch['home_team']> & { league_id: string }>) {
        addTeamMeta(team.league_id, team);
      }
      for (const team of (tournamentTeamsResult.data ?? []) as Array<NonNullable<CricketMatch['home_tournament_team']> & { tournament_id: string }>) {
        addTeamMeta(team.tournament_id, team);
      }

      const findTeam = (
        match: CricketMatch,
        name: string,
        linkedTeam: CricketMatch['home_team'],
        linkedTournamentTeam: CricketMatch['home_tournament_team']
      ) => {
        if (linkedTeam?.logo_url || linkedTournamentTeam?.logo_url) return linkedTeam?.logo_url ? linkedTeam : linkedTournamentTeam;
        const key = normalizeTeam(name);
        return (match.league_id ? teamMetaByScope.get(`${match.league_id}:${key}`) : undefined)
          ?? (match.tournament_id ? teamMetaByScope.get(`${match.tournament_id}:${key}`) : undefined)
          ?? linkedTeam
          ?? linkedTournamentTeam;
      };
      for (const match of matches) {
        match.home_team = findTeam(match, match.home_team_name, match.home_team, match.home_tournament_team);
        match.away_team = findTeam(match, match.away_team_name, match.away_team, match.away_tournament_team);
      }

      const today = new Date().toISOString().slice(0, 10);
      const liveMatches = matches
        .filter((match) => match.status === 'Live')
        .slice(0, 4);
      const upcomingMatches = matches
        .filter((match) => match.status === 'Scheduled' && match.match_date >= today)
        .sort((a, b) => a.match_date.localeCompare(b.match_date))
        .slice(0, 4);
      const recentMatches = matches
        .filter((m) => m.status === 'Completed' || m.status === 'Abandoned')
        .slice(0, 4);

      // Build standings from all fetched matches
      const teamMap = new Map<string, {
        name: string;
        played: number; wins: number; losses: number; noResults: number;
        runsFor: number; ballsFaced: number; runsAgainst: number; ballsBowled: number;
        logoUrl: string | null; colorHex: string; shortCode: string;
      }>();

      const ensure = (name: string, team: CricketMatch['home_team']) => {
        const key = normalizeTeam(name);
        if (!key) return null;
        if (!teamMap.has(key)) {
          teamMap.set(key, {
            name: name.trim(),
            played: 0, wins: 0, losses: 0, noResults: 0,
            runsFor: 0, ballsFaced: 0, runsAgainst: 0, ballsBowled: 0,
            logoUrl: team?.logo_url ?? null,
            colorHex: team?.color_hex ?? '#475569',
            shortCode: team?.short_code ?? '',
          });
        }

        return teamMap.get(key)!;
      };

      for (const m of matches) {
        const home = ensure(m.home_team_name, m.home_team);
        const away = ensure(m.away_team_name, m.away_team);
        if (m.status !== 'Completed' && m.status !== 'Abandoned') continue;
        if (home) home.played += 1;
        if (away) away.played += 1;
        if (m.status === 'Completed') {
          for (const inn of m.innings ?? []) {
            if (inn.super_over) continue;
            const balls = oversToBalls(inn.overs);
            const bat = teamMap.get(normalizeTeam(inn.batting_team_name));
            const bowl = teamMap.get(normalizeTeam(inn.bowling_team_name));
            if (bat) { bat.runsFor += inn.total_runs; bat.ballsFaced += balls; }
            if (bowl) { bowl.runsAgainst += inn.total_runs; bowl.ballsBowled += balls; }
          }
          const winner = m.winning_team?.trim() ?? '';
          const homeWon = winner && [m.home_team_name, m.home_team?.name, m.home_team?.short_code]
            .some((c) => c && normalizeTeam(c) === normalizeTeam(winner));
          const awayWon = winner && [m.away_team_name, m.away_team?.name, m.away_team?.short_code]
            .some((c) => c && normalizeTeam(c) === normalizeTeam(winner));
          if (homeWon && home && away) { home.wins += 1; away.losses += 1; }
          else if (awayWon && home && away) { away.wins += 1; home.losses += 1; }
          else { if (home) home.noResults += 1; if (away) away.noResults += 1; }
        } else {
          if (home) home.noResults += 1;
          if (away) away.noResults += 1;
        }
      }

      const standings: HomeStandingRow[] = [...teamMap.values()]
        .filter((t) => t.played > 0)
        .map((t) => {
          const rrFor = t.ballsFaced > 0 ? t.runsFor / (t.ballsFaced / 6) : null;
          const rrAgainst = t.ballsBowled > 0 ? t.runsAgainst / (t.ballsBowled / 6) : null;
          return {
            name: t.name,
            played: t.played, wins: t.wins, losses: t.losses, noResults: t.noResults,
            points: t.wins * 2 + t.noResults,
            netRunRate: rrFor !== null && rrAgainst !== null
              ? Number((rrFor - rrAgainst).toFixed(3)) : null,
            logoUrl: t.logoUrl, colorHex: t.colorHex, shortCode: t.shortCode,
          };
        })
        .sort((a, b) =>
          b.points - a.points ||
          (b.netRunRate ?? -Infinity) - (a.netRunRate ?? -Infinity) ||
          a.name.localeCompare(b.name)
        );

      return { liveMatches, recentMatches, upcomingMatches, standings };
    },
  });
}

export type HomeSearchCategory = 'all' | 'players' | 'teams' | 'matches' | 'competitions';

export interface HomeGlobalSearchResult {
  id: string;
  kind: 'player' | 'team' | 'match' | 'appearance' | 'competition';
  title: string;
  detail: string;
  stats?: string;
  href: string;
  imageUrl?: string | null;
}

function oneRelated<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function makeSearchPattern(term: string): string {
  return `%${term.replace(/[%_*(),]/g, '').trim()}%`;
}

export function useHomeGlobalSearch(search: string, category: HomeSearchCategory) {
  const term = search.trim().replace(/[%_*(),]/g, '').slice(0, 80);

  return useQuery<HomeGlobalSearchResult[]>({
    queryKey: ['home-global-search', term, category],
    enabled: isSupabaseConfigured && term.length >= 2,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const pattern = makeSearchPattern(term);
      const tasks: Array<Promise<HomeGlobalSearchResult[]>> = [];
      const wants = (kind: HomeSearchCategory) => category === 'all' || category === kind;

      if (wants('players')) {
        tasks.push((async () => {
          const { data, error } = await sb
            .from('players')
            .select('id, name, full_name, role, nationality, image_url, t20_matches, t20_runs, t20_wickets, team:teams!players_team_id_fkey(name, short_code)')
            .eq('is_active', true)
            .or(`name.ilike.${pattern},full_name.ilike.${pattern}`)
            .order('name', { ascending: true })
            .limit(5);
          if (error) throw new Error(error.message);

          const players = (data ?? []) as Array<{
            id: string;
            name: string;
            full_name: string | null;
            role: string;
            nationality: string;
            image_url: string | null;
            t20_matches: number;
            t20_runs: number;
            t20_wickets: number;
            team: { name: string; short_code: string } | Array<{ name: string; short_code: string }> | null;
          }>;
          if (players.length === 0) return [];

          const { data: playerTeams, error: teamError } = await sb
            .from('player_teams')
            .select('player_id, team:teams(name, short_code)')
            .in('player_id', players.map((player) => player.id))
            .order('team_id', { ascending: true });
          if (teamError) throw new Error(teamError.message);

          const teamNames = new Map<string, Set<string>>();
          for (const row of (playerTeams ?? []) as Array<{
            player_id: string;
            team: { name: string; short_code: string } | Array<{ name: string; short_code: string }> | null;
          }>) {
            const team = oneRelated(row.team);
            if (!team) continue;
            const names = teamNames.get(row.player_id) ?? new Set<string>();
            names.add(team.short_code || team.name);
            teamNames.set(row.player_id, names);
          }

          return players.map((player) => {
            const primaryTeam = oneRelated(player.team);
            const playedFor = [...(teamNames.get(player.id) ?? new Set<string>())];
            if (playedFor.length === 0 && primaryTeam) playedFor.push(primaryTeam.short_code || primaryTeam.name);
            const stats = [
              player.t20_matches > 0 ? `${player.t20_matches} T20 matches` : '',
              player.t20_runs > 0 ? `${player.t20_runs} runs` : '',
              player.t20_wickets > 0 ? `${player.t20_wickets} wickets` : '',
            ].filter(Boolean).join(' · ');
            return {
              id: player.id,
              kind: 'player' as const,
              title: player.full_name?.trim() || player.name,
              detail: [player.role, player.nationality, playedFor.length ? `Teams ${playedFor.slice(0, 3).join(', ')}` : '']
                .filter(Boolean)
                .join(' · '),
              stats,
              href: `/players/${player.id}`,
              imageUrl: player.image_url,
            };
          });
        })());
      }

      if (wants('teams')) {
        tasks.push((async () => {
          const { data, error } = await sb
            .from('teams')
            .select('id, name, short_code, logo_url, league:leagues(code, name)')
            .eq('is_active', true)
            .or(`name.ilike.${pattern},short_code.ilike.${pattern}`)
            .order('name', { ascending: true })
            .limit(5);
          if (error) throw new Error(error.message);
          return ((data ?? []) as Array<{
            id: string;
            name: string;
            short_code: string;
            logo_url: string | null;
            league: { code: string; name: string } | Array<{ code: string; name: string }> | null;
          }>).map((team) => {
            const league = oneRelated(team.league);
            return {
              id: team.id,
              kind: 'team' as const,
              title: team.name,
              detail: [team.short_code, league?.code].filter(Boolean).join(' · '),
              href: `/teams/${team.id}`,
              imageUrl: team.logo_url,
            };
          });
        })());
      }

      if (wants('competitions')) {
        tasks.push((async () => {
          const [leaguesResult, tournamentsResult] = await Promise.all([
            sb.from('leagues')
              .select('id, code, name, country, season, format, logo_url')
              .eq('is_active', true)
              .or(`name.ilike.${pattern},code.ilike.${pattern}`)
              .order('name', { ascending: true })
              .limit(5),
            sb.from('tournaments')
              .select('id, name, short_code, format, season, teams:tournament_teams(short_code)')
              .eq('is_active', true)
              .or(`name.ilike.${pattern},short_code.ilike.${pattern}`)
              .order('name', { ascending: true })
              .limit(5),
          ]);
          if (leaguesResult.error) throw new Error(leaguesResult.error.message);
          if (tournamentsResult.error) throw new Error(tournamentsResult.error.message);

          const leagues = ((leaguesResult.data ?? []) as Array<{
            id: string; code: string; name: string; country: string; season: string; format: string; logo_url: string | null;
          }>).map((league) => ({
            id: league.id,
            kind: 'competition' as const,
            title: league.name,
            detail: [league.code, league.country, league.season, league.format].filter(Boolean).join(' · '),
            href: `/leagues/${encodeURIComponent(league.code)}`,
            imageUrl: league.logo_url,
          }));
          const tournaments = ((tournamentsResult.data ?? []) as Array<{
            id: string; name: string; short_code: string; format: string; season: string;
            teams: Array<{ short_code: string }>;
          }>).map((tournament) => ({
            id: tournament.id,
            kind: 'competition' as const,
            title: tournament.name,
            detail: [tournament.short_code, tournament.season, tournament.format, `${tournament.teams.length} teams`]
              .filter(Boolean)
              .join(' · '),
            href: '/leagues',
          }));
          return [...leagues, ...tournaments].slice(0, 6);
        })());
      }

      if (wants('matches')) {
        tasks.push((async () => {
          const [matchesResult, appearancesResult] = await Promise.all([
            sb.from('matches')
              .select('id, title, home_team_name, away_team_name, match_date, format, league:leagues(code, name), tournament:tournaments(short_code, name)')
              .or(`title.ilike.${pattern},home_team_name.ilike.${pattern},away_team_name.ilike.${pattern}`)
              .order('match_date', { ascending: false })
              .limit(5),
            sb.from('match_batting')
              .select('player_name, runs, balls, match:matches!inner(id, home_team_name, away_team_name, match_date, format, league:leagues(code, name), tournament:tournaments(short_code, name))')
              .ilike('player_name', pattern)
              .order('match_id', { ascending: false })
              .limit(12),
          ]);
          if (matchesResult.error) throw new Error(matchesResult.error.message);
          if (appearancesResult.error) throw new Error(appearancesResult.error.message);

          const matches = ((matchesResult.data ?? []) as Array<{
            id: string; title: string; home_team_name: string; away_team_name: string; match_date: string; format: string;
            league: { code: string; name: string } | Array<{ code: string; name: string }> | null;
            tournament: { short_code: string; name: string } | Array<{ short_code: string; name: string }> | null;
          }>).map((match) => {
            const competition = oneRelated(match.league) ?? oneRelated(match.tournament);
            return {
              id: match.id,
              kind: 'match' as const,
              title: match.title || `${match.home_team_name} v ${match.away_team_name}`,
              detail: [match.format, match.match_date, competition?.name].filter(Boolean).join(' · '),
              href: `/matches/${match.id}`,
            };
          });

          const appearanceRows = ((appearancesResult.data ?? []) as Array<{
            player_name: string; runs: number; balls: number;
            match: {
              id: string; home_team_name: string; away_team_name: string; match_date: string; format: string;
              league: { code: string; name: string } | Array<{ code: string; name: string }> | null;
              tournament: { short_code: string; name: string } | Array<{ short_code: string; name: string }> | null;
            } | Array<{
              id: string; home_team_name: string; away_team_name: string; match_date: string; format: string;
              league: { code: string; name: string } | Array<{ code: string; name: string }> | null;
              tournament: { short_code: string; name: string } | Array<{ short_code: string; name: string }> | null;
            }>;
          }>).map((row) => ({ ...row, match: oneRelated(row.match) }))
            .filter((row): row is typeof row & { match: NonNullable<typeof row.match> } => Boolean(row.match))
            .sort((a, b) => b.match.match_date.localeCompare(a.match.match_date));
          const appearancesByPlayerMatch = new Map<string, (typeof appearanceRows)[number]>();
          for (const row of appearanceRows) {
            const key = `${row.match.id}-${row.player_name.trim().toLowerCase()}`;
            const existing = appearancesByPlayerMatch.get(key);
            if (existing) {
              existing.runs += Number(row.runs) || 0;
              existing.balls += Number(row.balls) || 0;
            } else {
              appearancesByPlayerMatch.set(key, {
                ...row,
                runs: Number(row.runs) || 0,
                balls: Number(row.balls) || 0,
              });
            }
          }
          const appearances = [...appearancesByPlayerMatch.values()]
            .sort((a, b) => b.match.match_date.localeCompare(a.match.match_date))
            .slice(0, 5)
            .map((row) => {
              const competition = oneRelated(row.match.league) ?? oneRelated(row.match.tournament);
              return {
                id: `${row.match.id}-${row.player_name.trim().toLowerCase()}`,
                kind: 'appearance' as const,
                title: `${row.match.home_team_name} v ${row.match.away_team_name}`,
                detail: `${row.player_name}: ${row.runs} (${row.balls}) · ${competition?.name ?? row.match.format}`,
                href: `/matches/${row.match.id}`,
              };
            });
          return [...matches, ...appearances];
        })());
      }

      return (await Promise.all(tasks)).flat();
    },
  });
}

export interface HomeArchiveStats {
  matches: number;
  players: number;
  teams: number;
  competitions: number;
}

export function useHomeArchiveStats() {
  return useQuery<HomeArchiveStats>({
    queryKey: ['home-archive-stats'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const [matches, players, teams, leagues, tournaments] = await Promise.all([
        sb.from('matches').select('id', { count: 'exact', head: true }),
        sb.from('players').select('id', { count: 'exact', head: true }).eq('is_active', true),
        sb.from('teams').select('id', { count: 'exact', head: true }).eq('is_active', true),
        sb.from('leagues').select('id', { count: 'exact', head: true }).eq('is_active', true),
        sb.from('tournaments').select('id', { count: 'exact', head: true }).eq('is_active', true),
      ]);
      for (const result of [matches, players, teams, leagues, tournaments]) {
        if (result.error) throw new Error(`Could not load archive totals: ${result.error.message}`);
      }
      return {
        matches: matches.count ?? 0,
        players: players.count ?? 0,
        teams: teams.count ?? 0,
        competitions: (leagues.count ?? 0) + (tournaments.count ?? 0),
      };
    },
  });
}

export interface HomeFeaturedPlayer {
  id: string;
  name: string;
  nationality: string;
  role: string;
  image_url: string | null;
  card_image_url: string | null;
  overall_rating: number | null;
  t20_runs: number;
  t20_wickets: number;
  team: { name: string; short_code: string } | null;
}

export function useHomeFeaturedPlayers() {
  return useQuery<HomeFeaturedPlayer[]>({
    queryKey: ['home-featured-players'],
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const baseColumns =
        'id, name, nationality, role, image_url, overall_rating, t20_runs, t20_wickets, team:teams!players_team_id_fkey(name, short_code)';
      const withCardImage = await getSupabase()
        .from('players')
        .select(
          'id, name, nationality, role, image_url, card_image_url, overall_rating, t20_runs, t20_wickets, team:teams!players_team_id_fkey(name, short_code)'
        )
        .eq('is_active', true)
        .order('overall_rating', { ascending: false })
        .order('t20_runs', { ascending: false })
        .limit(8);
      let data: unknown[] | null = withCardImage.data;
      let errorMessage = withCardImage.error?.message;

      if (errorMessage?.toLowerCase().includes('card_image_url')) {
        const fallback = await getSupabase()
          .from('players')
          .select(baseColumns)
          .eq('is_active', true)
          .order('overall_rating', { ascending: false })
          .order('t20_runs', { ascending: false })
          .limit(8);
        data = fallback.data;
        errorMessage = fallback.error?.message;
      }

      if (errorMessage) throw new Error(errorMessage);
      return ((data ?? []) as Array<Omit<HomeFeaturedPlayer, 'team'> & {
        card_image_url?: string | null;
        team: HomeFeaturedPlayer['team'] | HomeFeaturedPlayer['team'][];
      }>).map((player) => ({
        ...player,
        card_image_url: player.card_image_url ?? null,
        team: oneRelated(player.team),
      }));
    },
  });
}

export interface HomeRecord {
  id: string;
  label: string;
  value: string;
  holder: string;
  detail: string;
  href: string;
}

export function useHomeRecords() {
  return useQuery<HomeRecord[]>({
    queryKey: ['home-records'],
    enabled: isSupabaseConfigured,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const [highestScore, mostCenturies, mostWickets, highestTeamTotal] = await Promise.all([
        sb.from('match_batting')
          .select('match_id, player_id, player_name, runs, balls, match:matches!inner(id, format, home_team_name, away_team_name)')
          .in('match.format', ['T20', 'T20I'])
          .order('runs', { ascending: false })
          .limit(1)
          .maybeSingle(),
        sb.from('players')
          .select('id, name, t20_100s')
          .gt('t20_100s', 0)
          .order('t20_100s', { ascending: false })
          .order('name', { ascending: true })
          .limit(1)
          .maybeSingle(),
        sb.from('players')
          .select('id, name, t20_wickets')
          .gt('t20_wickets', 0)
          .order('t20_wickets', { ascending: false })
          .order('name', { ascending: true })
          .limit(1)
          .maybeSingle(),
        sb.from('match_innings')
          .select('match_id, total_runs, total_wickets, batting_team_name, match:matches!inner(id, format, home_team_name, away_team_name)')
          .in('match.format', ['T20', 'T20I'])
          .eq('super_over', false)
          .order('total_runs', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      for (const result of [highestScore, mostCenturies, mostWickets, highestTeamTotal]) {
        if (result.error) throw new Error(`Could not load archive records: ${result.error.message}`);
      }

      const score = highestScore.data as {
        match_id: string; player_id: string | null; player_name: string; runs: number; balls: number;
        match: { home_team_name: string; away_team_name: string } | Array<{ home_team_name: string; away_team_name: string }>;
      } | null;
      const centuryHolder = mostCenturies.data as { id: string; name: string; t20_100s: number } | null;
      const wicketHolder = mostWickets.data as { id: string; name: string; t20_wickets: number } | null;
      const teamTotal = highestTeamTotal.data as {
        match_id: string; total_runs: number; total_wickets: number; batting_team_name: string;
        match: { home_team_name: string; away_team_name: string } | Array<{ home_team_name: string; away_team_name: string }>;
      } | null;
      const scoreMatch = score ? oneRelated(score.match) : null;
      const totalMatch = teamTotal ? oneRelated(teamTotal.match) : null;
      return [
        ...(score && scoreMatch ? [{
          id: 'highest-score',
          label: 'Highest individual score',
          value: `${score.runs}${score.balls > 0 ? ` (${score.balls})` : ''}`,
          holder: score.player_name,
          detail: `${scoreMatch.home_team_name} v ${scoreMatch.away_team_name}`,
          href: score.player_id ? `/players/${score.player_id}` : `/matches/${score.match_id}`,
        }] : []),
        ...(centuryHolder ? [{
          id: 'centuries',
          label: 'Most T20 centuries',
          value: String(centuryHolder.t20_100s),
          holder: centuryHolder.name,
          detail: 'T20 hundreds',
          href: `/players/${centuryHolder.id}`,
        }] : []),
        ...(wicketHolder ? [{
          id: 'wickets',
          label: 'Most T20 wickets',
          value: String(wicketHolder.t20_wickets),
          holder: wicketHolder.name,
          detail: 'Career wickets',
          href: `/players/${wicketHolder.id}`,
        }] : []),
        ...(teamTotal && totalMatch ? [{
          id: 'team-total',
          label: 'Highest team total',
          value: `${teamTotal.total_runs}/${teamTotal.total_wickets}`,
          holder: teamTotal.batting_team_name,
          detail: `${totalMatch.home_team_name} v ${totalMatch.away_team_name}`,
          href: `/matches/${teamTotal.match_id}`,
        }] : []),
      ];
    },
  });
}
