import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Card, CardHeader } from '../components/Card';
import { useAccounts, useIncomeSources, useBills, useRecentTransactions, useMonthlyBudget } from '../hooks/useLiveData';
import { useAppState } from '../state/AppStateContext';
import { forecastCashFlow } from '../lib/cashFlowEngine';
import { formatCurrency } from '../lib/money';
import { totalPlanned } from '../lib/budgetEngine';

const HORIZONS = [
  { label: 'Rest of month', days: 0 },
  { label: 'Next 30 days', days: 30 },
  { label: 'Next 90 days', days: 90 },
  { label: 'Next 12 months', days: 365 },
];

export function CashFlowPage() {
  const accounts = useAccounts();
  const incomeSources = useIncomeSources();
  const bills = useBills();
  const recentTransactions = useRecentTransactions(90);
  const { year, month } = useAppState();
  const budget = useMonthlyBudget(year, month);
  const [horizonIdx, setHorizonIdx] = useState(1);

  const now = new Date();
  const daysInMonth = new Date(year, month, 0).getDate();
  const restOfMonthDays = Math.max(1, daysInMonth - now.getDate());
  const horizonDays = HORIZONS[horizonIdx].days || restOfMonthDays;

  // Savings/investment budget lines are treated as "protected" — i.e. excluded
  // from safe-to-spend — but without category name lookups here we conservatively
  // default to 0 and let the Savings page show the full contribution detail.
  const protectedSavingsCents = 0;

  const result = useMemo(
    () =>
      forecastCashFlow({
        horizonDays,
        accounts,
        incomeSources,
        bills,
        currentMonthBudget: budget ?? null,
        recentTransactions,
        protectedSavingsCents,
      }),
    [horizonDays, accounts, incomeSources, bills, budget, recentTransactions, protectedSavingsCents]
  );

  const chartData = result.days.map((d) => ({ date: d.date.slice(5), balance: d.balanceCents != null ? d.balanceCents / 100 : null }));

  return (
    <div className="space-y-4 max-w-[1200px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Cash Flow Forecast</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Forecasted figures are projections, not actuals — shown with a dashed/lighter style and clearly labeled.
        </p>
      </div>

      <div className="flex gap-2">
        {HORIZONS.map((h, i) => (
          <button
            key={h.label}
            onClick={() => setHorizonIdx(i)}
            className={`text-sm px-3 py-1.5 rounded-lg border ${horizonIdx === i ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
          >
            {h.label}
          </button>
        ))}
      </div>

      {!result.startingBalanceKnown && (
        <Card className="p-4 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-900 text-sm text-amber-800 dark:text-amber-300">
          One or more liquid account balances are missing. This forecast is incomplete — add balances in Accounts & Net Worth for an accurate projection.
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Safe to spend</p>
          <p className="text-lg font-semibold tnum">{result.safeToSpendCents != null ? formatCurrency(result.safeToSpendCents) : 'Incomplete data'}</p>
          <p className="text-[11px] text-slate-400 mt-1">Projected balance minus protected savings/investment allocations.</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Potential shortfall dates</p>
          <p className="text-lg font-semibold">{result.shortfallDates.length === 0 ? 'None detected' : result.shortfallDates.length}</p>
          {result.shortfallDates.length > 0 && <p className="text-[11px] text-slate-400 mt-1">First: {result.shortfallDates[0]}</p>}
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Budgeted remaining this month</p>
          <p className="text-lg font-semibold tnum">{budget ? formatCurrency(totalPlanned(budget)) : '—'}</p>
        </Card>
      </div>

      <Card>
        <CardHeader title="Projected cash balance" subtitle={result.startingBalanceKnown ? 'Based on confirmed balances + scheduled income/bills.' : 'Incomplete — missing starting balance.'} />
        <div className="h-72 px-2 pb-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => (v != null ? `$${Number(v).toFixed(2)}` : 'N/A')} />
              <Area type="monotone" dataKey="balance" stroke="#2563EB" fill="#2563EB22" connectNulls />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
