import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Receipt,
  Wallet,
  Banknote,
  CalendarClock,
  TrendingUp,
  PieChart,
  PiggyBank,
  Target,
  Home,
  Landmark,
  UploadCloud,
  Lightbulb,
  Settings as SettingsIcon,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import clsx from 'clsx';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/transactions', label: 'Transactions', icon: Receipt },
  { to: '/budget', label: 'Monthly Budget', icon: Wallet },
  { to: '/income', label: 'Income', icon: Banknote },
  { to: '/bills', label: 'Bills & Subscriptions', icon: CalendarClock },
  { to: '/cashflow', label: 'Cash Flow', icon: TrendingUp },
  { to: '/analytics', label: 'Spending Analytics', icon: PieChart },
  { to: '/savings', label: 'Savings & Investments', icon: PiggyBank },
  { to: '/goals', label: 'Financial Goals', icon: Target },
  { to: '/rental', label: 'Rental Property', icon: Home },
  { to: '/accounts', label: 'Accounts & Net Worth', icon: Landmark },
  { to: '/import', label: 'Import Center', icon: UploadCloud },
  { to: '/insights', label: 'Financial Insights', icon: Lightbulb },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

export function Sidebar() {
  const { sidebarCollapsed, setSidebarCollapsed } = useAppState();

  return (
    <aside
      className={clsx(
        'h-full shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col transition-all duration-200',
        sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
      )}
    >
      <div className="flex items-center gap-2 px-4 h-16 border-b border-slate-200 dark:border-slate-800">
        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
          FH
        </div>
        {!sidebarCollapsed && <span className="font-semibold text-slate-900 dark:text-slate-50">Finance HQ</span>}
      </div>
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              )
            }
            title={sidebarCollapsed ? item.label : undefined}
          >
            <item.icon size={18} className="shrink-0" />
            {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        ))}
      </nav>
      <button
        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        className="flex items-center gap-2 px-4 h-12 border-t border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-sm"
      >
        {sidebarCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        {!sidebarCollapsed && 'Collapse'}
      </button>
    </aside>
  );
}
