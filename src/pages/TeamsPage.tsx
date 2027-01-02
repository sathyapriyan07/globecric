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
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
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
  } = useTeams();
  const { data: leagues = [] } = useLeagues();
  const [search, setSearch] = useState('');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [teamStatusFilter, setTeamStatusFilter] = useState<'active' | 'inactive'>('active');
  const [cardView, setCardView] = useState<'normal' | 'square'>('normal');

  const filteredTeams = useMemo(() => {
    const query = search.trim().toLowerCase();
    return teams.filter((team) => {
      if (team.is_active !== (teamStatusFilter === 'active')) return false;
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
  }, [teams, leagues, search, leagueFilter, teamStatusFilter]);

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box component="header" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, pb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Box>
          <Typography variant="overline" color="text.secondary">T20 directory</Typography>
          <Typography
            component="h1"
            variant="h4"
            sx={{
              mt: 0.5,
              fontFamily: '"Hundred Display", sans-serif',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              wordSpacing: '0.12em',
            }}
          >
            Teams
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" aria-live="polite">
          <Box component="span" sx={{ color: 'text.primary', fontWeight: 500 }}>{filteredTeams.length}</Box>{' '}
          {filteredTeams.length === 1 ? 'team' : 'teams'}
        </Typography>
      </Box>

      <Tabs
        value={teamStatusFilter}
        onChange={(_, value) => setTeamStatusFilter(value === 'inactive' ? 'inactive' : 'active')}
        aria-label="Filter teams by status"
        sx={{ minHeight: 40, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab value="active" label="Active teams" sx={{ minHeight: 40, textTransform: 'none' }} />
        <Tab value="inactive" label="Inactive teams" sx={{ minHeight: 40, textTransform: 'none' }} />
      </Tabs>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={cardView}
          aria-label="Team card view"
          onChange={(_, value: 'normal' | 'square' | null) => {
            if (value) setCardView(value);
          }}
        >
          <ToggleButton value="normal" sx={{ px: 1.5, textTransform: 'none' }}>
            Normal
          </ToggleButton>
          <ToggleButton value="square" sx={{ px: 1.5, textTransform: 'none' }}>
            Square
          </ToggleButton>
        </ToggleButtonGroup>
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
        <Box
          aria-label="Loading teams"
          role="status"
          sx={{
            display: 'grid',
            gridTemplateColumns: cardView === 'square'
              ? { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' }
              : { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' },
            gap: 1.5,
          }}
        >
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton
              key={index}
              variant="rounded"
              height={cardView === 'square' ? undefined : 88}
              sx={cardView === 'square' ? { aspectRatio: '1' } : undefined}
            />
          ))}
        </Box>
      ) : filteredTeams.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <Typography component="h2" variant="h6">No teams found</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>Try another name, code, or league</Typography>
        </Box>
      ) : (
        <Box
          component="section"
          aria-label="Teams"
          sx={{
            display: 'grid',
            gridTemplateColumns: cardView === 'square'
              ? { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' }
              : { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' },
            gap: 1.5,
          }}
        >
          {filteredTeams.map((team) => {
            const nameParts = team.name.trim().split(/\s+/).filter(Boolean);
            const firstName = nameParts.shift() ?? team.name;
            const secondName = nameParts.join(' ');
            const teamColor = team.color_hex && /^#[\da-f]{6}$/i.test(team.color_hex)
              ? team.color_hex
              : '#2563EB';
            return (
              <Card
                key={team.id}
                variant="outlined"
                sx={{
                  overflow: 'hidden',
                  backgroundImage: `linear-gradient(135deg, ${teamColor}D9 0%, ${teamColor}A6 55%, ${teamColor}CC 100%), url('/assets/player-detail-hero.png')`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  backgroundRepeat: 'no-repeat',
                  '&:hover': { borderColor: teamColor },
                }}
              >
                <CardActionArea component={Link} to={`/teams/${team.id}`}>
                  <CardContent
                    sx={cardView === 'square'
                      ? {
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          aspectRatio: '1',
                          gap: 1,
                          px: 1,
                          py: 1.5,
                          textAlign: 'center',
                        }
                      : {
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1.5,
                          minHeight: 72,
                          px: 1.5,
                          py: 1,
                        }}
                  >
                    <TeamEmblem team={team} size={cardView === 'square' ? 'md' : 'sm'} bare />
                    <Box sx={cardView === 'square' ? { minWidth: 0, width: '100%' } : { minWidth: 0, flex: 1 }}>
                      <Typography
                        component="h2"
                        variant="subtitle1"
                        sx={{
                          fontFamily: '"Hundred Display", sans-serif',
                          fontWeight: 400,
                          lineHeight: 1,
                          color: '#FFFFFF',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          wordSpacing: '0.12em',
                          textShadow: '0 1px 10px rgba(0, 0, 0, 0.35)',
                        }}
                        noWrap
                      >
                        {firstName}
                      </Typography>
                      {secondName && (
                        <Typography
                          component="p"
                          variant="subtitle1"
                          sx={{
                            mt: 0.15,
                            fontFamily: '"Hundred Display", sans-serif',
                            fontWeight: 400,
                            lineHeight: 1,
                            color: '#FFFFFF',
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            wordSpacing: '0.12em',
                            textShadow: '0 1px 10px rgba(0, 0, 0, 0.35)',
                          }}
                          noWrap
                        >
                          {secondName}
                        </Typography>
                      )}
                    </Box>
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
