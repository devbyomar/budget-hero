/**
 * Global app state: selected month, date-range filter, account filter,
 * theme, and sidebar collapse state. Changing the month automatically
 * flows into every page via the `useSelectedMonth` hook.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '../data/db';

interface AppState {
  year: number;
  month: number; // 1-12
  setMonth: (year: number, month: number) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  accountFilter: string | null;
  setAccountFilter: (id: string | null) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (v: boolean) => void;
}

const AppStateContext = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonthState] = useState(now.getMonth() + 1);
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    db.profile.get('singleton').then((p) => {
      if (p) {
        if (p.theme === 'dark' || p.theme === 'light') setTheme(p.theme);
        setSidebarCollapsed(p.sidebarCollapsed);
      }
    });
  }, []);

  const setMonth = (y: number, m: number) => {
    let newYear = y;
    let newMonth = m;
    if (newMonth < 1) {
      newMonth = 12;
      newYear -= 1;
    } else if (newMonth > 12) {
      newMonth = 1;
      newYear += 1;
    }
    setYear(newYear);
    setMonthState(newMonth);
  };

  const value = useMemo<AppState>(
    () => ({
      year,
      month,
      setMonth,
      goToPreviousMonth: () => setMonth(year, month - 1),
      goToNextMonth: () => setMonth(year, month + 1),
      accountFilter,
      setAccountFilter,
      theme,
      toggleTheme: () => {
        const next = theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        db.profile.update('singleton', { theme: next });
      },
      sidebarCollapsed,
      setSidebarCollapsed: (v) => {
        setSidebarCollapsed(v);
        db.profile.update('singleton', { sidebarCollapsed: v });
      },
      quickAddOpen,
      setQuickAddOpen,
    }),
    [year, month, accountFilter, theme, sidebarCollapsed, quickAddOpen]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}
