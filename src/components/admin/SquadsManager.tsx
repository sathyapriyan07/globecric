import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControl,
  InputLabel,
  List,
  ListItem,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTeams } from '../../hooks/useQueries';
import { getSupabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  fetchWikipediaPlayerInfo,
  searchWikipediaArticles,
  type WikipediaSearchResult,
} from '../../lib/wikipediaPlayerInfo';
import {
  fetchWikipediaTeamSquad,
  type WikipediaSquadPlayer,
} from '../../lib/wikipediaTeamSquad';

interface SquadPlayer {
  id: string;
  name: string;
  role: string;
  nationality: string;
  is_active: boolean;
}

interface TeamPlayerSeasons {
  player_id: string;
  seasons: number[];
}

interface TeamMatchResultYear {
  season: string | null;
  match_date: string | null;
  status: string | null;
  match_result: string | null;
  winning_team: string | null;
}

interface SquadImportCandidate {
  name: string;
  title: string;
  existingPlayerId: string | null;
  existingPlayerName?: string;
  selected: boolean;
  role?: 'WK' | 'BAT' | 'AR' | 'BOWL';
  nationality?: string;
  fullName?: string;
}

function quotePostgrestValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function getMatchResultYear(match: TeamMatchResultYear): number | null {
  if (
    match.status !== 'Completed' &&
    !match.match_result?.trim() &&
    !match.winning_team?.trim()
  ) {
    return null;
  }
  const year = (match.match_date ?? '').match(/^(\d{4})/) ??
    (match.season ?? '').match(/(\d{4})/);
  return year ? Number(year[1]) : null;
}

function normalizePlayerName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function playerNameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

function findExistingPlayer(
  candidate: WikipediaSquadPlayer,
  players: SquadPlayer[]
): SquadPlayer | null {
  const candidates = [candidate.title, candidate.name].map(normalizePlayerName);
  for (const player of players) {
    const playerNames = [player.name];
    if (normalizePlayerName(player.name).length > 0) {
      for (const candidateKey of candidates) {
        if (normalizePlayerName(player.name) === candidateKey) return player;
      }
    }
  }

  const candidateTokens = [...new Set(playerNameTokens(candidate.title))]
    .filter((token) => token.length > 1);
  if (candidateTokens.length === 0) return null;

  let bestMatch: { player: SquadPlayer; score: number } | null = null;
  for (const player of players) {
    const playerTokens = [...new Set(playerNameTokens(player.name))]
      .filter((token) => token.length > 1);
    if (playerTokens.length === 0) continue;

    const candidateSet = new Set(candidateTokens);
    const playerSet = new Set(playerTokens);
    const shared = [...candidateSet].filter((token) => playerSet.has(token)).length;
    let score =
      (shared * 2) /
      (candidateSet.size + playerSet.size);

    if (
      candidateTokens.length > 1 &&
      playerTokens.length > 1 &&
      candidateTokens[candidateTokens.length - 1] ===
        playerTokens[playerTokens.length - 1] &&
      candidateTokens[0][0] === playerTokens[0][0]
    ) {
      score = 1;
    }

    if (
      score >= 0.75 &&
      (!bestMatch || score > bestMatch.score)
    ) {
      bestMatch = { player, score };
    }
  }
  return bestMatch?.player ?? null;
}

export function SquadsManager() {
  const queryClient = useQueryClient();
  const { data: teams = [], isLoading: teamsLoading, isError: teamsError, error: teamsLoadError } =
    useTeams(undefined, false);
  const [teamId, setTeamId] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [search, setSearch] = useState('');
  const [deferredSearch, setDeferredSearch] = useState('');
  const [playerPageIndex, setPlayerPageIndex] = useState(0);
  const [draftPlayerIds, setDraftPlayerIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [wikipediaOpen, setWikipediaOpen] = useState(false);
  const [wikipediaSearchQuery, setWikipediaSearchQuery] = useState('');
  const [wikipediaSearchResults, setWikipediaSearchResults] = useState<WikipediaSearchResult[]>([]);
  const [wikipediaSelectedTitle, setWikipediaSelectedTitle] = useState('');
  const [wikipediaCandidates, setWikipediaCandidates] = useState<SquadImportCandidate[]>([]);
  const [wikipediaSearching, setWikipediaSearching] = useState(false);
  const [wikipediaLoadingCandidates, setWikipediaLoadingCandidates] = useState(false);
  const [wikipediaImporting, setWikipediaImporting] = useState(false);
  const [wikipediaNotice, setWikipediaNotice] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const wikipediaSearchRequestId = useRef(0);
  const wikipediaCandidateRequestId = useRef(0);
  const {
    data: playerPages,
    isLoading: playersLoading,
    isError: playersError,
    error: playersLoadError,
    hasNextPage: hasMorePlayers,
    fetchNextPage: fetchMorePlayers,
    isFetchingNextPage: fetchingMorePlayers,
  } = useInfiniteQuery<SquadPlayer[]>({
    queryKey: ['admin-squad-players', deferredSearch],
    enabled: isSupabaseConfigured && Boolean(deferredSearch),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const supabase = getSupabase();
      const pageSize = 100;
      const offset = typeof pageParam === 'number' ? pageParam : 0;
      let query = supabase
        .from('players')
        .select('id, name, role, nationality, is_active')
        .order('name')
        .order('id')
        .range(offset, offset + pageSize - 1);

      if (deferredSearch) {
        const pattern = quotePostgrestValue(`%${escapeLikePattern(deferredSearch)}%`);
        query = query.or(
          `name.ilike.${pattern},nationality.ilike.${pattern},role.ilike.${pattern}`
        );
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return (data ?? []) as SquadPlayer[];
    },
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === 100 ? pages.length * 100 : undefined,
  });
  const selectedPlayerIds = useMemo(
    () => [...draftPlayerIds].sort(),
    [draftPlayerIds]
  );
  const {
    data: selectedPlayers = [],
    isLoading: selectedPlayersLoading,
    isError: selectedPlayersError,
    error: selectedPlayersLoadError,
  } = useQuery<SquadPlayer[]>({
    queryKey: ['admin-squad-selected-players', selectedPlayerIds],
    enabled: isSupabaseConfigured && selectedPlayerIds.length > 0,
    queryFn: async () => {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('players')
        .select('id, name, role, nationality, is_active')
        .in('id', selectedPlayerIds)
        .order('name');
      if (error) throw new Error(error.message);
      return (data ?? []) as SquadPlayer[];
    },
  });
  const players = useMemo(() => playerPages?.pages.flat() ?? [], [playerPages]);

  useEffect(() => {
    const timer = setTimeout(() => setDeferredSearch(search.trim().toLowerCase()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPlayerPageIndex(0);
  }, [deferredSearch]);

  useEffect(() => {
    if (!teamId && teams.length > 0) setTeamId(teams[0].id);
  }, [teamId, teams]);

  const selectedTeam = teams.find((team) => team.id === teamId);
  const {
    data: teamSeasonRows = [],
    isLoading: seasonsLoading,
    error: seasonsLoadError,
  } = useQuery<TeamPlayerSeasons[]>({
    queryKey: ['admin-squad-team-seasons', teamId],
    enabled: isSupabaseConfigured && Boolean(teamId),
    queryFn: async () => {
      const supabase = getSupabase();
      const pageSize = 1000;
      const allRows: TeamPlayerSeasons[] = [];

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('player_teams')
          .select('player_id, seasons')
          .eq('team_id', teamId)
          .order('player_id')
          .range(from, from + pageSize - 1);
        if (error) throw new Error(error.message);
        allRows.push(
          ...((data ?? []).map((row) => ({
            player_id: String(row.player_id),
            seasons: Array.isArray(row.seasons)
              ? row.seasons.filter((value): value is number => typeof value === 'number')
              : [],
          })) as TeamPlayerSeasons[])
        );
        if ((data ?? []).length < pageSize) break;
      }

      return allRows;
    },
  });

  const {
    data: teamMatchResultRows = [],
    isLoading: matchYearsLoading,
    error: matchYearsLoadError,
  } = useQuery<TeamMatchResultYear[]>({
    queryKey: [
      'admin-squad-match-result-years',
      teamId,
      selectedTeam?.name,
      selectedTeam?.short_code,
    ],
    enabled: isSupabaseConfigured && Boolean(teamId && selectedTeam),
    queryFn: async () => {
      if (!selectedTeam) return [];
      const supabase = getSupabase();
      const pageSize = 1000;
      const teamNames = [...new Set([selectedTeam.name, selectedTeam.short_code].filter(Boolean))];
      const teamFilters = [
        `home_team_id.eq.${teamId}`,
        `away_team_id.eq.${teamId}`,
        ...teamNames.flatMap((name) => [
          `home_team_name.ilike.${quotePostgrestValue(name)}`,
          `away_team_name.ilike.${quotePostgrestValue(name)}`,
        ]),
      ];
      const allRows: TeamMatchResultYear[] = [];

      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('matches')
          .select('season, match_date, status, match_result, winning_team')
          .or(teamFilters.join(','))
          .order('id')
          .range(from, from + pageSize - 1);
        if (error) throw new Error(error.message);
        allRows.push(...((data ?? []) as TeamMatchResultYear[]));
        if ((data ?? []).length < pageSize) break;
      }

      return allRows;
    },
  });

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const match of teamMatchResultRows) {
      const matchYear = getMatchResultYear(match);
      if (matchYear !== null) years.add(matchYear);
    }
    return [...years].sort((a, b) => b - a);
  }, [teamMatchResultRows]);
  const seasonsByPlayer = useMemo(
    () => new Map(teamSeasonRows.map((row) => [row.player_id, row.seasons])),
    [teamSeasonRows]
  );
  const currentSquadIds = useMemo(() => {
    if (!teamId || typeof year !== 'number') return [];
    return teamSeasonRows
      .filter((row) => row.seasons.includes(year))
      .map((row) => row.player_id);
  }, [teamId, teamSeasonRows, year]);

  useEffect(() => {
    if (matchYearsLoading || seasonsLoading) return;
    if (availableYears.length === 0) {
      setYear('');
    } else if (typeof year !== 'number' || !availableYears.includes(year)) {
      setYear(availableYears[0]);
    }
  }, [availableYears, matchYearsLoading, seasonsLoading, year]);

  useEffect(() => {
    setDraftPlayerIds(currentSquadIds);
  }, [currentSquadIds]);

  const draftSet = useMemo(() => new Set(draftPlayerIds), [draftPlayerIds]);
  const currentSet = useMemo(() => new Set(currentSquadIds), [currentSquadIds]);
  const hasChanges =
    draftSet.size !== currentSet.size || [...draftSet].some((id) => !currentSet.has(id));
  const visiblePlayers = players.slice(playerPageIndex * 100, (playerPageIndex + 1) * 100);
  const hasLoadedNextPlayerPage = (playerPageIndex + 1) * 100 < players.length;

  const togglePlayer = (playerId: string) => {
    setSaveError(null);
    setSaveNotice(null);
    setDraftPlayerIds((current) => {
      const next = new Set(current);
      if (next.has(playerId)) next.delete(playerId);
      else next.add(playerId);
      return [...next];
    });
  };

  const saveSquad = async () => {
    if (!teamId || typeof year !== 'number' || saving || !hasChanges) return;
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    const selected = new Set(draftPlayerIds);
    const upserts: Array<{ player_id: string; team_id: string; seasons: number[] }> = [];
    const deletePlayerIds: string[] = [];

    for (const playerId of selected) {
      if (currentSet.has(playerId)) continue;
      const existingSeasons = seasonsByPlayer.get(playerId) ?? [];
      const seasons = [...new Set([...existingSeasons, year])].sort((a, b) => a - b);
      upserts.push({ player_id: playerId, team_id: teamId, seasons });
    }

    for (const playerId of currentSet) {
      if (selected.has(playerId)) continue;
      const seasons = (seasonsByPlayer.get(playerId) ?? []).filter(
        (existingYear) => existingYear !== year
      );
      if (seasons.length > 0) {
        upserts.push({ player_id: playerId, team_id: teamId, seasons });
      } else {
        deletePlayerIds.push(playerId);
      }
    }

    try {
      const supabase = getSupabase();
      if (upserts.length > 0) {
        const { error } = await supabase
          .from('player_teams')
          .upsert(upserts, { onConflict: 'player_id,team_id' });
        if (error) throw new Error(error.message);
      }
      if (deletePlayerIds.length > 0) {
        const { error } = await supabase
          .from('player_teams')
          .delete()
          .eq('team_id', teamId)
          .in('player_id', deletePlayerIds);
        if (error) throw new Error(error.message);
      }

      await queryClient.invalidateQueries({ queryKey: ['admin-squad-team-seasons', teamId] });
      await queryClient.invalidateQueries({ queryKey: ['players'] });
      setSaveNotice(`Saved ${draftSet.size} player${draftSet.size === 1 ? '' : 's'} for ${year}.`);
    } catch (error) {
      await queryClient.invalidateQueries({ queryKey: ['admin-squad-team-seasons', teamId] });
      await queryClient.invalidateQueries({ queryKey: ['players'] });
      const message = error instanceof Error ? error.message : 'Unable to save this squad.';
      setSaveError(
        /player_teams|seasons/i.test(message)
          ? `${message} Confirm migrations 008_player_teams.sql and 021_player_team_seasons.sql are applied.`
          : message
      );
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (wikipediaOpen) {
      setWikipediaSearchQuery(
        `${selectedTeam?.name ?? ''}${typeof year === 'number' ? ` ${year}` : ''}`.trim()
      );
    }
  }, [wikipediaOpen, selectedTeam?.name, year]);

  const searchWikipediaSquad = async () => {
    const query = wikipediaSearchQuery.trim();
    if (!query) {
      setWikipediaNotice({ type: 'error', text: 'Enter a team and season to search Wikipedia.' });
      return;
    }

    const requestId = ++wikipediaSearchRequestId.current;
    wikipediaCandidateRequestId.current += 1;
    setWikipediaSearching(true);
    setWikipediaSearchResults([]);
    setWikipediaSelectedTitle('');
    setWikipediaCandidates([]);
    setWikipediaNotice(null);
    try {
      const results = await searchWikipediaArticles(query);
      if (requestId !== wikipediaSearchRequestId.current) return;
      setWikipediaSearchResults(results);
      if (results.length === 0) {
        setWikipediaNotice({
          type: 'info',
          text: `No Wikipedia articles matched "${query}".`,
        });
      }
    } catch (error) {
      if (requestId !== wikipediaSearchRequestId.current) return;
      setWikipediaNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not search Wikipedia.',
      });
    } finally {
      if (requestId === wikipediaSearchRequestId.current) setWikipediaSearching(false);
    }
  };

  const loadWikipediaSquad = async (title: string) => {
    const requestId = ++wikipediaCandidateRequestId.current;
    setWikipediaSelectedTitle(title);
    setWikipediaCandidates([]);
    setWikipediaLoadingCandidates(true);
    setWikipediaNotice(null);
    try {
      const [names, supabase] = await Promise.all([
        fetchWikipediaTeamSquad(title),
        Promise.resolve(getSupabase()),
      ]);

      const allPlayers: SquadPlayer[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from('players')
          .select('id, name, role, nationality, is_active')
          .order('name')
          .range(from, from + pageSize - 1);
        if (error) throw new Error(error.message);
        allPlayers.push(...((data ?? []) as SquadPlayer[]));
        if ((data ?? []).length < pageSize) break;
      }
      if (requestId !== wikipediaCandidateRequestId.current) return;

      const byName = new Map(
        allPlayers.map((player) => [normalizePlayerName(player.name), player])
      );
      const initialCandidates = names.map((candidate) => {
        const exact =
          byName.get(normalizePlayerName(candidate.title)) ??
          byName.get(normalizePlayerName(candidate.name));
        const existing = exact ?? findExistingPlayer(candidate, allPlayers);
        return {
          name: candidate.name,
          title: candidate.title,
          existingPlayerId: existing?.id ?? null,
          existingPlayerName: existing?.name,
          selected: true,
        };
      });
      setWikipediaCandidates(initialCandidates);

      void Promise.all(
        initialCandidates.map(async (candidate) => {
          if (candidate.existingPlayerId) return candidate;
          try {
            const details = await fetchWikipediaPlayerInfo(candidate.title);
            return {
              ...candidate,
              name: candidate.name,
              title: candidate.title,
              fullName: details.fullName,
              role: details.role ?? undefined,
              nationality: details.nationality ?? undefined,
            };
          } catch {
            return candidate;
          }
        })
      ).then((enrichedCandidates) => {
        if (requestId === wikipediaCandidateRequestId.current) {
          setWikipediaCandidates(enrichedCandidates);
        }
      });
    } catch (error) {
      if (requestId !== wikipediaCandidateRequestId.current) return;
      setWikipediaNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not read the squad from Wikipedia.',
      });
    } finally {
      if (requestId === wikipediaCandidateRequestId.current) {
        setWikipediaLoadingCandidates(false);
      }
    }
  };

  const importWikipediaSquad = async () => {
    const selected = wikipediaCandidates.filter((candidate) => candidate.selected);
    if (!teamId || typeof year !== 'number') {
      setWikipediaNotice({ type: 'error', text: 'Select a team and season first.' });
      return;
    }
    if (selected.length === 0) {
      setWikipediaNotice({ type: 'error', text: 'Select at least one player to import.' });
      return;
    }

    setWikipediaImporting(true);
    setWikipediaNotice(null);
    try {
      const supabase = getSupabase();
      const importedIds: string[] = [];
      let createdCount = 0;

      for (const candidate of selected) {
        if (candidate.existingPlayerId) {
          importedIds.push(candidate.existingPlayerId);
          continue;
        }

        const { data, error } = await supabase
          .from('players')
          .insert({
            team_id: teamId,
            league_id: selectedTeam?.league_id ?? null,
            name: candidate.fullName || candidate.title || candidate.name,
            role: candidate.role ?? 'BAT',
            nationality: candidate.nationality || 'Unknown',
            is_overseas: false,
            credits: 8.5,
            is_active: true,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        if (data?.id) {
          importedIds.push(String(data.id));
          createdCount += 1;
        }
      }

      setDraftPlayerIds((current) =>
        [...new Set([...current, ...importedIds])]
      );
      setSaveError(null);
      setSaveNotice(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-squad-selected-players'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-squad-players'] });
      await queryClient.invalidateQueries({ queryKey: ['players'] });
      setWikipediaNotice({
        type: 'success',
        text: `Imported ${importedIds.length} player${importedIds.length === 1 ? '' : 's'}${
          createdCount > 0 ? ` (${createdCount} newly created)` : ''
        } to the draft. Click Save squad to apply it.`,
      });
    } catch (error) {
      setWikipediaNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not import the Wikipedia squad.',
      });
    } finally {
      setWikipediaImporting(false);
    }
  };

  const loading = teamsLoading || seasonsLoading || matchYearsLoading;
  const loadError = teamsError
    ? teamsLoadError
    : playersError
      ? playersLoadError
      : selectedPlayersError
        ? selectedPlayersLoadError
        : seasonsLoadError ?? matchYearsLoadError;

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="h5">Team squads</Typography>
        <Typography color="text.secondary">
          Select a team and year, then choose the players in that season&apos;s squad.
        </Typography>
      </Box>

      {loadError && (
        <Alert severity="error">
          {loadError instanceof Error ? loadError.message : 'Unable to load teams and players.'}
        </Alert>
      )}
      {saveError && <Alert severity="error">{saveError}</Alert>}
      {saveNotice && <Alert severity="success">{saveNotice}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControl fullWidth>
              <InputLabel id="squad-team-label">Team</InputLabel>
              <Select
                labelId="squad-team-label"
                label="Team"
                value={teamId}
                onChange={(event) => {
                  setTeamId(event.target.value);
                  setYear('');
                  setSaveError(null);
                  setSaveNotice(null);
                  setWikipediaCandidates([]);
                  setWikipediaSearchResults([]);
                  setWikipediaSelectedTitle('');
                  setWikipediaNotice(null);
                }}
              >
                {teams.map((team) => (
                  <MenuItem key={team.id} value={team.id}>
                    {team.name} ({team.short_code})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl sx={{ width: { xs: '100%', sm: 180 } }}>
              <InputLabel id="squad-year-label">Season year</InputLabel>
              <Select
                labelId="squad-year-label"
                label="Season year"
                value={year}
                disabled={availableYears.length === 0 || matchYearsLoading || seasonsLoading}
                onChange={(event) => {
                  setYear(Number(event.target.value));
                  setSaveError(null);
                  setSaveNotice(null);
                  setWikipediaCandidates([]);
                  setWikipediaSearchResults([]);
                  setWikipediaSelectedTitle('');
                  setWikipediaNotice(null);
                }}
              >
                {availableYears.map((availableYear) => (
                  <MenuItem key={availableYear} value={availableYear}>
                    {availableYear}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button
              variant="outlined"
              sx={{ alignSelf: { xs: 'stretch', sm: 'center' }, whiteSpace: 'nowrap' }}
              onClick={() => setWikipediaOpen((open) => !open)}
              disabled={!teamId || typeof year !== 'number'}
            >
              {wikipediaOpen ? 'Hide Wikipedia import' : 'Import from Wikipedia'}
            </Button>
          </Stack>

          {wikipediaOpen && (
            <Box sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                Import squad from Wikipedia
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                Search for a team season article, then review names before adding them to the squad draft.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  size="small"
                  fullWidth
                  label="Wikipedia team and season"
                  value={wikipediaSearchQuery}
                  onChange={(event) => setWikipediaSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void searchWikipediaSquad();
                  }}
                />
                <Button
                  variant="outlined"
                  onClick={() => void searchWikipediaSquad()}
                  disabled={wikipediaSearching}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  {wikipediaSearching ? 'Searching…' : 'Search Wikipedia'}
                </Button>
              </Stack>

              {wikipediaSearchResults.length > 0 && (
                <Box sx={{ mt: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    Wikipedia articles
                  </Typography>
                  <List disablePadding>
                    {wikipediaSearchResults.map((result) => (
                      <ListItem
                        key={result.title}
                        disablePadding
                        sx={{ borderBottom: 1, borderColor: 'divider' }}
                      >
                        <Box
                          component="button"
                          type="button"
                          onClick={() => void loadWikipediaSquad(result.title)}
                          sx={{
                            width: '100%',
                            textAlign: 'left',
                            border: 0,
                            background: 'transparent',
                            cursor: 'pointer',
                            px: 1,
                            py: 1,
                            color: 'text.primary',
                          }}
                        >
                          <Typography sx={{ fontWeight: 600 }}>{result.title}</Typography>
                        </Box>
                      </ListItem>
                    ))}
                  </List>
                </Box>
              )}

              {wikipediaLoadingCandidates && (
                <Box role="status" sx={{ display: 'grid', placeItems: 'center', p: 3 }}>
                  <CircularProgress size={24} />
                </Box>
              )}

              {!wikipediaLoadingCandidates && wikipediaCandidates.length > 0 && (
                <Box sx={{ mt: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    {wikipediaCandidates.length} player
                    {wikipediaCandidates.length === 1 ? '' : 's'} found in {wikipediaSelectedTitle}
                  </Typography>
                  <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}>
                    {wikipediaCandidates.map((candidate, index) => (
                      <ListItem
                        key={`${candidate.name}-${index}`}
                        disablePadding
                        divider
                        sx={{ px: 1 }}
                      >
                        <Checkbox
                          checked={candidate.selected}
                          onChange={() =>
                            setWikipediaCandidates((current) =>
                              current.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, selected: !item.selected }
                                  : item
                              )
                            )
                          }
                          disabled={wikipediaImporting}
                        />
                        <Box>
                          <Typography sx={{ fontWeight: 600 }}>{candidate.name}</Typography>
                          {candidate.name !== candidate.title && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              Wikipedia article: {candidate.title}
                            </Typography>
                          )}
                          <Typography variant="caption" color="text.secondary">
                            {candidate.existingPlayerId
                              ? `Linked to ${candidate.existingPlayerName ?? 'existing player'}`
                              : 'New player will be created'}
                          </Typography>
                        </Box>
                      </ListItem>
                    ))}
                  </List>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                    <Button
                      variant="contained"
                      onClick={() => void importWikipediaSquad()}
                      disabled={wikipediaImporting}
                    >
                      {wikipediaImporting ? 'Importing…' : 'Add selected players'}
                    </Button>
                  </Box>
                </Box>
              )}

              {wikipediaNotice && (
                <Alert
                  severity={wikipediaNotice.type === 'info' ? 'info' : wikipediaNotice.type}
                  sx={{ mt: 1.5 }}
                >
                  {wikipediaNotice.text}
                </Alert>
              )}
            </Box>
          )}
        </Stack>
      </Paper>

      {!teamsLoading && teams.length === 0 && (
        <Alert severity="info">Create a team before adding a squad.</Alert>
      )}
      {!loading && teamId && availableYears.length === 0 && (
        <Alert severity="info">No match-result years are available for this team.</Alert>
      )}

      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ p: 2, alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
        >
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {draftSet.size} selected
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Squad for {selectedTeam?.name ?? 'selected team'} · {year || 'Select a year'}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <TextField
              size="small"
              label="Search players to add"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Button
              variant="contained"
              onClick={saveSquad}
              disabled={!hasChanges || !teamId || saving || loading}
            >
              {saving ? 'Saving…' : 'Save squad'}
            </Button>
          </Stack>
        </Stack>

        <Box sx={{ px: 2, pt: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Selected players ({draftSet.size})
          </Typography>
        </Box>
        {selectedPlayersLoading || seasonsLoading || matchYearsLoading ? (
          <Box role="status" sx={{ display: 'grid', placeItems: 'center', p: 4 }}>
            <CircularProgress size={24} />
          </Box>
        ) : selectedPlayers.length === 0 ? (
          <Box sx={{ px: 2, py: 3 }}>
            <Typography variant="body2" color="text.secondary">
              No players selected for this team and year. Search below to add players.
            </Typography>
          </Box>
        ) : (
          <List
            disablePadding
            sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
          >
            {selectedPlayers.map((player, index) => (
              <ListItem
                key={player.id}
                disablePadding
                divider
                sx={{
                  borderRight:
                    index % 2 === 0 && index < selectedPlayers.length - 1 ? 1 : 0,
                  borderColor: 'divider',
                }}
              >
                <Box
                  component="label"
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    width: '100%',
                    py: 1.25,
                    pl: 2,
                    pr: 1.5,
                    cursor: 'pointer',
                  }}
                >
                  <Checkbox
                    checked
                    onChange={() => togglePlayer(player.id)}
                    disabled={saving}
                    aria-label={`Remove ${player.name} from this squad`}
                  />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600 }} noWrap>
                      {player.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {player.role} · {player.nationality}
                      {!player.is_active ? ' · Inactive' : ''}
                    </Typography>
                  </Box>
                </Box>
              </ListItem>
            ))}
          </List>
        )}

        {deferredSearch && (
          <>
            <Box sx={{ px: 2, pt: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Search results
              </Typography>
            </Box>
            {playersLoading ? (
              <Box role="status" sx={{ display: 'grid', placeItems: 'center', p: 4 }}>
                <CircularProgress size={24} />
              </Box>
            ) : players.length === 0 ? (
              <Box sx={{ px: 2, py: 3 }}>
                <Typography variant="body2" color="text.secondary">
                  No players match your search.
                </Typography>
              </Box>
            ) : (
              <>
                <List
                  disablePadding
                  sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
                >
                  {visiblePlayers.map((player, index) => (
                    <ListItem
                      key={player.id}
                      disablePadding
                      divider
                      sx={{
                        borderRight:
                          index % 2 === 0 && index < visiblePlayers.length - 1 ? 1 : 0,
                        borderColor: 'divider',
                      }}
                    >
                      <Box
                        component="label"
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1.5,
                          width: '100%',
                          py: 1.25,
                          pl: 2,
                          pr: 1.5,
                          cursor: 'pointer',
                        }}
                      >
                        <Checkbox
                          checked={draftSet.has(player.id)}
                          onChange={() => togglePlayer(player.id)}
                          disabled={
                            !teamId ||
                            typeof year !== 'number' ||
                            seasonsLoading ||
                            matchYearsLoading ||
                            saving
                          }
                          aria-label={`Include ${player.name} in this squad`}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 600 }} noWrap>
                            {player.name}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" noWrap>
                            {player.role} · {player.nationality}
                            {!player.is_active ? ' · Inactive' : ''}
                          </Typography>
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
                {(playerPageIndex > 0 || hasLoadedNextPlayerPage || hasMorePlayers) && (
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'center',
                      gap: 1,
                      borderTop: 1,
                      borderColor: 'divider',
                      p: 1.5,
                    }}
                  >
                    {playerPageIndex > 0 && (
                      <Button onClick={() => setPlayerPageIndex((index) => index - 1)} size="small">
                        Previous 100
                      </Button>
                    )}
                    {(hasLoadedNextPlayerPage || hasMorePlayers) && (
                      <Button
                        disabled={fetchingMorePlayers}
                        onClick={async () => {
                          if (hasLoadedNextPlayerPage) {
                            setPlayerPageIndex((index) => index + 1);
                            return;
                          }
                          if (hasMorePlayers) {
                            const result = await fetchMorePlayers();
                            const newPage = result.data?.pages[result.data.pages.length - 1];
                            if (!result.isError && newPage && newPage.length > 0) {
                              setPlayerPageIndex((index) => index + 1);
                            }
                          }
                        }}
                        size="small"
                      >
                        {fetchingMorePlayers
                          ? 'Loading players…'
                          : hasLoadedNextPlayerPage
                            ? 'Next 100'
                            : 'Load next 100'}
                      </Button>
                    )}
                  </Box>
                )}
              </>
            )}
          </>
        )}
      </Paper>
    </Stack>
  );
}
