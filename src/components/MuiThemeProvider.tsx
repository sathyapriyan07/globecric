import { useMemo, type ReactNode } from 'react';
import { CssBaseline, ThemeProvider as MaterialThemeProvider } from '@mui/material';
import { useTheme } from '../context/ThemeContext';
import { createGlobeCricTheme } from '../theme/muiTheme';

export function MuiThemeProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const materialTheme = useMemo(() => createGlobeCricTheme(theme), [theme]);

  return (
    <MaterialThemeProvider theme={materialTheme}>
      <CssBaseline />
      {children}
    </MaterialThemeProvider>
  );
}
