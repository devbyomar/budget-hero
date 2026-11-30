import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ensureInitialized } from './data/seed';
import { AppStateProvider } from './state/AppStateContext';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { QuickAddModal } from './components/QuickAddModal';
import { Overview } from './pages/Overview';
import { TransactionsPage } from './pages/Transactions';
import { BudgetPage } from './pages/Budget';
import { IncomePage } from './pages/Income';
import { BillsPage } from './pages/Bills';
import { CashFlowPage } from './pages/CashFlow';
import { AnalyticsPage } from './pages/Analytics';
import { SavingsPage } from './pages/Savings';
import { GoalsPage } from './pages/Goals';
import { RentalPage } from './pages/Rental';
import { AccountsPage } from './pages/Accounts';
import { ImportCenterPage } from './pages/ImportCenter';
import { InsightsPage } from './pages/Insights';
import { SettingsPage } from './pages/Settings';

function AppShell() {
  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 overflow-y-auto p-6">
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/budget" element={<BudgetPage />} />
            <Route path="/income" element={<IncomePage />} />
            <Route path="/bills" element={<BillsPage />} />
            <Route path="/cashflow" element={<CashFlowPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/savings" element={<SavingsPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/rental" element={<RentalPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/import" element={<ImportCenterPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
      <QuickAddModal />
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    ensureInitialized().then(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-slate-400 text-sm">Loading Finance HQ…</div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <AppStateProvider>
        <AppShell />
      </AppStateProvider>
    </BrowserRouter>
  );
}
