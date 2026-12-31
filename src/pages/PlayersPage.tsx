import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, ArrowRight, RefreshCw, Search } from '../components/ui/muiIcons';
import { Alert, Box, Button, Container, InputAdornment, MenuItem, Skeleton, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerStatsModal } from '../components/PlayerStatsModal';
import { SetupBanner } from '../components/SetupBanner';
import { useLeagues, usePlayers, useTeams } from '../hooks/useQueries';
import { ROLE_META, ROLES_ORDER } from '../lib/constants';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Player, PlayerRole } from '../types/database';

type SortOption =
  | 'NAME_ASC'
  | 'OVR_DESC'
  | 'RUNS_DESC'
  | 'WICKETS_DESC'
  | 'SR_DESC';
type OverseasFilter = 'ALL' | 'DOMESTIC' | 'OVERSEAS';
const PAGE_SIZE = 30;

export function PlayersPage() {
  const [searchParams] = useSearchParams();
  const { data: leagues = [] } = useLeagues(true);
  const { data: teams = [] } = useTeams(undefined, true);
  const {
    data: players = [],
    isLoading,
    isError,
    error,
    refetch,
  } = usePlayers(undefined, true, true);

  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [leagueFilter, setLeagueFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'ALL'>('ALL');
  const [overseasFilter, setOverseasFilter] = useState<OverseasFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortOption>('NAME_ASC');
  const [page, setPage] = useState(1);
  const [statsPlayer, setStatsPlayer] = useState<Player | null>(null);

  useEffect(() => {
    const param = (searchParams.get('league') ?? '').trim().toLowerCase();
    if (!param || leagues.length === 0) return;
    const match = leagues.find(
      (l) => l.id.toLowerCase() === param || l.code.toLowerCase() === param
    );
    if (match) {
      setLeagueFilter(match.id);
      setTeamFilter('ALL');
    }
  }, [searchParams, leagues]);

  useEffect(() => {
    setPage(1);
  }, [search, leagueFilter, teamFilter, roleFilter, overseasFilter, sortBy]);

  const handleViewStats = useCallback((p: Player) => {
    setStatsPlayer(p);
  }, []);

  const handleCloseStats = useCallback(() => {
    setStatsPlayer(null);
  }, []);

  const teamsInLeague = useMemo(() => {
    if (leagueFilter === 'ALL' || leagueFilter === 'NONE') return teams;
    return teams.filter((t) => t.league_id === leagueFilter);
  }, [teams, leagueFilter]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
      const assignedTeams = p.teams ?? [];
      const assignedTeamIds = p.team_ids ?? (p.team_id ? [p.team_id] : []);
      if (leagueFilter === 'NONE' && (p.league_id !== null || assignedTeams.length > 0)) {
        return false;
      }
      if (
        leagueFilter !== 'ALL' &&
        leagueFilter !== 'NONE' &&
        p.league_id !== leagueFilter &&
        !assignedTeams.some((t) => t.league_id === leagueFilter)
      ) {
        return false;
      }
      if (teamFilter === 'UNASSIGNED' && (p.team_id !== null || assignedTeamIds.length > 0)) {
        return false;
      }
      if (
        teamFilter !== 'ALL' &&
        teamFilter !== 'UNASSIGNED' &&
        p.team_id !== teamFilter &&
        !assignedTeamIds.includes(teamFilter)
      ) {
        return false;
      }
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (overseasFilter === 'OVERSEAS' && !p.is_overseas) return false;
      if (overseasFilter === 'DOMESTIC' && p.is_overseas) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.full_name ?? '').toLowerCase().includes(q) &&
        !p.nationality.toLowerCase().includes(q) &&
        !(p.team?.short_code ?? '').toLowerCase().includes(q) &&
        !(p.team?.name ?? '').toLowerCase().includes(q) &&
        !assignedTeams.some(
          (t) => t.short_code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)
        ) &&
        !(p.batting_style ?? '').toLowerCase().includes(q) &&
        !(p.bowling_style ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'OVR_DESC') {
        return (b.overall_rating ?? -1) - (a.overall_rating ?? -1) || a.name.localeCompare(b.name);
      }
      if (sortBy === 'RUNS_DESC') return b.t20_runs - a.t20_runs || a.name.localeCompare(b.name);
      if (sortBy === 'WICKETS_DESC') {
        return b.t20_wickets - a.t20_wickets || a.name.localeCompare(b.name);
      }
      if (sortBy === 'SR_DESC') {
        return b.t20_strike_rate - a.t20_strike_rate || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }, [players, search, leagueFilter, teamFilter, roleFilter, overseasFilter, sortBy]);
  const pageCount = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visiblePlayers = filteredPlayers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );
  const firstVisiblePlayer = filteredPlayers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const lastVisiblePlayer = Math.min(currentPage * PAGE_SIZE, filteredPlayers.length);
  const hasActiveFilters = Boolean(
    search.trim() ||
    leagueFilter !== 'ALL' ||
    teamFilter !== 'ALL' ||
    roleFilter !== 'ALL' ||
    overseasFilter !== 'ALL' ||
    sortBy !== 'NAME_ASC'
  );

  const clearFilters = () => {
    setSearch('');
    setLeagueFilter('ALL');
    setTeamFilter('ALL');
    setRoleFilter('ALL');
    setOverseasFilter('ALL');
    setSortBy('NAME_ASC');
  };

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Page Header */}
      <Box component="header" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, pb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Box sx={{ maxWidth: 640 }}>
          <Typography variant="overline" color="text.secondary">Player directory</Typography>
          <Typography component="h1" variant="h4" sx={{ mt: 0.5 }}>T20 players</Typography>
          <Typography color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>
            Compare roles, teams, and career numbers, then open a profile for the full record
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            <Box component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>{filteredPlayers.length}</Box>
            <span> of </span>
            <Box component="span" sx={{ color: 'text.primary' }}>{players.length}</Box>
            <span> players</span>
          </Typography>
          <Button component={Link} to="/results" endIcon={<ArrowRight size={16} />} size="small">Results</Button>
        </Box>
      </Box>

      {/* Search, Filters & Sort */}
      <section aria-label="Filter players" className="space-y-4 border-b border-border pb-5">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 1.5 }}>
          <TextField
            label="Search players"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, country, team, or style"
            size="small"
            sx={{ gridColumn: { xs: 'auto', sm: 'span 2', xl: 'span 1' } }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={18} aria-hidden="true" /></InputAdornment> } }}
          />
          <TextField select label="League" value={leagueFilter} onChange={(event) => { setLeagueFilter(event.target.value); setTeamFilter('ALL'); }} size="small">
            <MenuItem value="ALL">All leagues</MenuItem>
            <MenuItem value="NONE">Global (no league)</MenuItem>
            {leagues.map((league) => <MenuItem key={league.id} value={league.id}>{league.code}</MenuItem>)}
          </TextField>
          <TextField select label="Team" value={teamFilter} onChange={(event) => setTeamFilter(event.target.value)} size="small">
            <MenuItem value="ALL">All teams</MenuItem>
            <MenuItem value="UNASSIGNED">Free agents</MenuItem>
            {teamsInLeague.map((team) => <MenuItem key={team.id} value={team.id}>{team.short_code} · {team.name}</MenuItem>)}
          </TextField>
          <TextField
            select
            label="Sort by"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortOption)}
            size="small"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><ArrowDownUp size={18} aria-hidden="true" /></InputAdornment> } }}
          >
            <MenuItem value="NAME_ASC">Name (A to Z)</MenuItem>
            <MenuItem value="OVR_DESC">Overall rating (high to low)</MenuItem>
            <MenuItem value="RUNS_DESC">T20 runs (high to low)</MenuItem>
            <MenuItem value="WICKETS_DESC">T20 wickets (high to low)</MenuItem>
            <MenuItem value="SR_DESC">Strike rate (high to low)</MenuItem>
          </TextField>
        </Box>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Role</span>
            <ToggleButtonGroup exclusive size="small" value={roleFilter} aria-label="Filter by player role" onChange={(_, value: PlayerRole | 'ALL' | null) => value && setRoleFilter(value)}>
              <ToggleButton value="ALL">All roles</ToggleButton>
              {ROLES_ORDER.map((role) => (
                <ToggleButton
                  key={role}
                  value={role}
                >{ROLE_META[role].fullName}</ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>

          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <span className="shrink-0 text-xs font-medium text-muted-foreground">Player type</span>
            <ToggleButtonGroup exclusive size="small" value={overseasFilter} aria-label="Filter by player type" onChange={(_, value: OverseasFilter | null) => value && setOverseasFilter(value)}>
              {([
                { id: 'ALL', label: 'All players' },
                { id: 'DOMESTIC', label: 'Domestic' },
                { id: 'OVERSEAS', label: 'Overseas' },
              ] as Array<{ id: OverseasFilter; label: string }>).map((opt) => (
                <ToggleButton
                  key={opt.id}
                  value={opt.id}
                >{opt.label}</ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end border-t border-border pt-3">
            <button type="button" onClick={clearFilters} className="text-xs font-medium text-primary transition-colors hover:opacity-75">
              Clear filters
            </button>
          </div>
        )}
      </section>

      {/* Player Grid Cards */}
      {isLoading ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="rounded" height={256} />
          ))}
        </Box>
      ) : isError ? (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void refetch()} startIcon={<RefreshCw size={16} />}>Retry</Button>}>
          <Typography component="div" sx={{ fontWeight: 600 }}>Could not load players</Typography>
          {error instanceof Error ? error.message : 'Unexpected database error'}
        </Alert>
      ) : filteredPlayers.length === 0 ? (
        <Box sx={{ textAlign: 'center', border: 1, borderColor: 'divider', borderRadius: 2, py: 6, px: 3 }}>
          <Typography component="h2" variant="h6">No matching players</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>Try changing the search or filters</Typography>
          <Button variant="contained" onClick={clearFilters} sx={{ mt: 2 }}>Clear filters</Button>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
          {visiblePlayers.map((player) => (
            <PlayerCard
              key={player.id}
              player={player}
              variant="directory"
              onViewStats={handleViewStats}
            />
          ))}
        </Box>
      )}

      {!isLoading && !isError && filteredPlayers.length > PAGE_SIZE && (
        <Box component="nav" aria-label="Player pages" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
          <Typography variant="body2" color="text.secondary">
            Showing {firstVisiblePlayer}–{lastVisiblePlayer} of {filteredPlayers.length} players
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Button variant="outlined" size="small" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage === 1}>Previous</Button>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 56, textAlign: 'center' }}>
              {currentPage} / {pageCount}
            </Typography>
            <Button variant="outlined" size="small" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage === pageCount}>Next</Button>
          </Box>
        </Box>
      )}

      <PlayerStatsModal player={statsPlayer} onClose={handleCloseStats} />
    </Container>
  );
}
