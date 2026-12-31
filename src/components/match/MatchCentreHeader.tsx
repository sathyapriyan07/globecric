import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sanitizeUrl } from '../../lib/constants';

export interface MatchHeaderTeam {
  name: string;
  shortCode: string;
  logoUrl: string | null;
  color: string | null;
  score: string;
  overs: string;
  href: string | null;
}

function MatchTeamMark({ team }: { team: MatchHeaderTeam }) {
  const [failed, setFailed] = useState(false);
  const logo = sanitizeUrl(team.logoUrl);

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-9 w-9 shrink-0 object-contain sm:h-11 sm:w-11"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="grid h-9 w-9 shrink-0 place-items-center text-[10px] font-semibold text-white sm:h-11 sm:w-11"
      style={{ backgroundColor: team.color || '#073B2D' }}
    >
      {team.shortCode.slice(0, 4)}
    </span>
  );
}

function MatchTeamScore({
  team,
  align,
}: {
  team: MatchHeaderTeam;
  align: 'left' | 'right';
}) {
  const teamDetails = (
    <div className={`min-w-0 ${align === 'right' ? 'text-right' : 'text-left'}`}>
      {team.href ? (
        <Link
          to={team.href}
          className="block truncate text-xs text-[#526158] hover:text-[#073B2D] hover:underline dark:text-[#A9B2AB] dark:hover:text-white sm:text-sm"
        >
          {team.name}
        </Link>
      ) : (
        <span className="block truncate text-xs text-[#526158] dark:text-[#A9B2AB] sm:text-sm">
          {team.name}
        </span>
      )}
      <span className="block truncate text-[11px] font-semibold text-[#1B2822] dark:text-[#F0F2EF] sm:text-xs">
        {team.shortCode}
      </span>
    </div>
  );

  const teamScore = (
    <div className={`shrink-0 ${align === 'right' ? 'text-left' : 'text-right'}`}>
      <div className="whitespace-nowrap font-sans tabular-nums text-xl font-semibold leading-6 text-[#1B2822] dark:text-[#F0F2EF] sm:text-2xl">
        {team.score}
      </div>
      {team.overs && (
        <div className="mt-1 whitespace-nowrap text-[10px] text-[#78827B] dark:text-[#A9B2AB]">
          {team.overs}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
      {align === 'left' ? (
        <>
          <MatchTeamMark team={team} />
          {teamDetails}
          {teamScore}
        </>
      ) : (
        <>
          {teamScore}
          {teamDetails}
          <MatchTeamMark team={team} />
        </>
      )}
    </div>
  );
}

export function MatchBreadcrumb({
  seriesLabel,
  seriesHref,
  matchOrdinal,
}: {
  seriesLabel: string;
  seriesHref: string;
  matchOrdinal: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-xs">
      <Link
        to={seriesHref}
        className="inline-flex shrink-0 items-center gap-1 text-[#526158] hover:text-[#073B2D] dark:text-[#A9B2AB] dark:hover:text-white"
      >
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
        Results
      </Link>
      <span aria-hidden="true" className="text-[#A0AAA2]">/</span>
      <Link
        to={seriesHref}
        className="min-w-0 truncate text-[#526158] hover:text-[#073B2D] hover:underline dark:text-[#A9B2AB] dark:hover:text-white"
      >
        {seriesLabel || 'Match Centre'}
      </Link>
      <span aria-hidden="true" className="text-[#A0AAA2]">/</span>
      <span className="shrink-0 text-[#78827B] dark:text-[#A9B2AB]">{matchOrdinal}</span>
    </nav>
  );
}

export function TeamScoreComparison({
  homeTeam,
  awayTeam,
}: {
  homeTeam: MatchHeaderTeam;
  awayTeam: MatchHeaderTeam;
}) {
  return (
    <div className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-center gap-2 border-y border-[#E1E5E1] py-4 dark:border-white/10 sm:gap-4 sm:py-5">
      <MatchTeamScore team={homeTeam} align="left" />
      <span className="text-center text-[10px] font-medium text-[#78827B] dark:text-[#A9B2AB]">
        vs
      </span>
      <MatchTeamScore team={awayTeam} align="right" />
    </div>
  );
}

export function MatchResult({ result }: { result: string }) {
  if (!result) return null;

  return (
    <p className="mt-3 text-center text-sm font-medium text-[#073B2D] dark:text-[#C7D9CE]">
      {result}
    </p>
  );
}

export function MatchHeader({
  seriesLabel,
  seriesHref,
  matchOrdinal,
  stage,
  status,
  result,
  date,
  time,
  venue,
  homeTeam,
  awayTeam,
}: {
  seriesLabel: string;
  seriesHref: string;
  matchOrdinal: string;
  stage: string | null;
  status: string;
  result: string;
  date: string;
  time: string;
  venue: string;
  homeTeam: MatchHeaderTeam;
  awayTeam: MatchHeaderTeam;
}) {
  return (
    <header className="border-b border-[#E1E5E1] bg-[#F5F6F3] py-4 dark:border-white/10 dark:bg-[#111312] sm:py-5">
      <div className="mx-auto max-w-7xl px-3 sm:px-6">
        <MatchBreadcrumb
          seriesLabel={seriesLabel}
          seriesHref={seriesHref}
          matchOrdinal={matchOrdinal}
        />
        <h1 className="sr-only">
          {matchOrdinal}: {homeTeam.name} vs {awayTeam.name}
        </h1>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[#526158] dark:text-[#A9B2AB]">
              {seriesLabel}
              {stage ? ` · ${stage}` : ''}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[#526158] dark:text-[#A9B2AB]">
            {status === 'Live' && (
              <span className="h-1.5 w-1.5 rounded-full bg-[#B44B39]" aria-hidden="true" />
            )}
            {status}
          </span>
        </div>

        <TeamScoreComparison homeTeam={homeTeam} awayTeam={awayTeam} />
        <MatchResult result={result} />
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#78827B] dark:text-[#A9B2AB]">
          {date && <span>{date}</span>}
          {time && <span>{time}</span>}
          {venue && <span className="text-center">{venue}</span>}
        </div>
      </div>
    </header>
  );
}

export type MatchCentreTab = 'summary' | 'scorecard' | 'info';

const MATCH_TABS: Array<{ key: MatchCentreTab; label: string }> = [
  { key: 'summary', label: 'Summary' },
  { key: 'scorecard', label: 'Scorecard' },
  { key: 'info', label: 'Match Info' },
];

export function MatchTabs({
  selectedKey,
  onSelectionChange,
}: {
  selectedKey: MatchCentreTab;
  onSelectionChange: (key: MatchCentreTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Match sections"
      className="grid grid-cols-3 border-b border-[#E1E5E1] dark:border-white/10"
    >
      {MATCH_TABS.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          id={`match-tab-${tab.key}`}
          aria-selected={selectedKey === tab.key}
          aria-controls={`match-panel-${tab.key}`}
          tabIndex={selectedKey === tab.key ? 0 : -1}
          onClick={() => onSelectionChange(tab.key)}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const currentIndex = MATCH_TABS.findIndex((item) => item.key === selectedKey);
            const nextIndex =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? MATCH_TABS.length - 1
                  : (currentIndex +
                      (event.key === 'ArrowRight' ? 1 : MATCH_TABS.length - 1)) %
                    MATCH_TABS.length;
            const nextTab = MATCH_TABS[nextIndex];
            if (!nextTab) return;
            onSelectionChange(nextTab.key);
            document.getElementById(`match-tab-${nextTab.key}`)?.focus();
          }}
          className={`min-h-10 border-b-2 px-2 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#073B2D] sm:min-h-11 sm:text-sm ${
            selectedKey === tab.key
              ? 'border-[#073B2D] text-[#073B2D] dark:border-[#B7D1BF] dark:text-[#D3E5D8]'
              : 'border-transparent text-[#78827B] hover:text-[#1B2822] dark:text-[#A9B2AB] dark:hover:text-white'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
