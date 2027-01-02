import { useState } from 'react';
import { Box, Stack } from '@mui/system';
import { Button, Link as MuiLink, Tab, Tabs, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { ArrowLeft } from '../ui/muiIcons';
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

function MatchTeamMark({ team, size = 'score' }: { team: MatchHeaderTeam; size?: 'score' | 'result' }) {
  const [failed, setFailed] = useState(false);
  const logo = sanitizeUrl(team.logoUrl);
  const markSize = size === 'result'
    ? { xs: 64, sm: 76 }
    : { xs: 56, sm: 68 };

  if (logo && !failed) {
    return (
      <Box
        component="img"
        src={logo}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        sx={{ width: markSize, height: markSize, flexShrink: 0, objectFit: 'contain' }}
      />
    );
  }

  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        display: 'grid',
        width: markSize,
        height: markSize,
        flexShrink: 0,
        placeItems: 'center',
        bgcolor: team.color || 'primary.main',
        color: 'common.white',
        fontSize: 10,
        fontWeight: 600,
      }}
    >
      {team.shortCode.slice(0, 4)}
    </Box>
  );
}

function MatchTeamScore({
  team,
  align,
}: {
  team: MatchHeaderTeam;
  align: 'left' | 'right';
}) {
  const scoreTextAlign = align === 'right' ? 'left' : 'right';
  const teamScore = (
    <Box sx={{ flexShrink: 0, textAlign: scoreTextAlign }}>
      <Typography
        sx={{
          whiteSpace: 'nowrap',
          fontFamily: '"Hundred Display", sans-serif',
          fontSize: { xs: 20, sm: 24 },
          lineHeight: 1.25,
          fontWeight: 400,
          letterSpacing: '0.04em',
        }}
      >
        {team.score}
      </Typography>
      {team.overs && (
        <Typography color="text.secondary" sx={{ mt: 0.25, whiteSpace: 'nowrap', fontSize: 10 }}>
          {team.overs}
        </Typography>
      )}
    </Box>
  );

  return (
    <Stack
      direction="row"
      spacing={{ xs: 1, sm: 1.5 }}
      sx={{ width: '100%', minWidth: 0, alignItems: 'center', justifyContent: 'space-between' }}
    >
      {align === 'left' ? (
        <>
          <MatchTeamMark team={team} />
          {teamScore}
        </>
      ) : (
        <>
          {teamScore}
          <MatchTeamMark team={team} />
        </>
      )}
    </Stack>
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
    <Box
      component="nav"
      aria-label="Breadcrumb"
      sx={{ display: 'flex', minWidth: 0, alignItems: 'center', gap: 1 }}
    >
      <Button
        component={RouterLink}
        to={seriesHref}
        size="small"
        color="inherit"
        startIcon={<ArrowLeft aria-hidden="true" />}
        sx={{ minWidth: 0, px: 0, color: 'text.secondary', fontSize: 12, '&:hover': { color: 'primary.main', bgcolor: 'transparent' } }}
      >
        Results
      </Button>
      <Typography aria-hidden="true" color="text.disabled" variant="caption">/</Typography>
      <MuiLink
        component={RouterLink}
        to={seriesHref}
        underline="hover"
        color="text.secondary"
        noWrap
        sx={{ minWidth: 0, fontSize: 12 }}
      >
        {seriesLabel || 'Match Centre'}
      </MuiLink>
      <Typography aria-hidden="true" color="text.disabled" variant="caption">/</Typography>
      <Typography noWrap color="text.secondary" sx={{ flexShrink: 0, fontSize: 12 }}>
        {matchOrdinal}
      </Typography>
    </Box>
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
    <Box
      sx={{
        display: 'grid',
        minWidth: 0,
        gridTemplateColumns: 'minmax(0, 1fr) 28px minmax(0, 1fr)',
        alignItems: 'center',
        gap: { xs: 1, sm: 2 },
        mt: 1.5,
        py: { xs: 2, sm: 2.5 },
      }}
    >
      <MatchTeamScore team={homeTeam} align="left" />
      <Typography
        align="center"
        color="text.secondary"
        sx={{
          fontFamily: '"Hundred Display", sans-serif',
          fontSize: 12,
          fontWeight: 400,
          textTransform: 'uppercase',
        }}
      >
        vs
      </Typography>
      <MatchTeamScore team={awayTeam} align="right" />
    </Box>
  );
}

function getTeamByResult(
  result: string,
  homeTeam: MatchHeaderTeam,
  awayTeam: MatchHeaderTeam
): MatchHeaderTeam | null {
  const normalized = result.trim().toLowerCase();
  if (!normalized) return null;
  const candidates = [homeTeam, awayTeam];
  return candidates.find((team) =>
    normalized.includes(team.name.trim().toLowerCase()) ||
    normalized.includes(team.shortCode.trim().toLowerCase())
  ) ?? null;
}

function getContrastText(hex: string | null): string {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return '#FFFFFF';
  const red = parseInt(hex.slice(1, 3), 16);
  const green = parseInt(hex.slice(3, 5), 16);
  const blue = parseInt(hex.slice(5, 7), 16);
  const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
  return luminance > 150 ? '#111111' : '#FFFFFF';
}

export function MatchResult({
  result,
  homeTeam,
  awayTeam,
}: {
  result: string;
  homeTeam: MatchHeaderTeam;
  awayTeam: MatchHeaderTeam;
}) {
  if (!result) return null;

  const winner = getTeamByResult(result, homeTeam, awayTeam);
  const background = winner?.color || 'primary.main';
  const textColor = getContrastText(winner?.color ?? null);

  return (
    <Box
      sx={{
        mt: 1.5,
        minHeight: { xs: 96, sm: 112 },
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) auto',
        alignItems: 'center',
        gap: { xs: 2, sm: 4 },
        px: { xs: 2.5, sm: 4 },
        py: { xs: 1.25, sm: 1.75 },
        bgcolor: background,
        color: textColor,
        overflow: 'hidden',
      }}
    >
      <Typography
        component="p"
        sx={{
          maxWidth: 620,
          fontFamily: '"Hundred Display", sans-serif',
          fontSize: { xs: 16, sm: 20 },
          lineHeight: 1.02,
          fontWeight: 400,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          wordSpacing: '0.12em',
        }}
      >
        {result}
      </Typography>
      {winner && (
        <MatchTeamMark team={winner} size="result" />
      )}
    </Box>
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
    <Box
      component="header"
      sx={{
        borderBottom: 1,
        borderColor: 'divider',
        bgcolor: 'background.default',
        py: { xs: 2, sm: 2.5 },
      }}
    >
      <Box sx={{ width: '100%', maxWidth: 1280, mx: 'auto', px: { xs: 1.5, sm: 3 } }}>
        <MatchBreadcrumb
          seriesLabel={seriesLabel}
          seriesHref={seriesHref}
          matchOrdinal={matchOrdinal}
        />
        <Typography component="h1" sx={{ position: 'absolute', width: '1px', height: '1px', p: 0, m: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
          {matchOrdinal}: {homeTeam.name} vs {awayTeam.name}
        </Typography>

        <TeamScoreComparison homeTeam={homeTeam} awayTeam={awayTeam} />
        <MatchResult result={result} homeTeam={homeTeam} awayTeam={awayTeam} />
      </Box>
    </Box>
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
    <Tabs
      value={selectedKey}
      onChange={(_, value: MatchCentreTab) => onSelectionChange(value)}
      variant="fullWidth"
      aria-label="Match sections"
      sx={{
        minHeight: 40,
        borderBottom: 1,
        borderColor: 'divider',
        '& .MuiTab-root': { minHeight: 40, px: 1, fontSize: 12 },
        '& .MuiTabs-indicator': { height: 2 },
      }}
    >
      {MATCH_TABS.map((tab) => (
        <Tab
          key={tab.key}
          value={tab.key}
          label={tab.label}
          id={`match-tab-${tab.key}`}
          aria-controls={`match-panel-${tab.key}`}
        />
      ))}
    </Tabs>
  );
}
