'use client';

import React, { useEffect, useMemo } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { useUIStore } from '@/store/ui.store';
import { ToastProvider } from '@/components/ui/ToastProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const themeMode = useUIStore((s) => s.themeMode);
  const setThemeMode = useUIStore((s) => s.setThemeMode);

  useEffect(() => {
    const saved = localStorage.getItem('hrms_theme');
    if (saved === 'dark' || saved === 'light') {
      setThemeMode(saved);
    }
  }, [setThemeMode]);

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: themeMode,
          primary: {
            main: '#2563eb',
          },
          secondary: {
            main: '#0f172a',
          },
          background: {
            default: themeMode === 'dark' ? '#020617' : '#f8fafc',
            paper: themeMode === 'dark' ? '#0f172a' : '#ffffff',
          },
        },
        shape: {
          borderRadius: 10,
        },
        typography: {
          fontFamily: 'var(--font-inter), system-ui, -apple-system, sans-serif',
        },
        components: {
          MuiFormLabel: {
            styleOverrides: {
              asterisk: {
                color: '#ef4444',
              },
            },
          },
        },
      }),
    [themeMode]
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
      <ToastProvider />
    </ThemeProvider>
  );
}
