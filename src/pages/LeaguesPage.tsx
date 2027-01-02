import { useMemo, useState } from 'react';
import { ArrowRight, Search, Trophy } from '../components/ui/muiIcons';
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
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import { NationalityFlag } from '../components/NationalityFlag';
import { SetupBanner } from '../components/SetupBanner';
import { useLeagues } from '../hooks/useQueries';
import { getDisplayCompetitionName } from '../lib/resultsLeague';
import { isSupabaseConfigured } from '../lib/supabase';

export function LeaguesPage() {
  const {
    data: leagues = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useLeagues(true);
  const [search, setSearch] = useState('');

  const filteredLeagues = useMemo(() => {
    const query = search.trim().toLowerCase();
    return leagues.filter(
      (league) =>
        !query ||
        league.code.toLowerCase().includes(query) ||
        league.name.toLowerCase().includes(query) ||
        league.country.toLowerCase().includes(query) ||
        league.season.toLowerCase().includes(query)
    );
  }, [leagues, search]);

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  return (
    <Container component="main" maxWidth="lg" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: { xs: 2, sm: 3 } }}>
      <Box component="header" sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2 }}>
        <Box>
          <Typography variant="overline" color="text.secondary">Competition directory</Typography>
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
            Leagues
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Browse competitions, teams, and player rosters
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" aria-live="polite">
          {isLoading ? 'Loading leagues…' : `${filteredLeagues.length} active leagues`}
        </Typography>
      </Box>

      <TextField
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search leagues, countries, or seasons"
        aria-label="Search leagues"
        size="small"
        fullWidth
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

      {isError ? (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={() => void refetch()}>Try again</Button>}
        >
          <Typography component="div" sx={{ fontWeight: 600 }}>Could not load leagues</Typography>
          {error instanceof Error ? error.message : 'Unexpected database error'}
        </Alert>
      ) : isLoading ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2 }}>
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} variant="rounded" height={112} />
          ))}
        </Box>
      ) : filteredLeagues.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 6 }}>
          <Trophy size={30} aria-hidden="true" />
          <Typography component="h2" variant="h6" sx={{ mt: 1.5 }}>
            {leagues.length === 0 ? 'No active leagues yet' : 'No leagues match your search'}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            {leagues.length === 0
              ? 'Active leagues will appear here when they are available'
              : 'Try a different league, country, or season'}
          </Typography>
        </Box>
      ) : (
        <Box component="section" aria-label="Leagues" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }, gap: 2 }}>
          {filteredLeagues.map((league) => (
            <Card
              key={league.id}
              variant="outlined"
              sx={{
                overflow: 'hidden',
                backgroundImage: "url('/assets/player-detail-hero.png')",
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                transition: 'border-color 150ms ease',
                '&:hover': { borderColor: 'rgba(255, 255, 255, 0.75)' },
              }}
            >
              <CardActionArea component={Link} to={`/leagues/${encodeURIComponent(league.code)}`} sx={{ height: '100%' }}>
                <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 112 }}>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <NationalityFlag nationality={league.country} size="xs" />
                      <Typography variant="caption" noWrap sx={{ color: '#FFFFFF', textShadow: '0 1px 8px rgba(0,0,0,.45)' }}>{league.country}</Typography>
                    </Box>
                    <Typography
                      component="h2"
                      variant="subtitle1"
                      sx={{
                        color: '#FFFFFF',
                        fontFamily: '"Hundred Display", sans-serif',
                        fontWeight: 400,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        wordSpacing: '0.12em',
                        textShadow: '0 1px 10px rgba(0,0,0,.45)',
                      }}
                      noWrap
                    >
                      {getDisplayCompetitionName(league.name)}
                    </Typography>
                  </Box>
                  <ArrowRight size={18} aria-hidden="true" />
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </Box>
      )}
    </Container>
  );
}
