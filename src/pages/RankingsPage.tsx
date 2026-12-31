import { useMemo, useState } from 'react';
import { Avatar, Box, Button, CircularProgress, Container, Paper, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useLeagues } from '../hooks/useQueries';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';

type LinkedTournamentStats = {
  player_id: string;
  tournament_id: string;
  matches: number | null;
  innings: number;
  runs: number;
  strike_rate: number;
  avg: number;
  not_outs: number;
  wickets: number;
  bowling_avg: number;
  economy: number;
  tournament: { id: string; league_id: string | null; name: string; short_code: string; season: string; format: string } | null;
  player: { id: string; name: string; image_url: string | null } | null;
};

type RankingPlayer = {
  id: string;
  name: string;
  image_url: string | null;
  matches: number;
  innings: number;
  runs: number;
  notOuts: number;
  wickets: number;
  bowlingAvg: number;
  economy: number;
  seasons: Set<string>;
};

function useLeagueTournamentStats(leagueId: string) {
  return useQuery<LinkedTournamentStats[]>({
    queryKey: ['league-rankings-tournament-stats', leagueId],
    enabled: isSupabaseConfigured && Boolean(leagueId),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const sb = getSupabase();
      const rows: LinkedTournamentStats[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb
          .from('player_tournaments')
          .select('player_id, tournament_id, matches, innings, runs, strike_rate, avg, not_outs, wickets, bowling_avg, economy, tournament:tournaments!inner(id, league_id, name, short_code, season, format), player:players!inner(id, name, image_url)')
          .order('tournament_id')
          .order('player_id')
          .range(from, from + 999);
        if (error) throw new Error(error.message);
        const page = (data ?? []) as unknown as LinkedTournamentStats[];
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    },
  });
}

const num = (value: unknown) => Number(value) || 0;
const fmt = (value: number) => Number.isFinite(value) ? value.toFixed(1) : '—';

export function RankingsPage() {
  const { data: leagues = [], isLoading: leaguesLoading } = useLeagues(true);
  const [leagueId, setLeagueId] = useState('');
  const [category, setCategory] = useState<'batting' | 'bowling' | 'allrounder'>('batting');
  const [period, setPeriod] = useState('all');
  const selectedLeagueId = leagueId || leagues[0]?.id || '';
  const league = leagues.find((item) => item.id === selectedLeagueId);
  const { data: linkedStats = [], isLoading, error } = useLeagueTournamentStats(selectedLeagueId);

  const leagueStats = useMemo(() => linkedStats.filter((row) => row.tournament?.league_id === league?.id), [league?.id, linkedStats]);

  const years = useMemo(() => [...new Set(leagueStats.map((row) => row.tournament?.season.trim()).filter((year): year is string => Boolean(year)))].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })), [leagueStats]);
  const currentYear = new Date().getFullYear();

  const rankings = useMemo(() => {
    const selected = leagueStats.filter((row) => {
      const season = row.tournament?.season ?? '';
      const year = Number(season.match(/\d{4}/)?.[0]);
      if (period === 'all') return true;
      if (period === 'last3') return Number.isFinite(year) && year >= currentYear - 2 && year <= currentYear;
      return season === period || season.includes(period);
    });
    const players = new Map<string, RankingPlayer>();
    for (const row of selected) {
      if (!row.player) continue;
      let player = players.get(row.player.id);
      if (!player) {
        player = { id: row.player.id, name: row.player.name, image_url: row.player.image_url, matches: 0, innings: 0, runs: 0, notOuts: 0, wickets: 0, bowlingAvg: 0, economy: 0, seasons: new Set() };
        players.set(player.id, player);
      }
      player.matches += num(row.matches);
      player.innings += num(row.innings);
      player.runs += num(row.runs);
      player.notOuts += num(row.not_outs);
      player.wickets += num(row.wickets);
      player.bowlingAvg += num(row.bowling_avg) * num(row.wickets);
      player.economy += num(row.economy) * num(row.matches);
      if (row.tournament?.season) player.seasons.add(row.tournament.season);
    }
    const values = [...players.values()].map((player) => ({
      ...player,
      battingAverage: player.innings > player.notOuts ? player.runs / (player.innings - player.notOuts) : player.runs,
      bowlingAverage: player.wickets ? player.bowlingAvg / player.wickets : 0,
      bowlingEconomy: player.matches ? player.economy / player.matches : 0,
    }));
    const eligible = values.filter((player) => category === 'batting' ? player.innings > 0 : category === 'bowling' ? player.wickets > 0 : player.innings > 0 && player.wickets > 0);
    return eligible.sort((a, b) => {
      if (category === 'batting') return b.runs - a.runs || b.battingAverage - a.battingAverage;
      if (category === 'bowling') return b.wickets - a.wickets || a.bowlingAverage - b.bowlingAverage;
      return (b.runs + b.wickets * 20) - (a.runs + a.wickets * 20);
    }).slice(0, 100);
  }, [leagueStats, period, category, currentYear]);

  const waitingForLeague = leaguesLoading || (!selectedLeagueId && !error);
  return <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
    <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1.5 }}>League performance</Typography>
    <Typography variant="h3" sx={{ fontWeight: 800, letterSpacing: '-.04em', mb: 1 }}>Rankings</Typography>
    <Typography color="text.secondary" sx={{ mb: 3 }}>Player leaderboards across every league and season.</Typography>
    <Paper variant="outlined" sx={{ p: { xs: 1.5, md: 2 }, mb: 2, borderRadius: 3, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
      <Box component="select" aria-label="League" value={selectedLeagueId} onChange={(event) => setLeagueId(event.target.value)} sx={{ minWidth: 145, height: 40, px: 1.25, borderRadius: 2, color: 'text.primary', bgcolor: 'background.paper', border: 1, borderColor: 'divider', font: 'inherit' }}>
        {leagues.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Box>
      <ToggleButtonGroup size="small" exclusive value={category} onChange={(_, value) => value && setCategory(value)} aria-label="Ranking category">
        <ToggleButton value="batting">Batting</ToggleButton><ToggleButton value="bowling">Bowling</ToggleButton><ToggleButton value="allrounder">All rounder</ToggleButton>
      </ToggleButtonGroup>
      <Box component="select" aria-label="Season" value={period} onChange={(event) => setPeriod(event.target.value)} sx={{ minWidth: 145, height: 40, px: 1.25, borderRadius: 2, color: 'text.primary', bgcolor: 'background.paper', border: 1, borderColor: 'divider', font: 'inherit' }}>
        <option value="all">All time</option><option value="last3">Last 3 years</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}
      </Box>
    </Paper>
    <Paper variant="outlined" sx={{ overflow: 'hidden', borderRadius: 3 }}>
      {waitingForLeague || isLoading ? <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : error ? <Typography color="error" sx={{ p: 3 }}>{error instanceof Error ? error.message : 'Unable to load rankings.'}</Typography> : rankings.length === 0 ? <Box sx={{ p: 5, textAlign: 'center' }}><Typography variant="h6">No rankings available yet</Typography><Typography color="text.secondary">No player season stats are linked to this league yet.</Typography></Box> : <Box sx={{ overflowX: 'auto' }}><Table><TableHead><TableRow><TableCell>#</TableCell><TableCell>Player</TableCell><TableCell align="right">Matches</TableCell>{category !== 'bowling' && <><TableCell align="right">Runs</TableCell><TableCell align="right">Average</TableCell></>}{category !== 'batting' && <><TableCell align="right">Wickets</TableCell><TableCell align="right">Average</TableCell><TableCell align="right">Economy</TableCell></>}</TableRow></TableHead><TableBody>{rankings.map((player, index) => <TableRow key={player.id} hover><TableCell sx={{ color: index < 3 ? 'primary.main' : 'text.secondary', fontWeight: 800 }}>{String(index + 1).padStart(2, '0')}</TableCell><TableCell><Button component={RouterLink} to={`/players/${player.id}`} color="inherit" sx={{ textTransform: 'none', justifyContent: 'flex-start', gap: 1, fontWeight: 700 }}><Avatar src={player.image_url || undefined} sx={{ width: 32, height: 32, fontSize: 13 }}>{player.name.slice(0, 1)}</Avatar>{player.name}</Button></TableCell><TableCell align="right">{player.matches}</TableCell>{category !== 'bowling' && <><TableCell align="right" sx={{ fontWeight: 700 }}>{player.runs}</TableCell><TableCell align="right">{fmt(player.battingAverage)}</TableCell></>}{category !== 'batting' && <><TableCell align="right" sx={{ fontWeight: 700 }}>{player.wickets}</TableCell><TableCell align="right">{player.wickets ? fmt(player.bowlingAverage) : '—'}</TableCell><TableCell align="right">{player.bowlingEconomy ? fmt(player.bowlingEconomy) : '—'}</TableCell></>}</TableRow>)}</TableBody></Table></Box>}
    </Paper>
  </Container>;
}
