import { useEffect, useMemo, useState } from 'react';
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
import { useQueryClient } from '@tanstack/react-query';
import { getSupabase } from '../../lib/supabase';
import { usePlayers, useTeams } from '../../hooks/useQueries';
import type { Player } from '../../types/database';

function getPlayerTeamSeasons(player: Player, teamId: string): number[] {
  return player.teams?.find((team) => team.id === teamId)?.seasons ?? [];
}

export function SquadsManager() {
  const queryClient = useQueryClient();
  const { data: teams = [], isLoading: teamsLoading, isError: teamsError, error: teamsLoadError } =
    useTeams(undefined, false);
  const {
    data: players = [],
    isLoading: playersLoading,
    isError: playersError,
    error: playersLoadError,
  } = usePlayers(undefined, false);
  const [teamId, setTeamId] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [search, setSearch] = useState('');
  const [draftPlayerIds, setDraftPlayerIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!teamId && teams.length > 0) setTeamId(teams[0].id);
  }, [teamId, teams]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear()]);
    if (teamId) {
      for (const player of players) {
        const team = player.teams?.find((playerTeam) => playerTeam.id === teamId);
        for (const playerYear of team?.seasons ?? []) {
          if (Number.isInteger(playerYear) && playerYear >= 1900 && playerYear <= 2200) {
            years.add(playerYear);
          }
        }
      }
    }
    return [...years].sort((a, b) => b - a);
  }, [players, teamId]);
  const currentSquadIds = useMemo(() => {
    if (!teamId) return [];
    return players
      .filter((player) => getPlayerTeamSeasons(player, teamId).includes(year))
      .map((player) => player.id);
  }, [players, teamId, year]);

  useEffect(() => {
    setDraftPlayerIds(currentSquadIds);
  }, [currentSquadIds]);

  const draftSet = useMemo(() => new Set(draftPlayerIds), [draftPlayerIds]);
  const currentSet = useMemo(() => new Set(currentSquadIds), [currentSquadIds]);
  const hasChanges =
    draftSet.size !== currentSet.size || [...draftSet].some((id) => !currentSet.has(id));
  const filteredPlayers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return players.filter(
      (player) =>
        !query ||
        player.name.toLowerCase().includes(query) ||
        (player.full_name ?? '').toLowerCase().includes(query) ||
        player.nationality.toLowerCase().includes(query) ||
        player.role.toLowerCase().includes(query)
    );
  }, [players, search]);

  const togglePlayer = (playerId: string) => {
    setSaveError(null);
    setSaveNotice(null);
    setDraftPlayerIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId]
    );
  };

  const saveSquad = async () => {
    if (!teamId || saving || !hasChanges) return;
    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    const selected = new Set(draftPlayerIds);
    const upserts: Array<{ player_id: string; team_id: string; seasons: number[] }> = [];
    const deletePlayerIds: string[] = [];

    for (const player of players) {
      const existingSeasons = getPlayerTeamSeasons(player, teamId);
      const wasSelected = existingSeasons.includes(year);
      const shouldBeSelected = selected.has(player.id);
      if (wasSelected === shouldBeSelected) continue;

      const seasons = shouldBeSelected
        ? [...new Set([...existingSeasons, year])].sort((a, b) => a - b)
        : existingSeasons.filter((existingYear) => existingYear !== year);

      if (seasons.length > 0) {
        upserts.push({ player_id: player.id, team_id: teamId, seasons });
      } else {
        deletePlayerIds.push(player.id);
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

      await queryClient.invalidateQueries({ queryKey: ['players'] });
      setSaveNotice(`Saved ${draftSet.size} player${draftSet.size === 1 ? '' : 's'} for ${year}.`);
    } catch (error) {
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

  const loading = teamsLoading || playersLoading;
  const loadError = teamsError ? teamsLoadError : playersLoadError;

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
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <FormControl fullWidth>
            <InputLabel id="squad-team-label">Team</InputLabel>
            <Select
              labelId="squad-team-label"
              label="Team"
              value={teamId}
              onChange={(event) => {
                setTeamId(event.target.value);
                setSaveError(null);
                setSaveNotice(null);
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
              onChange={(event) => {
                setYear(Number(event.target.value));
                setSaveError(null);
                setSaveNotice(null);
              }}
            >
              {availableYears.map((availableYear) => (
                <MenuItem key={availableYear} value={availableYear}>
                  {availableYear}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {!teamsLoading && teams.length === 0 && (
        <Alert severity="info">Create a team before adding a squad.</Alert>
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
              Squad for               {teams.find((team) => team.id === teamId)?.name ?? 'selected team'} · {year}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1}>
            <TextField
              size="small"
              label="Find players"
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

        {loading ? (
          <Box role="status" sx={{ display: 'grid', placeItems: 'center', p: 5 }}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <List disablePadding>
            {filteredPlayers.map((player) => (
              <ListItem
                key={player.id}
                disablePadding
                divider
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
                    pr: 7,
                    cursor: 'pointer',
                  }}
                >
                  <Checkbox
                    checked={draftSet.has(player.id)}
                    onChange={() => togglePlayer(player.id)}
                    aria-label={`Include ${player.name} in this squad`}
                  />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600 }} noWrap>{player.name}</Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {player.role} · {player.nationality}
                      {!player.is_active ? ' · Inactive' : ''}
                    </Typography>
                  </Box>
                </Box>
              </ListItem>
            ))}
            {filteredPlayers.length === 0 && (
              <ListItem>
                <Typography color="text.secondary">
                  {players.length === 0 ? 'No players available.' : 'No players match your search.'}
                </Typography>
              </ListItem>
            )}
          </List>
        )}
      </Paper>
    </Stack>
  );
}
