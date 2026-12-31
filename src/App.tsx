import { lazy, Suspense } from 'react';
import { Container, Typography } from '@mui/material';
import { Box, Stack } from '@mui/system';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { MobileActionNavbar } from './components/MobileActionNavbar';
import { MuiThemeProvider } from './components/MuiThemeProvider';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((module) => ({ default: module.AuthPage })));
const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const LeagueDetailPage = lazy(() => import('./pages/LeagueDetailPage').then((module) => ({ default: module.LeagueDetailPage })));
const LeaguesPage = lazy(() => import('./pages/LeaguesPage').then((module) => ({ default: module.LeaguesPage })));
const PlayerDetailPage = lazy(() => import('./pages/PlayerDetailPage').then((module) => ({ default: module.PlayerDetailPage })));
const PlayersPage = lazy(() => import('./pages/PlayersPage').then((module) => ({ default: module.PlayersPage })));
const PublicMatchScorecardPage = lazy(() => import('./pages/PublicMatchScorecardPage').then((module) => ({ default: module.PublicMatchScorecardPage })));
const ResultsPage = lazy(() => import('./pages/ResultsPage').then((module) => ({ default: module.ResultsPage })));
const ScorecardDownloaderPage = lazy(() => import('./pages/ScorecardDownloaderPage').then((module) => ({ default: module.ScorecardDownloaderPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then((module) => ({ default: module.SearchPage })));
const TeamDetailPage = lazy(() => import('./pages/TeamDetailPage').then((module) => ({ default: module.TeamDetailPage })));
const TeamsPage = lazy(() => import('./pages/TeamsPage').then((module) => ({ default: module.TeamsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <ThemeProvider>
      <MuiThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', minWidth: 0, overflowX: 'clip', pb: { xs: 'calc(88px + env(safe-area-inset-bottom))', md: 0 } }}>
                <Navbar />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Suspense
                    fallback={
                      <Box role="status" sx={{ display: 'flex', minHeight: 192, alignItems: 'center', justifyContent: 'center' }}>
                        <Typography variant="body2" color="text.secondary">Loading page…</Typography>
                      </Box>
                    }
                  >
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/leagues" element={<LeaguesPage />} />
                      <Route path="/leagues/:code" element={<LeagueDetailPage />} />
                      <Route path="/teams" element={<TeamsPage />} />
                      <Route path="/teams/:id" element={<TeamDetailPage />} />
                      <Route path="/players" element={<PlayersPage />} />
                      <Route path="/players/:id" element={<PlayerDetailPage />} />
                      <Route path="/search" element={<SearchPage />} />
                      <Route path="/results" element={<ResultsPage />} />
                      <Route path="/results/:year" element={<ResultsPage />} />
                      <Route path="/matches/:id" element={<PublicMatchScorecardPage />} />
                      <Route path="/downloader" element={<ScorecardDownloaderPage />} />
                      <Route path="/auth" element={<AuthPage />} />
                      <Route path="/admin" element={<AdminPage />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
                </Box>
                <Box component="footer" sx={{ mt: 6, borderTop: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
                  <Container maxWidth="lg" sx={{ py: 2.5 }}>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.5}
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                        the20twenty
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                        IPL · BBL · SA20 · MLC
                      </Typography>
                    </Stack>
                  </Container>
                </Box>
                <MobileActionNavbar />
              </Box>
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </MuiThemeProvider>
    </ThemeProvider>
  );
}
