import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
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
    <main className="min-h-screen w-full bg-[#F5F6F3] pb-[calc(2rem+env(safe-area-inset-bottom))] dark:bg-[#111312]">
      {isLoading || error || !scorecard ? (
        <div className="mx-auto max-w-6xl space-y-5 px-3 py-8 sm:px-4">
          <div className="flex items-center justify-between">
            <Link
              to={buildResultsUrl(matchYear, leagueInfo?.key)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>
                {matchYear && leagueInfo
                  ? `Back to ${leagueInfo.shortCode} ${matchYear} Results`
                  : matchYear
                    ? `Back to ${matchYear} Results`
                    : 'Back to Results'}
              </span>
            </Link>
          </div>

          {isLoading ? (
            <div aria-label="Loading match details" role="status" className="space-y-4 py-8">
              <span className="sr-only">Loading match details</span>
              <div className="h-4 w-36 animate-pulse rounded bg-[#E1E5E1] dark:bg-white/10" />
              <div className="h-28 animate-pulse border-y border-[#E1E5E1] bg-white/60 dark:border-white/10 dark:bg-white/[0.03]" />
              <div className="h-10 animate-pulse rounded bg-[#E1E5E1] dark:bg-white/10" />
            </div>
          ) : error ? (
            <div role="alert" className="border-y border-[#E1E5E1] bg-white/70 p-6 text-sm text-[#1B2822] dark:border-white/10 dark:bg-white/[0.03] dark:text-[#F0F2EF]">
              Unable to load match scorecard:{' '}
              {error instanceof Error ? error.message : 'Unknown error'}
            </div>
          ) : (
            <div className="space-y-2 border-y border-[#E1E5E1] bg-white/70 p-8 text-center dark:border-white/10 dark:bg-white/[0.03]">
              <h1 className="font-display text-2xl font-semibold text-[#1B2822] dark:text-[#F0F2EF]">
                Match not found
              </h1>
              <p className="text-xs text-[#78827B] dark:text-[#A9B2AB]">
                This match record does not exist or is no longer published.
              </p>
            </div>
          )}
        </div>
      ) : (
        <MatchScorecardView scorecard={scorecard} showSourceMetadata={false} />
      )}
    </main>
  );
}
