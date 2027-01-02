import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Container,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Skeleton,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { useAuth } from '../context/AuthContext';
import { useLeagues } from '../hooks/useQueries';
import {
  usePlayerRankingPeriods,
  usePlayerRankings,
  useRefreshPlayerRankings,
  type PlayerRankingCategory,
  type PlayerRankingFormat,
  type PlayerRankingRow,
} from '../hooks/usePlayerRankings';
import { isSupabaseConfigured } from '../lib/supabase';
import { SetupBanner } from '../components/SetupBanner';

const CATEGORY_OPTIONS: Array<{ value: PlayerRankingCategory; label: string }> = [
  { value: 'batting', label: 'Batters' },
  { value: 'bowling', label: 'Bowlers' },
  { value: 'all_rounder', label: 'All-rounders' },
];

function getRankingPlayer(row: PlayerRankingRow) {
  return Array.isArray(row.player) ? row.player[0] ?? null : row.player;
}

function RankMovement({ row }: { row: PlayerRankingRow }) {
  if (row.previous_rank === null) {
    return <span className="text-[11px] text-[#86868B] dark:text-[#A1A1AA]">NEW</span>;
  }
  const movement = row.previous_rank - row.rank_position;
  if (movement === 0) {
    return <span className="text-[11px] text-[#86868B] dark:text-[#A1A1AA]">—</span>;
  }
  const isUp = movement > 0;
  return (
    <span
      className={`text-[11px] font-semibold ${isUp ? 'text-[#14804A] dark:text-[#63D99A]' : 'text-[#C43D3D] dark:text-[#FF8585]'}`}
      aria-label={`Rank ${isUp ? 'up' : 'down'} ${Math.abs(movement)}`}
    >
      {isUp ? '↑' : '↓'} {Math.abs(movement)}
    </span>
  );
}

function FormSparkline({ values }: { values: number[] }) {
  const points = useMemo(() => {
    if (values.length < 2) return '';
    const max = Math.max(...values, 1);
    return values
      .map((value, index) => {
        const x = (index / (values.length - 1)) * 100;
        const y = 22 - (Math.max(0, value) / max) * 20;
        return `${x},${y}`;
      })
      .join(' ');
  }, [values]);

  if (!points) {
    return <span className="text-[10px] text-[#86868B] dark:text-[#A1A1AA]">Form —</span>;
  }

  return (
    <svg
      aria-label={`Recent form: ${values.join(', ')}`}
      role="img"
      viewBox="0 0 100 24"
      className="h-6 w-20 overflow-visible"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-[#17804A] dark:text-[#63D99A]"
      />
    </svg>
  );
}

function PodiumCard({ row }: { row: PlayerRankingRow }) {
  const player = getRankingPlayer(row);
  const playerName = player?.name ?? 'Unknown player';
  return (
    <Paper
      component="article"
      variant="outlined"
      sx={{
        minWidth: 0,
        p: { xs: 2, sm: 2.5 },
        borderColor: row.rank_position === 1 ? 'primary.main' : 'divider',
        bgcolor: row.rank_position === 1 ? 'action.selected' : 'background.paper',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography color="text.secondary" sx={{ fontSize: 12, fontWeight: 600 }}>
          #{row.rank_position}
        </Typography>
        <RankMovement row={row} />
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 2 }}>
        <PlayerAvatar name={playerName} imageUrl={player?.image_url} size="lg" shape="circle" />
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 600 }}>{playerName}</Typography>
          <Typography noWrap color="text.secondary" sx={{ mt: 0.25, fontSize: 11 }}>
            {player?.role ?? 'Player'} · {row.matches_played} matches
          </Typography>
        </Box>
      </Box>
      <Typography sx={{ mt: 2, fontSize: 30, lineHeight: 1, fontWeight: 700, letterSpacing: '-0.04em' }}>
        {Math.round(row.rating)}
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: 11 }}>
        {row.primary_stat_label}
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 0.25, fontSize: 10 }}>
        {row.secondary_stat_label}
      </Typography>
    </Paper>
  );
}

function RankingListRow({ row }: { row: PlayerRankingRow }) {
  const player = getRankingPlayer(row);
  const playerName = player?.name ?? 'Unknown player';
  return (
    <Box
      component="article"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '34px minmax(0, 1fr) auto', sm: '40px minmax(0, 1fr) 92px 130px' },
        alignItems: 'center',
        gap: { xs: 1, sm: 2 },
        px: { xs: 1.5, sm: 2 },
        py: 1.5,
        borderBottom: 1,
        borderColor: 'divider',
        '&:last-child': { borderBottom: 0 },
      }}
    >
      <Box sx={{ textAlign: 'center' }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{row.rank_position}</Typography>
        <RankMovement row={row} />
      </Box>
      <Box sx={{ display: 'flex', minWidth: 0, alignItems: 'center', gap: 1.25 }}>
        <PlayerAvatar name={playerName} imageUrl={player?.image_url} size="sm" shape="circle" />
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 13, fontWeight: 600 }}>{playerName}</Typography>
          <Typography noWrap color="text.secondary" sx={{ fontSize: 10 }}>
            {player?.role ?? 'Player'} · {row.matches_played} matches
          </Typography>
        </Box>
      </Box>
      <Box sx={{ display: { xs: 'none', sm: 'flex' }, justifyContent: 'center' }}>
        <FormSparkline values={row.form_last_5 ?? []} />
      </Box>
      <Box sx={{ minWidth: 0, textAlign: 'right' }}>
        <Typography sx={{ fontSize: 16, lineHeight: 1.1, fontWeight: 700 }}>{Math.round(row.rating)}</Typography>
        <Typography noWrap color="text.secondary" sx={{ mt: 0.25, fontSize: 9 }}>
          {row.primary_stat_label}
        </Typography>
        <LinearProgress
          variant="determinate"
          value={Math.max(0, Math.min(100, row.rating / 10))}
          aria-label={`Rating ${Math.round(row.rating)} out of 1000`}
          sx={{ mt: 0.75, height: 3, borderRadius: 2 }}
        />
      </Box>
      <Typography
        color="text.secondary"
        sx={{ display: { xs: 'none', sm: 'block' }, gridColumn: '2 / -1', mt: -0.75, fontSize: 10 }}
      >
        {row.secondary_stat_label}
      </Typography>
    </Box>
  );
}

export function RankingsPage() {
  const { isAdmin } = useAuth();
  const { data: leagues = [] } = useLeagues();
  const [category, setCategory] = useState<PlayerRankingCategory>('batting');
  const [format, setFormat] = useState<PlayerRankingFormat>('T20');
  const [scope, setScope] = useState('all_leagues');
  const [periodType, setPeriodType] = useState('current');
  const { data: periods = [], isLoading: isLoadingPeriods, error: periodsError } =
    usePlayerRankingPeriods(format, scope);
  const {
    data: rows = [],
    isLoading: isLoadingRows,
    error: rowsError,
  } = usePlayerRankings(format, category, scope, periodType);
  const refreshRankings = useRefreshPlayerRankings();
  const selectedPeriod = periods.find((period) => period.period_type === periodType);
  const selectedLeague = leagues.find((league) => `league:${league.id}` === scope);
  const scopeLabel = selectedLeague ? selectedLeague.code : 'All leagues';
  const error = periodsError ?? rowsError;
  const podiumRows = rows.slice(0, 3);
  const listRows = rows.slice(3);

  useEffect(() => {
    if (periods.length === 0) return;
    if (!periods.some((period) => period.period_type === periodType)) {
      setPeriodType(periods[0].period_type);
    }
  }, [periods, periodType]);

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 4 }, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box
        component="header"
        sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 }}
      >
        <Box>
          <Typography variant="overline" color="text.secondary">Player rankings</Typography>
          <Typography component="h1" variant="h4" sx={{ mt: 0.25 }}>T20 rankings</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.75, maxWidth: 620, lineHeight: 1.55 }}>
            Compare players by performance, consistency, and impact across leagues and seasons.
          </Typography>
        </Box>
        {isAdmin && (
          <Button
            variant="outlined"
            size="small"
            disabled={refreshRankings.isPending}
            onClick={() => refreshRankings.mutate()}
          >
            {refreshRankings.isPending ? 'Refreshing…' : 'Refresh rankings'}
          </Button>
        )}
      </Box>

      <Paper component="section" variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={category}
          aria-label="Ranking category"
          onChange={(_, value: PlayerRankingCategory | null) => value && setCategory(value)}
          sx={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }}
        >
          {CATEGORY_OPTIONS.map((option) => (
            <ToggleButton key={option.value} value={option.value} sx={{ px: { xs: 1.25, sm: 2 }, whiteSpace: 'nowrap' }}>
              {option.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
          <FormControl size="small">
            <InputLabel id="ranking-format-label">Format</InputLabel>
            <Select
              labelId="ranking-format-label"
              label="Format"
              value={format}
              onChange={(event) => setFormat(event.target.value as PlayerRankingFormat)}
            >
              <MenuItem value="T20">T20</MenuItem>
              <MenuItem value="T20I">T20I</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small">
            <InputLabel id="ranking-scope-label">Scope</InputLabel>
            <Select
              labelId="ranking-scope-label"
              label="Scope"
              value={scope}
              onChange={(event) => setScope(event.target.value)}
            >
              <MenuItem value="all_leagues">All leagues</MenuItem>
              {leagues.map((league) => (
                <MenuItem key={league.id} value={`league:${league.id}`}>{league.code} · {league.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" disabled={isLoadingPeriods || periods.length === 0}>
            <InputLabel id="ranking-period-label">Period</InputLabel>
            <Select
              labelId="ranking-period-label"
              label="Period"
              value={selectedPeriod ? periodType : ''}
              onChange={(event) => setPeriodType(event.target.value)}
            >
              {periods.map((period) => (
                <MenuItem key={period.period_type} value={period.period_type}>{period.period_label}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </Paper>

      {refreshRankings.error && (
        <Alert severity="error">
          Could not refresh rankings: {refreshRankings.error.message}
        </Alert>
      )}
      {error && (
        <Alert severity="error">
          Could not load player rankings: {error instanceof Error ? error.message : 'Unknown error'}
        </Alert>
      )}

      <Box component="section" aria-label={`${scopeLabel} ${selectedPeriod?.period_label ?? ''} top rankings`}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
          <Typography component="h2" variant="h6">
            {scopeLabel} · {selectedPeriod?.period_label ?? 'Rankings'}
          </Typography>
          <Typography color="text.secondary" sx={{ fontSize: 11 }}>Rating scale · 0–1000</Typography>
        </Box>

        {isLoadingPeriods || isLoadingRows ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5 }}>
            {[0, 1, 2].map((item) => <Skeleton key={item} variant="rounded" height={188} />)}
          </Box>
        ) : rows.length === 0 ? (
          <Paper variant="outlined" sx={{ px: 2, py: 4, textAlign: 'center' }}>
            <Typography sx={{ fontWeight: 600 }}>No ranking snapshots are available yet.</Typography>
            <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: 13 }}>
              {isAdmin
                ? 'Refresh rankings to calculate snapshots from imported scorecards.'
                : 'Rankings will appear after an administrator refreshes the imported scorecard data.'}
            </Typography>
          </Paper>
        ) : (
          <>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.5 }}>
              {podiumRows.map((row) => <PodiumCard key={row.id} row={row} />)}
            </Box>
            {listRows.length > 0 && (
              <Paper variant="outlined" sx={{ mt: 2, overflow: 'hidden' }}>
                <Box sx={{ px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
                  <Typography component="h3" sx={{ fontSize: 13, fontWeight: 600 }}>Ranked players</Typography>
                </Box>
                {listRows.map((row) => <RankingListRow key={row.id} row={row} />)}
              </Paper>
            )}
          </>
        )}
      </Box>
    </Container>
  );
}
