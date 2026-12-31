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

function MatchTeamMark({ team }: { team: MatchHeaderTeam }) {
  const [failed, setFailed] = useState(false);
  const logo = sanitizeUrl(team.logoUrl);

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
        sx={{ width: { xs: 36, sm: 44 }, height: { xs: 36, sm: 44 }, flexShrink: 0, objectFit: 'contain' }}
      />
    );
  }

  return (
    <Box
      component="span"
      aria-hidden="true"
      sx={{
        display: 'grid',
        width: { xs: 36, sm: 44 },
        height: { xs: 36, sm: 44 },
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
  const textAlign = align === 'right' ? 'right' : 'left';
  const scoreTextAlign = align === 'right' ? 'left' : 'right';
  const teamDetails = (
    <Box sx={{ minWidth: 0, textAlign }}>
      {team.href ? (
        <MuiLink
          component={RouterLink}
          to={team.href}
          underline="hover"
          color="text.secondary"
          sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: { xs: 12, sm: 14 } }}
        >
          {team.name}
        </MuiLink>
      ) : (
        <Typography noWrap color="text.secondary" sx={{ fontSize: { xs: 12, sm: 14 } }}>
          {team.name}
        </Typography>
      )}
      <Typography noWrap sx={{ fontSize: { xs: 11, sm: 12 }, fontWeight: 600 }}>
        {team.shortCode}
      </Typography>
    </Box>
  );

  const teamScore = (
    <Box sx={{ flexShrink: 0, textAlign: scoreTextAlign }}>
      <Typography
        sx={{
          whiteSpace: 'nowrap',
          fontSize: { xs: 20, sm: 24 },
          lineHeight: 1.25,
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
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
      sx={{ minWidth: 0, alignItems: 'center' }}
    >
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
        gridTemplateColumns: 'minmax(0, 1fr) 24px minmax(0, 1fr)',
        alignItems: 'center',
        gap: { xs: 1, sm: 2 },
        mt: 1.5,
        py: { xs: 2, sm: 2.5 },
        borderTop: 1,
        borderBottom: 1,
        borderColor: 'divider',
      }}
    >
      <MatchTeamScore team={homeTeam} align="left" />
      <Typography align="center" color="text.secondary" sx={{ fontSize: 10, fontWeight: 500 }}>
        vs
      </Typography>
      <MatchTeamScore team={awayTeam} align="right" />
    </Box>
  );
}

export function MatchResult({ result }: { result: string }) {
  if (!result) return null;

  return (
    <Typography
      color="primary.main"
      align="center"
      sx={{ mt: 1.5, fontSize: 14, fontWeight: 500 }}
    >
      {result}
    </Typography>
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

        <Stack direction="row" spacing={2} sx={{ mt: 2, alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography noWrap color="text.secondary" sx={{ minWidth: 0, fontSize: 12, fontWeight: 500 }}>
            {seriesLabel}
            {stage ? ` · ${stage}` : ''}
          </Typography>
          <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0, alignItems: 'center' }}>
            {status === 'Live' && (
              <Box aria-hidden="true" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'error.main' }} />
            )}
            <Typography color="text.secondary" sx={{ fontSize: 11, fontWeight: 500 }}>
              {status}
            </Typography>
          </Stack>
        </Stack>

        <TeamScoreComparison homeTeam={homeTeam} awayTeam={awayTeam} />
        <MatchResult result={result} />
        <Stack
          direction="row"
          spacing={1}
          sx={{
            mt: 1,
            color: 'text.secondary',
            justifyContent: 'center',
            flexWrap: 'wrap',
            '& > *': { fontSize: 12 },
          }}
        >
          {date && <Typography>{date}</Typography>}
          {time && <Typography>{time}</Typography>}
          {venue && <Typography align="center">{venue}</Typography>}
        </Stack>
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
