import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Container, Paper, Tab, Tabs, Typography } from '@mui/material';
import {
  Award,
  BarChart3,
  ClipboardList,
  CloudDownload,
  Download,
  Flag,
  Link2,
  Lock,
  RefreshCw,
  Shield,
  Trophy,
  Upload,
  Users,
} from '../components/ui/muiIcons';
import { AdminDashboard } from '../components/admin/AdminDashboard';
import { DataExporter } from '../components/admin/DataExporter';
import { LeaguesManager } from '../components/admin/LeaguesManager';
import { MatchManager } from '../components/admin/MatchManager';
import { NationalitiesManager } from '../components/admin/NationalitiesManager';
import { PlayersManager } from '../components/admin/PlayersManager';
import { ScorecardImporter } from '../components/admin/ScorecardImporter';
import { CricbuzzScraperImporter } from '../components/admin/CricbuzzScraperImporter';
import { TeamsManager } from '../components/admin/TeamsManager';
import { TeamLinksManager } from '../components/admin/TeamLinksManager';
import { SquadsManager } from '../components/admin/SquadsManager';
import { TournamentsManager } from '../components/admin/TournamentsManager';
import { SetupBanner } from '../components/SetupBanner';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';

type AdminTab =
  | 'dashboard'
  | 'leagues'
  | 'teams'
  | 'squads'
  | 'team-links'
  | 'tournaments'
  | 'matches'
  | 'importer'
  | 'cricbuzz-importer'
  | 'exporter'
  | 'players'
  | 'flags';

export function AdminPage() {
  const { user, profile, profileError, isAdmin, loading, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [selectedTournamentIdForMatches, setSelectedTournamentIdForMatches] = useState<
    string | undefined
  >(undefined);
  const [checkingRole, setCheckingRole] = useState(false);

  // Re-fetch profile whenever an authenticated user opens /admin so role updates take effect immediately
  useEffect(() => {
    if (!user) return;
    let active = true;
    setCheckingRole(true);
    refreshProfile().finally(() => {
      if (active) setCheckingRole(false);
    });
    return () => {
      active = false;
    };
  }, [user?.id, refreshProfile]);

  if (!isSupabaseConfigured) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 3, sm: 4 } }}>
        <SetupBanner />
      </Container>
    );
  }

  if (loading || (user && checkingRole && !isAdmin)) {
    return (
      <Container maxWidth="lg" sx={{ py: { xs: 4, sm: 6 } }}>
        <Box role="status" aria-label="Checking admin access" sx={{ display: 'grid', placeItems: 'center', minHeight: 224 }}>
          <CircularProgress size={28} />
        </Box>
      </Container>
    );
  }

  if (!user) {
    return (
      <Container component="main" maxWidth="sm" sx={{ py: { xs: 4, sm: 7 } }}>
        <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Lock size={20} aria-hidden="true" />
            <Typography component="h1" variant="h5">Admin sign in required</Typography>
          </Box>
          <Typography color="text.secondary">
            Sign in with an account that has{' '}
            <Box component="code" sx={{ px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'action.hover', color: 'text.primary', fontWeight: 600 }}>
              profiles.role = &apos;admin&apos;
            </Box>
          </Typography>
          <Button component={Link} to="/auth?redirect=/admin" variant="contained" sx={{ alignSelf: 'flex-start' }}>
            Go to sign in
          </Button>
        </Paper>
      </Container>
    );
  }

  if (!isAdmin) {
    return (
      <Container component="main" maxWidth="md" sx={{ py: { xs: 4, sm: 7 } }}>
        <Paper variant="outlined" sx={{ p: { xs: 3, sm: 4 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography component="h1" variant="h5">403 — Admin access required</Typography>
          <Typography color="text.secondary">
            Your account (<span className="font-semibold text-[#1D1D1F]">{user.email}</span>) currently returned role{' '}
            <Box component="code" sx={{ px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'action.hover', color: 'text.primary', fontWeight: 600 }}>
              {profile?.role ?? 'none (profile row unreadable or missing)'}
            </Box>
          </Typography>
          {profileError && (
            <Alert severity="error">Supabase error: {profileError}</Alert>
          )}
          <Box sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1.5, color: 'text.secondary' }}>
            <Typography variant="body2">Auth user ID: {user.id}</Typography>
            <Typography variant="body2">Profile ID matched: {profile?.id ?? 'null'}</Typography>
          </Box>
          <Typography variant="body2" color="text.secondary">
            Ensure your <code>public.profiles</code> row has the matching user ID and <code>role = &apos;admin&apos;</code>, and that RLS allows reading your own row
          </Typography>
          <Box component="pre" sx={{ p: 2, m: 0, border: 1, borderColor: 'divider', borderRadius: 1.5, overflowX: 'auto', bgcolor: 'action.hover', fontSize: 12 }}>
{`update public.profiles
set role = 'admin'
where id = '${user.id}';`}
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            <Button
              variant="contained"
              startIcon={<RefreshCw size={16} />}
              onClick={async () => {
                setCheckingRole(true);
                await refreshProfile();
                setCheckingRole(false);
              }}
            >
              Re-check admin status
            </Button>
            <Button component={Link} to="/" variant="outlined">Back to home</Button>
          </Box>
        </Paper>
      </Container>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof Trophy }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'leagues', label: 'Leagues', icon: Trophy },
    { id: 'teams', label: 'Teams', icon: Shield },
    { id: 'squads', label: 'Squads', icon: Users },
    { id: 'team-links', label: 'Team Links', icon: Link2 },
    { id: 'tournaments', label: 'Tournaments', icon: Award },
    { id: 'matches', label: 'Matches', icon: ClipboardList },
    { id: 'importer', label: 'Importer', icon: Upload },
    { id: 'exporter', label: 'Exporter', icon: Download },
    { id: 'players', label: 'Players', icon: Users },
    { id: 'flags', label: 'Flags', icon: Flag },
  ];

  return (
    <Container component="main" maxWidth="xl" sx={{ py: { xs: 3, sm: 5 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box component="header">
        <Typography variant="overline" color="text.secondary">Admin console</Typography>
        <Typography component="h1" variant="h4">League control</Typography>
      </Box>
      <Paper variant="outlined" sx={{ px: { xs: 0.5, sm: 1 }, overflow: 'hidden' }}>
        <Tabs
          value={activeTab}
          onChange={(_, value: AdminTab) => setActiveTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Admin sections"
        >
          <Tab value="cricbuzz-importer" label="Cricbuzz import" icon={<CloudDownload size={16} />} iconPosition="start" />
          {navItems.map((item) => {
            const Icon = item.icon;
            return <Tab key={item.id} value={item.id} label={item.label} icon={<Icon size={16} />} iconPosition="start" />;
          })}
        </Tabs>
      </Paper>

      <Box component="section" aria-label="Admin workspace" sx={{ minWidth: 0 }}>
        {/* Main Content */}
          {activeTab === 'dashboard' && <AdminDashboard />}
          {activeTab === 'leagues' && <LeaguesManager />}
          {activeTab === 'teams' && <TeamsManager />}
          {activeTab === 'squads' && <SquadsManager />}
          {activeTab === 'team-links' && <TeamLinksManager />}
          {activeTab === 'tournaments' && (
            <TournamentsManager
              onOpenTournamentMatches={(tid) => {
                setSelectedTournamentIdForMatches(tid);
                setActiveTab('matches');
              }}
            />
          )}
          {activeTab === 'matches' && (
            <MatchManager initialTournamentId={selectedTournamentIdForMatches} />
          )}
          {activeTab === 'importer' && <ScorecardImporter />}
          {activeTab === 'cricbuzz-importer' && <CricbuzzScraperImporter />}
          {activeTab === 'exporter' && <DataExporter />}
          {activeTab === 'players' && <PlayersManager />}
          {activeTab === 'flags' && <NationalitiesManager />}
      </Box>
    </Container>
  );
}
