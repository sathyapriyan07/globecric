import { useEffect, useState } from 'react';
import { Backdrop, BottomNavigation, BottomNavigationAction, IconButton, Paper } from '@mui/material';
import { Box } from '@mui/system';
import type { ComponentType } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChartNoAxesColumn,
  Download,
  Home,
  Moon,
  PlusCircle,
  ReceiptLong,
  Search,
  Settings,
  Sun,
  Trophy,
  UsersRound,
  type GlobeCricIconProps,
} from './ui/muiIcons';
import { useTheme } from '../context/ThemeContext';

export type QuickAction = {
  label: string;
  icon: ComponentType<GlobeCricIconProps>;
  to?: string;
};

export type MobileActionNavbarProps = {
  onAction?: (action: QuickAction) => void;
  actions?: QuickAction[];
};

const tabs = [
  { label: 'Home', to: '/', icon: Home },
  { label: 'Statistics', to: '/#archive-overview-heading', icon: ChartNoAxesColumn },
  { label: 'Competitions', to: '/leagues', icon: Trophy },
  { label: 'Players', to: '/players', icon: UsersRound },
  { label: 'Search', to: '/search', icon: Search },
];

const defaultActions: QuickAction[] = [
  { label: 'Players', icon: UsersRound, to: '/players' },
  { label: 'Rankings', icon: Trophy, to: '/rankings' },
  { label: 'Downloader', icon: Download, to: '/downloader' },
  { label: 'Results', icon: CalendarDays, to: '/results' },
  { label: 'Leagues', icon: ReceiptLong, to: '/leagues' },
  { label: 'Teams', icon: UsersRound, to: '/teams' },
  { label: 'Settings', icon: Settings, to: '/admin' },
  { label: 'Theme', icon: Moon },
];

export function MobileActionNavbar({
  onAction,
  actions = defaultActions,
}: MobileActionNavbarProps) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const activeTabIndex = tabs.findIndex((tab) => (
    tab.to === '/'
      ? location.pathname === '/'
      : tab.to.startsWith('/#')
        ? location.pathname === '/' && location.hash === tab.to.slice(1)
        : location.pathname === tab.to || location.pathname.startsWith(`${tab.to}/`)
  ));

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!location.hash) return;
    const timer = window.setTimeout(() => {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [location.hash, location.pathname]);

  const chooseAction = (action: QuickAction) => {
    setSelected(action.label);
    onAction?.(action);
    if (action.label === 'Theme') toggleTheme();
    window.setTimeout(() => {
      setOpen(false);
      if (action.to) navigate(action.to);
      window.setTimeout(() => setSelected(null), 320);
    }, 320);
  };

  return (
    <>
      <Backdrop
        open={open}
        onClick={() => setOpen(false)}
        sx={{ zIndex: 1299, bgcolor: 'rgba(16, 20, 18, 0.38)' }}
      />
      <Box
        sx={{
          position: 'fixed',
          zIndex: 1300,
          right: 0,
          bottom: 0,
          left: 0,
          display: { xs: 'block', md: 'none' },
          pointerEvents: 'none',
        }}
      >
        <Paper
          elevation={3}
          sx={{
            position: 'relative',
            mx: 'auto',
            maxWidth: 480,
            p: 1,
            pb: 'calc(8px + env(safe-area-inset-bottom))',
            border: 1,
            borderColor: 'divider',
            borderBottom: 0,
            borderRadius: '20px 20px 0 0',
            bgcolor: 'background.paper',
            pointerEvents: 'auto',
          }}
        >
          <Box
            id="mobile-quick-actions"
            role="region"
            aria-label="Quick actions"
            aria-hidden={!open}
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
              justifyItems: 'center',
              gap: 1,
              overflow: 'hidden',
              maxHeight: open ? 248 : 0,
              mb: open ? 1 : 0,
              opacity: open ? 1 : 0,
              transform: open ? 'translateY(0)' : 'translateY(8px)',
              transition: 'max-height 180ms ease, opacity 140ms ease, transform 180ms ease, margin 180ms ease',
              pointerEvents: open ? 'auto' : 'none',
            }}
          >
            {actions.slice(0, 12).map((action, index) => {
              const Icon = action.label === 'Theme' ? (isDark ? Sun : Moon) : action.icon;
              return (
                <IconButton
                  key={`${action.label}-${index}`}
                  type="button"
                  title={action.label === 'Theme' ? `Switch to ${isDark ? 'light' : 'dark'} theme` : action.label}
                  aria-label={action.label === 'Theme' ? `Switch to ${isDark ? 'light' : 'dark'} theme` : action.label}
                  aria-pressed={action.label === 'Theme' ? isDark : undefined}
                  tabIndex={open ? 0 : -1}
                  onClick={() => chooseAction(action)}
                  sx={{
                    width: 44,
                    height: 44,
                    color: selected === action.label ? 'primary.main' : 'text.secondary',
                    bgcolor: selected === action.label ? 'action.selected' : 'transparent',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <Icon sx={{ fontSize: 20 }} aria-hidden="true" />
                </IconButton>
              );
            })}
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <BottomNavigation
              component="nav"
              value={activeTabIndex < 0 ? null : activeTabIndex}
              showLabels={false}
              onChange={(_, index: number) => {
                const tab = tabs[index];
                if (tab) {
                  setOpen(false);
                  navigate(tab.to);
                }
              }}
              aria-label="Primary navigation"
              sx={{
                flex: 1,
                height: 52,
                bgcolor: 'transparent',
                '& .MuiBottomNavigationAction-root': {
                  minWidth: 0,
                  maxWidth: 80,
                  px: 0.5,
                  color: 'text.secondary',
                },
                '& .MuiBottomNavigationAction-label': { display: 'none' },
                '& .Mui-selected': {
                  color: 'primary.main',
                  bgcolor: 'action.selected',
                  borderRadius: 2,
                },
              }}
            >
              {tabs.map(({ label, icon: Icon }, index) => (
                <BottomNavigationAction
                  key={label}
                  label={label}
                  value={index}
                  aria-label={label}
                  aria-current={activeTabIndex === index ? 'page' : undefined}
                  icon={<Icon sx={{ fontSize: 20 }} aria-hidden="true" />}
                />
              ))}
            </BottomNavigation>
            <IconButton
              type="button"
              aria-label={open ? 'Close quick actions' : 'Open quick actions'}
              aria-expanded={open}
              aria-controls="mobile-quick-actions"
              onClick={() => setOpen((value) => !value)}
              sx={{
                width: 48,
                height: 48,
                color: 'text.primary',
                bgcolor: 'action.hover',
                '&:hover': { bgcolor: 'action.selected' },
              }}
            >
              <PlusCircle
                sx={{
                  fontSize: 22,
                  transform: open ? 'rotate(135deg)' : 'none',
                  transition: 'transform 180ms ease',
                }}
                aria-hidden="true"
              />
            </IconButton>
          </Box>
        </Paper>
      </Box>
    </>
  );
}
