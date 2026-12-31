import { useMemo, useState } from 'react';
import { Search } from '../components/ui/muiIcons';
import { Link } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Container,
  InputAdornment,
  MenuItem,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import { SetupBanner } from '../components/SetupBanner';
import { TeamEmblem } from '../components/TeamEmblem';
import { useLeagues, useTeams } from '../hooks/useQueries';
import { isSupabaseConfigured } from '../lib/supabase';
import { getDisplayCompetitionName } from '../lib/resultsLeague';

export function TeamsPage() {
  const {
    data: teams = [],
    isLoading: teamsLoading,
    isError: teamsError,
    error: teamsLoadError,
    refetch: refetchTeams,
  } = useTeams(undefined, true);
  const { data: leagues = [] } = useLeagues(true);
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');

  const filteredTeams = useMemo(() => {
    const query = search.trim().toLowerCase();
    return teams.filter((team) => {
      if (leagueFilter !== 'ALL' && team.league_id !== leagueFilter) return false;
      const league = leagues.find((item) => item.id === team.league_id);
      return (
        !query ||
        team.name.toLowerCase().includes(query) ||
        team.short_code.toLowerCase().includes(query) ||
        (league?.name ?? '').toLowerCase().includes(query) ||
        (league?.code ?? '').toLowerCase().includes(query)
      );
    });
  }, [teams, leagues, search, leagueFilter]);

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box component="header" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, pb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Box>
          <Typography variant="overline" color="text.secondary">T20 directory</Typography>
          <Typography component="h1" variant="h4" sx={{ mt: 0.5 }}>Teams</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" aria-live="polite">
          <Box component="span" sx={{ color: 'text.primary', fontWeight: 500 }}>{filteredTeams.length}</Box>{' '}
          {filteredTeams.length === 1 ? 'team' : 'teams'}
        </Typography>
      </Box>

      <Box component="section" aria-label="Filter teams" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) 280px' }, gap: 2 }}>
        <TextField
          type="search"
          label="Search teams"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Name, code, or league"
          size="small"
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search size={18} aria-hidden="true" />
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField
          select
          label="League"
          value={leagueFilter}
          onChange={(event) => setLeagueFilter(event.target.value)}
          size="small"
        >
          <MenuItem value="ALL">All leagues</MenuItem>
          {leagues.map((league) => (
            <MenuItem key={league.id} value={league.id}>
              {getDisplayCompetitionName(league.code)} · {getDisplayCompetitionName(league.name)}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {teamsError ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void refetchTeams()}>Try again</Button>}>
          <Typography component="div" sx={{ fontWeight: 600 }}>Could not load teams</Typography>
          {teamsLoadError instanceof Error ? teamsLoadError.message : 'Unexpected database error'}
        </Alert>
      ) : teamsLoading ? (
        <Box aria-label="Loading teams" role="status" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2 }}>
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} variant="rounded" height={88} />
          ))}
        </Box>
      ) : filteredTeams.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <Typography component="h2" variant="h6">No teams found</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>Try another name, code, or league</Typography>
        </Box>
      ) : (
        <Box component="section" aria-label="Teams" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2 }}>
          {filteredTeams.map((team) => {
            const color = team.color_hex?.startsWith('#')
              ? team.color_hex
              : `#${team.color_hex ?? '1a1a2e'}`;
            const league = leagues.find((item) => item.id === team.league_id);
            return (
              <Card
                key={team.id}
                variant="outlined"
                sx={{ '&:hover': { borderColor: 'primary.main' } }}
              >
                <CardActionArea component={Link} to={`/teams/${team.id}`}>
                  <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 88, px: 2 }}>
                    <Box aria-hidden="true" sx={{ height: 40, width: 4, flexShrink: 0, borderRadius: 2, bgcolor: color }} />
                    <Box sx={{ width: 48, height: 48, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: 2, bgcolor: 'action.hover' }}>
                      <TeamEmblem team={team} size="sm" />
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 500 }} noWrap>{team.name}</Typography>
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.25 }}>
                        {league ? getDisplayCompetitionName(league.name) : 'Independent team'}
                      </Typography>
                    </Box>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>{team.short_code}</Typography>
                  </CardContent>
                </CardActionArea>
              </Card>
            );
          })}
        </Box>
      )}
    </Container>
  );
}
