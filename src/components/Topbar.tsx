import { ChevronLeft, ChevronRight, Moon, Sun, Plus } from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { useAccounts } from '../hooks/useLiveData';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function Topbar() {
  const { year, month, goToPreviousMonth, goToNextMonth, theme, toggleTheme, accountFilter, setAccountFilter, setQuickAddOpen } =
    useAppState();
  const accounts = useAccounts();

  return (
    <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur flex items-center justify-between px-5 gap-4 sticky top-0 z-20">
      <div className="flex items-center gap-2">
        <button
          onClick={goToPreviousMonth}
          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
          aria-label="Previous month"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="font-semibold text-slate-900 dark:text-slate-50 w-[160px] text-center tnum">
          {MONTH_NAMES[month - 1]} {year}
        </div>
        <button
          onClick={goToNextMonth}
          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
          aria-label="Next month"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <select
        value={accountFilter ?? ''}
        onChange={(e) => setAccountFilter(e.target.value || null)}
        className="hidden md:block text-sm border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-lg px-3 py-1.5 text-slate-700 dark:text-slate-200"
      >
        <option value="">All accounts</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>

      <div className="flex-1" />

      <button
        onClick={() => setQuickAddOpen(true)}
        className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-3.5 py-2 rounded-lg transition-colors"
      >
        <Plus size={16} /> Add transaction
      </button>

      <button
        onClick={toggleTheme}
        className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
        aria-label="Toggle theme"
      >
        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </header>
  );
}
