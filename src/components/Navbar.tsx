import { useState } from 'react';
import { AppBar, Box, Button, IconButton, Link, Menu, MenuItem, Toolbar, Tooltip, Typography } from '@mui/material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Moon, Sun } from './ui/muiIcons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const navigation = [
  { label: 'Home', to: '/' },
  { label: 'Leagues', to: '/leagues' },
  { label: 'Teams', to: '/teams' },
  { label: 'Players', to: '/players' },
  { label: 'Results', to: '/results' },
];

export function Navbar() {
  const { user, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [toolsAnchor, setToolsAnchor] = useState<HTMLElement | null>(null);

  const closeTools = () => setToolsAnchor(null);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <AppBar
      position="sticky"
      color="default"
      elevation={0}
      sx={{ bgcolor: 'background.paper', color: 'text.primary', borderBottom: 1, borderColor: 'divider' }}
    >
      <Toolbar
        disableGutters
        sx={{
          width: '100%',
          maxWidth: 1200,
          minHeight: 56,
          px: { xs: 2, sm: 3 },
          mx: 'auto',
          gap: { xs: 1.5, md: 3 },
        }}
      >
        <Link
          component={RouterLink}
          to="/"
          underline="none"
          color="text.primary"
          sx={{ flexShrink: 0 }}
          aria-label="Globecric home"
        >
          <Typography
            sx={{
              fontFamily: '"Hundred Display", sans-serif',
              fontWeight: 400,
              fontSize: 16,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              wordSpacing: '0.12em',
            }}
          >
            Globecric
          </Typography>
        </Link>

        <Box component="nav" aria-label="Main navigation" sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 0.5 }}>
          {navigation.map(({ label, to }) => {
            const active = to === '/' ? location.pathname === '/' : location.pathname === to || location.pathname.startsWith(`${to}/`);
            return (
              <Button
                key={to}
                component={RouterLink}
                to={to}
                color={active ? 'primary' : 'inherit'}
                aria-current={active ? 'page' : undefined}
                sx={{
                  px: 1.25,
                  minWidth: 0,
                  color: active ? 'primary.main' : 'text.secondary',
                  bgcolor: active ? 'action.selected' : 'transparent',
                }}
              >
                {label}
              </Button>
            );
          })}
          <Button
            id="tools-menu-button"
            aria-haspopup="true"
            aria-expanded={Boolean(toolsAnchor)}
            aria-controls={toolsAnchor ? 'tools-menu' : undefined}
            onClick={(event) => setToolsAnchor(event.currentTarget)}
            endIcon={<ChevronDown size={16} aria-hidden="true" />}
            sx={{ px: 1.25, minWidth: 0, color: 'text.secondary' }}
          >
            Tools
          </Button>
          <Menu
            id="tools-menu"
            anchorEl={toolsAnchor}
            open={Boolean(toolsAnchor)}
            onClose={closeTools}
            slotProps={{ list: { 'aria-labelledby': 'tools-menu-button' } }}
          >
            <MenuItem component={RouterLink} to="/downloader" onClick={closeTools}>Scorecard downloader</MenuItem>
            <MenuItem component={RouterLink} to="/admin" onClick={closeTools}>Admin</MenuItem>
          </Menu>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ml: 'auto' }}>
          <Tooltip title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
            <IconButton
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              size="small"
              sx={{ width: 36, height: 36 }}
            >
              {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </IconButton>
          </Tooltip>
          {user ? (
            <Button onClick={() => void handleSignOut()} size="small" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
              Sign out
            </Button>
          ) : (
            <Button component={RouterLink} to="/auth" variant="contained" size="small">
              Sign in
            </Button>
          )}
        </Box>
      </Toolbar>
    </AppBar>
  );
}
