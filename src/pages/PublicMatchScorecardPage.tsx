import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from '../components/ui/muiIcons';
import { Alert, Box, Button, Container, Paper, Skeleton, Typography } from '@mui/material';
import { MatchScorecardView } from '../components/match/MatchScorecardView';
import { useMatchScorecard } from '../hooks/useMatchQueries';
import { buildResultsUrl, getMatchLeagueInfo } from '../lib/resultsLeague';

export function PublicMatchScorecardPage() {
  const { id } = useParams<{ id: string }>();
  const { data: scorecard, isLoading, error } = useMatchScorecard(id);
  const matchYear =
    (scorecard?.match.match_date ?? '').match(/^(\d{4})/)?.[1] ??
    (scorecard?.match.season ?? '').match(/(\d{4})/)?.[1] ??
    null;
  const leagueInfo = scorecard ? getMatchLeagueInfo(scorecard.match) : null;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary' }}>
      {isLoading || error || !scorecard ? (
        <Container component="main" maxWidth="lg" sx={{ py: 4, pb: 'calc(6rem + env(safe-area-inset-bottom))' }}>
          <Box sx={{ mb: 3 }}>
            <Button
              component={Link}
              to={buildResultsUrl(matchYear, leagueInfo?.key)}
              startIcon={<ArrowLeft size={16} />}
              color="inherit"
              size="small"
            >
              {matchYear && leagueInfo
                ? `Back to ${leagueInfo.shortCode} ${matchYear} results`
                : matchYear
                  ? `Back to ${matchYear} results`
                  : 'Back to results'}
            </Button>
          </Box>

          {isLoading ? (
            <Box aria-label="Loading match details" role="status" sx={{ display: 'flex', flexDirection: 'column', gap: 2, py: 3 }}>
              <Skeleton width={144} height={20} />
              <Skeleton variant="rounded" height={112} />
              <Skeleton variant="rounded" height={40} />
            </Box>
          ) : error ? (
            <Alert severity="error">
              Unable to load match scorecard:{' '}
              {error instanceof Error ? error.message : 'Unknown error'}
            </Alert>
          ) : (
            <Paper component="section" variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
              <Typography component="h1" variant="h5">Match not found</Typography>
              <Typography color="text.secondary" sx={{ mt: 1 }}>
                This match record does not exist or is no longer published
              </Typography>
            </Paper>
          )}
        </Container>
      ) : (
        <MatchScorecardView scorecard={scorecard} showSourceMetadata={false} />
      )}
    </Box>
  );
}
