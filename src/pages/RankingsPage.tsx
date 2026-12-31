import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDownward, ArrowUpward, HorizontalRule } from '@mui/icons-material';
import { Avatar, Box, Button, CircularProgress, Container, Paper, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useLeagues } from '../hooks/useQueries';
import { useLeagueRankings, type LeagueRankingSettings } from '../hooks/useMatchQueries';
import { useAuth } from '../context/AuthContext';
import { getSupabase } from '../lib/supabase';

type Category = 'batter' | 'bowler' | 'allrounder';
type Period = 'overall' | string;
type PlayerRanking = {
  id: string;
  name: string;
  team: string;
  lastTeamDate: string;
  matches: Set<string>;
  batInnings: number;
  batOuts: number;
  runs: number;
  batBalls: number;
  batPoints: number;
  bowlInnings: number;
  wickets: number;
  bowlBalls: number;
  conceded: number;
  bowlPoints: number;
  rating: number;
};

const DEFAULT_SETTINGS: LeagueRankingSettings = {
  points_per_wicket: 20,
  season_divisor_bonus: 3,
  overall_divisor_bonus: 10,
  season_batter_min_innings: 5,
  season_batter_min_balls: 60,
  season_bowler_min_innings: 5,
  season_bowler_min_balls: 90,
  season_allrounder_min_matches: 5,
  season_allrounder_min_bat_balls: 40,
  season_allrounder_min_bowl_balls: 60,
  overall_batter_min_innings: 25,
  overall_batter_min_balls: 300,
  overall_bowler_min_innings: 25,
  overall_bowler_min_balls: 450,
  overall_allrounder_min_matches: 25,
  overall_allrounder_min_bat_balls: 200,
  overall_allrounder_min_bowl_balls: 300,
};

const formatNumber = (value: number, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const adjustedPointsPerInning = (points: number, innings: number, bonus: number) => {
  const denominator = innings + bonus;
  return denominator > 0 ? points / denominator : 0;
};
const toBalls = (overs: string) => {
  const [whole = '0', remainder = '0'] = String(overs).split('.');
  return (Number(whole) || 0) * 6 + Math.min(5, Number(remainder) || 0);
};
const normalized = (value: string) => value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
const isBowlerCreditedDismissal = (kind: string) =>
  ['bowled', 'caught', 'lbw', 'stumped', 'hit wicket', 'caught and bowled'].includes(normalized(kind));
const isNoResult = (result: string) => /\bno result\b|\babandoned\b/i.test(normalized(result));

function seasonKey(match: { season: string; match_date: string }) {
  return match.season.trim() || match.match_date.slice(0, 4);
}

export function RankingsPage() {
  const { data: leagues = [], isLoading: leaguesLoading } = useLeagues(true);
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [leagueId, setLeagueId] = useState('');
  const [category, setCategory] = useState<Category>('batter');
  const [period, setPeriod] = useState<Period>('overall');
  const [settings, setSettings] = useState<LeagueRankingSettings>(DEFAULT_SETTINGS);
  const [saveMessage, setSaveMessage] = useState('');
  const selectedLeague = leagueId || leagues[0]?.id || '';
  const selectedLeagueName = leagues.find((league) => league.id === selectedLeague)?.name ?? '';
  const { data, isLoading, error } = useLeagueRankings(selectedLeague);

  useEffect(() => {
    setSettings({ ...DEFAULT_SETTINGS, ...data?.settings });
    setSaveMessage('');
  }, [data?.settings, selectedLeague]);

  const seasons = useMemo(() => {
    const latestDateBySeason = new Map<string, string>();
    for (const match of data?.matches ?? []) {
      const key = seasonKey(match);
      const currentLatest = latestDateBySeason.get(key) ?? '';
      if (match.match_date > currentLatest) latestDateBySeason.set(key, match.match_date);
    }
    return [...latestDateBySeason.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([key]) => key);
  }, [data]);

  const buildRankings = (rankingPeriod: Period) => {
    if (!data || !selectedLeague) return [] as Array<PlayerRanking & { rank: number }>;
    const overall = rankingPeriod === 'overall';
    const scopedMatches = data.matches.filter((match) =>
      (overall || seasonKey(match) === rankingPeriod) &&
      !isNoResult(match.match_result ?? '')
    );
    const matchById = new Map(scopedMatches.map((match) => [match.id, match]));
    const matchIds = new Set(matchById.keys());
    const innings = data.innings.filter((inn) => matchIds.has(inn.match_id) && !inn.super_over);
    const inningsById = new Map(innings.map((inn) => [inn.id, inn]));
    const batting = data.batting.filter((row) => matchIds.has(row.match_id) && inningsById.has(row.innings_id) && !row.did_not_bat);
    const bowling = data.bowling.filter((row) => matchIds.has(row.match_id) && inningsById.has(row.innings_id));

    const runsOffBatByMatch = new Map<string, number>();
    for (const row of batting) runsOffBatByMatch.set(row.match_id, (runsOffBatByMatch.get(row.match_id) ?? 0) + Number(row.runs || 0));
    const legalBallsByMatch = new Map<string, number>();
    for (const row of bowling) legalBallsByMatch.set(row.match_id, (legalBallsByMatch.get(row.match_id) ?? 0) + Number(row.balls_bowled || 0));
    const parByMatch = new Map<string, number>();
    for (const matchId of matchIds) {
      const balls = legalBallsByMatch.get(matchId) ?? 0;
      if (balls > 0) parByMatch.set(matchId, (runsOffBatByMatch.get(matchId) ?? 0) / balls);
    }

    const playerMap = new Map<string, PlayerRanking>();
    const getPlayer = (playerId: string | null, playerName: string): PlayerRanking | null => {
      if (!playerId) return null;
      let player = playerMap.get(playerId);
      if (!player) {
        player = { id: playerId, name: data.players.get(playerId)?.name || playerName, team: '', lastTeamDate: '', matches: new Set(), batInnings: 0, batOuts: 0, runs: 0, batBalls: 0, batPoints: 0, bowlInnings: 0, wickets: 0, bowlBalls: 0, conceded: 0, bowlPoints: 0, rating: 0 };
        playerMap.set(playerId, player);
      }
      return player;
    };
    const setTeam = (player: PlayerRanking, teamName: string, matchId: string) => {
      const date = matchById.get(matchId)?.match_date ?? '';
      if (date >= player.lastTeamDate) {
        player.team = teamName;
        player.lastTeamDate = date;
      }
    };

    for (const matchId of matchIds) {
      const par = parByMatch.get(matchId);
      if (par === undefined) continue;
      for (const inn of innings.filter((item) => item.match_id === matchId)) {
        const inningsBatting = batting.filter((row) => row.innings_id === inn.id);
        for (const row of inningsBatting) {
          const player = getPlayer(row.player_id, row.player_name);
          if (!player) continue;
          const runs = Number(row.runs) || 0;
          const balls = Number(row.balls) || 0;
          player.runs += runs;
          player.batBalls += balls;
          player.batInnings += 1;
          if (!row.is_not_out) player.batOuts += 1;
          player.batPoints += runs + (runs - balls * par);
          player.matches.add(matchId);
          setTeam(player, inn.batting_team_name, matchId);
        }

        const inningsBowling = bowling.filter((row) => row.innings_id === inn.id);
        const bowlerIdsByName = new Map(inningsBowling.map((row) => [normalized(row.player_name), row.player_id]));
        const creditedWickets = new Map<string, number>();
        for (const dismissed of inningsBatting) {
          if (!isBowlerCreditedDismissal(dismissed.dismissal_kind)) continue;
          const bowlerId = dismissed.bowler_player_id || bowlerIdsByName.get(normalized(dismissed.bowler_name)) || null;
          if (bowlerId) creditedWickets.set(bowlerId, (creditedWickets.get(bowlerId) ?? 0) + 1);
        }
        for (const row of inningsBowling) {
          const player = getPlayer(row.player_id, row.player_name);
          if (!player) continue;
          const wickets = creditedWickets.get(row.player_id ?? '') ?? 0;
          const balls = Number(row.balls_bowled) || 0;
          const conceded = Number(row.runs_conceded) || 0;
          player.wickets += wickets;
          player.bowlBalls += balls;
          player.conceded += conceded;
          player.bowlInnings += 1;
          player.bowlPoints += settings.points_per_wicket * wickets + (balls * par - conceded);
          player.matches.add(matchId);
          setTeam(player, inn.bowling_team_name, matchId);
        }
      }
    }

    const denominatorBonus = overall ? settings.overall_divisor_bonus : settings.season_divisor_bonus;
    for (const player of playerMap.values()) {
      player.rating = category === 'batter'
        ? adjustedPointsPerInning(player.batPoints, player.batInnings, denominatorBonus)
        : category === 'bowler'
          ? adjustedPointsPerInning(player.bowlPoints, player.bowlInnings, denominatorBonus)
          : 0;
    }

    const batterQualified = (player: PlayerRanking) => overall
      ? player.batInnings >= settings.overall_batter_min_innings && player.batBalls >= settings.overall_batter_min_balls
      : player.batInnings >= settings.season_batter_min_innings && player.batBalls >= settings.season_batter_min_balls;
    const bowlerQualified = (player: PlayerRanking) => overall
      ? player.bowlInnings >= settings.overall_bowler_min_innings && player.bowlBalls >= settings.overall_bowler_min_balls
      : player.bowlInnings >= settings.season_bowler_min_innings && player.bowlBalls >= settings.season_bowler_min_balls;
    const allrounderQualified = (player: PlayerRanking) => overall
      ? player.matches.size >= settings.overall_allrounder_min_matches && player.batBalls >= settings.overall_allrounder_min_bat_balls && player.bowlBalls >= settings.overall_allrounder_min_bowl_balls
      : player.matches.size >= settings.season_allrounder_min_matches && player.batBalls >= settings.season_allrounder_min_bat_balls && player.bowlBalls >= settings.season_allrounder_min_bowl_balls;

    const qualifiedBatters = [...playerMap.values()].filter(batterQualified);
    const qualifiedBowlers = [...playerMap.values()].filter(bowlerQualified);
    const bestBatting = Math.max(0, ...qualifiedBatters.map((player) => adjustedPointsPerInning(player.batPoints, player.batInnings, denominatorBonus)));
    const bestBowling = Math.max(0, ...qualifiedBowlers.map((player) => adjustedPointsPerInning(player.bowlPoints, player.bowlInnings, denominatorBonus)));
    const qualified = category === 'batter' ? qualifiedBatters : category === 'bowler' ? qualifiedBowlers : [...playerMap.values()].filter(allrounderQualified);
    const ranked = qualified.map((player) => {
      if (category === 'allrounder') {
        const battingScaled = bestBatting > 0 ? Math.max(0, adjustedPointsPerInning(player.batPoints, player.batInnings, denominatorBonus)) / bestBatting * 1000 : 0;
        const bowlingScaled = bestBowling > 0 ? Math.max(0, adjustedPointsPerInning(player.bowlPoints, player.bowlInnings, denominatorBonus)) / bestBowling * 1000 : 0;
        player.rating = Math.sqrt(battingScaled * bowlingScaled);
      }
      return player;
    }).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
    return ranked.map((player, index) => ({ ...player, rank: index + 1 }));
  };

  const rowsBase = useMemo(() => buildRankings(period), [data, selectedLeague, category, period, settings]);
  const selectedSeasonIndex = seasons.indexOf(period);
  const previousSeason = period === 'overall' || selectedSeasonIndex < 0 ? undefined : seasons[selectedSeasonIndex + 1];
  const previousSeasonRows = useMemo(
    () => previousSeason ? buildRankings(previousSeason) : [],
    [data, selectedLeague, category, previousSeason, settings]
  );
  const previousRankByPlayer = useMemo(
    () => new Map(previousSeasonRows.map((player) => [player.id, player.rank])),
    [previousSeasonRows]
  );
  const rows = useMemo(() => rowsBase.map((player) => {
    const previousRank = previousRankByPlayer.get(player.id);
    return {
      ...player,
      previousRank,
      movement: previousSeason === undefined ? 'unavailable' as const : previousRank === undefined ? 'new' as const : player.rank < previousRank ? 'up' as const : player.rank > previousRank ? 'down' as const : 'same' as const,
      movementPlaces: previousRank === undefined ? 0 : Math.abs(previousRank - player.rank),
    };
  }), [rowsBase, previousRankByPlayer, previousSeason]);

  const saveSettings = async () => {
    if (!selectedLeague) return;
    setSaveMessage('Saving…');
    const { error: saveError } = await (getSupabase().from('league_ranking_settings' as any) as any)
      .upsert({ league_id: selectedLeague, ...settings, updated_at: new Date().toISOString() }, { onConflict: 'league_id' });
    if (saveError) {
      setSaveMessage(`Could not save settings: ${saveError.message}`);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['league-rankings-data', selectedLeague] });
    setSaveMessage('Settings saved');
  };

  const overall = period === 'overall';
  const settingFields: Array<[keyof LeagueRankingSettings, string]> = [
    ['points_per_wicket', 'Points per wicket'],
    ['season_divisor_bonus', 'Season denominator +'],
    ['overall_divisor_bonus', 'Overall denominator +'],
    ['season_batter_min_innings', 'Season batter innings'],
    ['season_batter_min_balls', 'Season batter balls'],
    ['season_bowler_min_innings', 'Season bowler innings'],
    ['season_bowler_min_balls', 'Season bowler balls'],
    ['season_allrounder_min_matches', 'Season all-rounder matches'],
    ['season_allrounder_min_bat_balls', 'Season all-rounder bat balls'],
    ['season_allrounder_min_bowl_balls', 'Season all-rounder bowl balls'],
    ['overall_batter_min_innings', 'Overall batter innings'],
    ['overall_batter_min_balls', 'Overall batter balls'],
    ['overall_bowler_min_innings', 'Overall bowler innings'],
    ['overall_bowler_min_balls', 'Overall bowler balls'],
    ['overall_allrounder_min_matches', 'Overall all-rounder matches'],
    ['overall_allrounder_min_bat_balls', 'Overall all-rounder bat balls'],
    ['overall_allrounder_min_bowl_balls', 'Overall all-rounder bowl balls'],
  ];

  return <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
    <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1.5 }}>League performance</Typography>
    <Typography variant="h3" sx={{ fontWeight: 800, letterSpacing: '-.04em', mb: 1 }}>Player Rankings</Typography>
    <Typography color="text.secondary" sx={{ mb: 3 }}>Par-adjusted T20 batting, bowling and all-rounder rankings by league and season.</Typography>
    <Paper variant="outlined" sx={{ p: { xs: 1.5, md: 2 }, mb: 2, borderRadius: 3, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
      <TextSelect value={selectedLeague} onChange={setLeagueId} label="League">{leagues.map((league) => <option key={league.id} value={league.id}>{league.name}</option>)}</TextSelect>
      <TextSelect value={period} onChange={setPeriod} label="Year or overall">
        <option value="overall">Overall</option>
        {seasons.map((season) => <option key={season} value={season}>{season}</option>)}
      </TextSelect>
      <ToggleButtonGroup size="small" exclusive value={category} onChange={(_, value: Category | null) => value && setCategory(value)} aria-label="Ranking category">
        <ToggleButton value="batter">Batter</ToggleButton><ToggleButton value="bowler">Bowler</ToggleButton><ToggleButton value="allrounder">All-rounder</ToggleButton>
      </ToggleButtonGroup>
    </Paper>

    {isAdmin && <Paper variant="outlined" sx={{ mb: 2, borderRadius: 3, p: 1.5 }}>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Ranking settings for {selectedLeagueName || 'this league'}</summary>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 1.25, mt: 2 }}>
          {settingFields.map(([key, label]) => <label key={key} style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            {label}
            <input type="number" min={0} step={1} value={settings[key]} onChange={(event) => setSettings((previous) => ({ ...previous, [key]: Math.max(0, Number(event.target.value) || 0) }))} style={{ width: '100%', height: 34, padding: '0 8px', border: '1px solid #8885', borderRadius: 8, background: 'transparent', color: 'inherit' }} />
          </label>)}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.5 }}>
          <Button size="small" variant="contained" onClick={saveSettings}>Save settings</Button>
          {saveMessage && <Typography variant="caption" color="text.secondary">{saveMessage}</Typography>}
        </Box>
      </details>
    </Paper>}

    <Paper variant="outlined" sx={{ overflow: 'hidden', borderRadius: 3 }}>
      {leaguesLoading || (Boolean(selectedLeague) && isLoading) ? <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>
        : error ? <Typography color="error" sx={{ p: 3 }}>{error instanceof Error ? error.message : 'Unable to load rankings.'}</Typography>
          : rows.length === 0 ? <Box sx={{ p: 5, textAlign: 'center' }}><Typography variant="h6">No eligible players found</Typography><Typography color="text.secondary">Completed T20 scorecards must meet the selected category minimums.</Typography></Box>
            : <Box sx={{ overflowX: 'auto' }}><Table size="small"><TableHead><TableRow><TableCell>#</TableCell><TableCell>{previousSeason ? `vs ${previousSeason}` : 'Change'}</TableCell><TableCell>Player</TableCell><TableCell>Team</TableCell><TableCell align="right">Matches</TableCell><TableCell align="right">Rating</TableCell>
              {category !== 'bowler' && <><TableCell align="right">Innings</TableCell><TableCell align="right">Runs</TableCell><TableCell align="right">Balls</TableCell><TableCell align="right">Bat Avg</TableCell><TableCell align="right">Bat Pts</TableCell></>}
              {category !== 'batter' && <><TableCell align="right">Bowl Inns</TableCell><TableCell align="right">Wickets</TableCell><TableCell align="right">Bowl Balls</TableCell><TableCell align="right">Conceded</TableCell><TableCell align="right">Economy</TableCell><TableCell align="right">Bowl Pts</TableCell></>}
            </TableRow></TableHead><TableBody>{rows.slice(0, 100).map((player) => <TableRow key={player.id} hover>
              <TableCell sx={{ color: player.rank <= 3 ? 'primary.main' : 'text.secondary', fontWeight: 800 }}>{String(player.rank).padStart(2, '0')}</TableCell>
              <TableCell>
                {player.movement === 'unavailable' ? <Typography component="span" color="text.disabled" title="No previous-season comparison">—</Typography>
                  : player.movement === 'same' ? <HorizontalRule fontSize="small" color="disabled" titleAccess="Rank unchanged from previous season" />
                    : player.movement === 'new' ? <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, color: 'success.main', fontSize: 11, fontWeight: 700 }} title="Newly ranked this season"><ArrowUpward sx={{ fontSize: 16 }} />NEW</Box>
                      : <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, color: player.movement === 'up' ? 'success.main' : 'error.main', fontSize: 12, fontWeight: 700 }} title={`Moved ${player.movement === 'up' ? 'up' : 'down'} ${player.movementPlaces} places from #${player.previousRank} last season`}>
                        {player.movement === 'up' ? <ArrowUpward sx={{ fontSize: 17 }} /> : <ArrowDownward sx={{ fontSize: 17 }} />}{player.movementPlaces}
                      </Box>}
              </TableCell>
              <TableCell><Button component={RouterLink} to={`/players/${player.id}`} color="inherit" sx={{ textTransform: 'none', justifyContent: 'flex-start', gap: 1, fontWeight: 700, whiteSpace: 'nowrap' }}><Avatar src={data?.players.get(player.id)?.image_url || undefined} alt={player.name} sx={{ width: 30, height: 30, fontSize: 13 }}>{player.name.slice(0, 1)}</Avatar>{player.name}</Button></TableCell>
              <TableCell>{player.team || '—'}</TableCell><TableCell align="right">{player.matches.size}</TableCell><TableCell align="right" sx={{ color: 'primary.main', fontWeight: 800 }}>{formatNumber(player.rating)}</TableCell>
              {category !== 'bowler' && <><TableCell align="right">{player.batInnings}</TableCell><TableCell align="right">{player.runs}</TableCell><TableCell align="right">{player.batBalls}</TableCell><TableCell align="right">{player.batOuts ? formatNumber(player.runs / player.batOuts) : '—'}</TableCell><TableCell align="right">{formatNumber(player.batPoints)}</TableCell></>}
              {category !== 'batter' && <><TableCell align="right">{player.bowlInnings}</TableCell><TableCell align="right">{player.wickets}</TableCell><TableCell align="right">{player.bowlBalls}</TableCell><TableCell align="right">{player.conceded}</TableCell><TableCell align="right">{player.bowlBalls ? formatNumber(player.conceded / player.bowlBalls * 6) : '—'}</TableCell><TableCell align="right">{formatNumber(player.bowlPoints)}</TableCell></>}
            </TableRow>)}</TableBody></Table></Box>}
    </Paper>
  </Container>;
}

function TextSelect({ value, onChange, label, children }: { value: string; onChange: (value: string) => void; label: string; children: ReactNode }) {
  return <Box component="select" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} sx={{ minWidth: 145, height: 38, px: 1.25, borderRadius: 2, color: 'text.primary', bgcolor: 'background.paper', border: 1, borderColor: 'divider', font: 'inherit' }}>{children}</Box>;
}
