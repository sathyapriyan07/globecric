import { createTheme } from '@mui/material/styles';

export function createGlobeCricTheme(mode: 'light' | 'dark') {
  const isDark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isDark ? '#75A98C' : '#073B2D',
        contrastText: isDark ? '#102018' : '#FFFFFF',
      },
      secondary: {
        main: isDark ? '#A9B2AB' : '#78827B',
      },
      background: {
        default: isDark ? '#101412' : '#F5F6F3',
        paper: isDark ? '#171C19' : '#FFFFFF',
      },
      text: {
        primary: isDark ? '#F0F2EF' : '#1B2822',
        secondary: isDark ? '#A9B2AB' : '#78827B',
      },
      divider: isDark ? 'rgba(225, 233, 226, 0.12)' : '#E1E5E1',
      error: {
        main: isDark ? '#E28A80' : '#A83D32',
      },
      success: {
        main: isDark ? '#85B99A' : '#286B4B',
      },
    },
    typography: {
      fontFamily: '"Inter Variable", Inter, sans-serif',
      fontWeightRegular: 400,
      fontWeightMedium: 500,
      fontWeightBold: 600,
      h1: {
        fontFamily: '"Manrope Variable", Manrope, sans-serif',
        fontWeight: 600,
      },
      h2: {
        fontFamily: '"Manrope Variable", Manrope, sans-serif',
        fontWeight: 600,
      },
      h3: {
        fontFamily: '"Manrope Variable", Manrope, sans-serif',
        fontWeight: 600,
      },
      h4: {
        fontFamily: '"Manrope Variable", Manrope, sans-serif',
        fontWeight: 600,
      },
      h5: {
        fontFamily: '"Manrope Variable", Manrope, sans-serif',
        fontWeight: 600,
      },
      h6: {
        fontFamily: '"Manrope Variable", Manrope, sans-serif',
        fontWeight: 600,
      },
      button: {
        fontWeight: 500,
        textTransform: 'none',
      },
    },
    shape: {
      borderRadius: 10,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: isDark ? '#101412' : '#F5F6F3',
            color: isDark ? '#F0F2EF' : '#1B2822',
            fontFamily: '"Inter Variable", Inter, sans-serif',
          },
          '::selection': {
            backgroundColor: isDark ? 'rgba(117, 169, 140, 0.32)' : 'rgba(7, 59, 45, 0.18)',
          },
          ':focus-visible': {
            outline: `2px solid ${isDark ? '#75A98C' : '#073B2D'}`,
            outlineOffset: 2,
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            minHeight: 40,
            boxShadow: 'none',
            '&:hover': {
              boxShadow: 'none',
            },
            MuiTypography: {
              styleOverrides: {
                overline: {
                  fontSize: 12,
                  fontWeight: 500,
                  letterSpacing: 0,
                  textTransform: 'none',
                },
                MuiTabs: {
                  styleOverrides: {
                    root: {
                      minHeight: 40,
                    },
                    indicator: {
                      height: 2,
                    },
                  },
                },
                MuiTab: {
                  styleOverrides: {
                    root: {
                      minHeight: 40,
                      minWidth: 64,
                      paddingInline: 12,
                      fontSize: 13,
                      fontWeight: 500,
                      textTransform: 'none',
                    },
                  },
                },
                MuiTableCell: {
                  styleOverrides: {
                    root: {
                      borderBottomColor: isDark ? 'rgba(225, 233, 226, 0.12)' : '#E1E5E1',
                      fontVariantNumeric: 'tabular-nums',
                    },
                    head: {
                      color: isDark ? '#A9B2AB' : '#78827B',
                      fontWeight: 500,
                    },
                  },
                },
              },
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
          outlined: {
            borderColor: isDark ? 'rgba(225, 233, 226, 0.12)' : '#E1E5E1',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 14,
            boxShadow: 'none',
          },
        },
      },
    },
  });
}
