import { useState } from 'react';
import { Lock, Unlock, Copy as CopyIcon, CheckCircle2 } from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { useMonthlyBudget, useCategories, useTransactionsForMonth, useAllBudgets } from '../hooks/useLiveData';
import { Card, CardHeader } from '../components/Card';
import { formatCurrency, formatPercent, percentOf } from '../lib/money';
import { budgetStatusFor, computeCategoryActuals, copyBudgetToMonth, totalPlanned, projectMonthEndSpend } from '../lib/budgetEngine';
import { saveBudget, approveBudget } from '../data/actions';
import type { BudgetCategoryLine, BudgetStatus } from '../types/models';

const STATUS_STYLES: Record<BudgetStatus, string> = {
  on_track: 'bg-emerald-500',
  approaching_limit: 'bg-amber-500',
  reached: 'bg-amber-600',
  over_budget: 'bg-red-600',
};

const STATUS_LABELS: Record<BudgetStatus, string> = {
  on_track: 'On track',
  approaching_limit: 'Approaching limit',
  reached: 'Budget reached',
  over_budget: 'Over budget',
};

export function BudgetPage() {
  const { year, month } = useAppState();
  const budget = useMonthlyBudget(year, month);
  const categories = useCategories();
  const txs = useTransactionsForMonth(year, month);
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const prevTxs = useTransactionsForMonth(prevYear, prevMonth);
  const allBudgets = useAllBudgets();

  const [localLines, setLocalLines] = useState<BudgetCategoryLine[] | null>(null);

  if (!budget) {
    return <p className="text-slate-400 text-sm">Loading budget…</p>;
  }

  const lines = localLines ?? budget.lines;
  const actuals = computeCategoryActuals(txs, prevTxs);

  const now = new Date();
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysElapsed = year === now.getFullYear() && month === now.getMonth() + 1 ? now.getDate() : daysInMonth;

  const planned = totalPlanned({ ...budget, lines });
  const actualTotal = Array.from(actuals.values()).reduce((a, v) => a + v.actualCents, 0);

  const updateLine = (categoryId: string, patch: Partial<BudgetCategoryLine>) => {
    setLocalLines((lines ?? budget.lines).map((l) => (l.categoryId === categoryId ? { ...l, ...patch } : l)));
  };

  const handleSaveDraft = async () => {
    if (!localLines) return;
    await saveBudget({ ...budget, lines: localLines, mode: 'manual' });
    setLocalLines(null);
  };

  const handleApprove = async () => {
    if (localLines) await saveBudget({ ...budget, lines: localLines });
    await approveBudget(budget.id);
    setLocalLines(null);
  };

  const handleCopyPrevious = () => {
    const prevBudget = allBudgets.find((b) => b.id === `${prevYear}-${String(prevMonth).padStart(2, '0')}`);
    if (!prevBudget) return;
    const copied = copyBudgetToMonth(prevBudget, year, month);
    setLocalLines(copied.lines);
  };

  const leafCategories = categories.filter((c) => c.parentId);

  return (
    <div className="space-y-4 max-w-[1200px]">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Monthly Budget</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {budget.approved ? 'Approved budget' : 'Proposed / unapproved budget'} — {budget.mode === 'recommended' ? 'recommended, requires review' : 'manual'}.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={handleCopyPrevious} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
            <CopyIcon size={14} /> Copy previous month
          </button>
          {localLines && (
            <button onClick={handleSaveDraft} className="text-sm font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
              Save draft
            </button>
          )}
          <button onClick={handleApprove} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
            <CheckCircle2 size={14} /> {budget.approved ? 'Re-approve changes' : 'Approve budget'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4"><p className="text-xs text-slate-500">Total Planned</p><p className="text-lg font-semibold tnum">{formatCurrency(planned)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Total Actual</p><p className="text-lg font-semibold tnum">{formatCurrency(actualTotal)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Remaining</p><p className="text-lg font-semibold tnum">{formatCurrency(planned - actualTotal)}</p></Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Budget by category" subtitle="Direct editing, locking, and rollover are supported. New imports never overwrite an approved budget." />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <tr className="text-left">
                <th className="px-4 py-2">Category</th>
                <th className="px-4 py-2 text-right">Planned</th>
                <th className="px-4 py-2 text-right">Actual</th>
                <th className="px-4 py-2 text-right">Remaining</th>
                <th className="px-4 py-2 w-40">Progress</th>
                <th className="px-4 py-2 text-right">Projected</th>
                <th className="px-4 py-2 text-right">Prev. Month</th>
                <th className="px-4 py-2 w-10">Lock</th>
              </tr>
            </thead>
            <tbody>
              {leafCategories.map((cat) => {
                const line = lines.find((l) => l.categoryId === cat.id) ?? { categoryId: cat.id, plannedCents: 0, rolloverCents: 0, locked: false };
                const data = actuals.get(cat.id);
                const actualCents = data?.actualCents ?? 0;
                const status = budgetStatusFor(actualCents, line.plannedCents);
                const projected = projectMonthEndSpend(actualCents, daysElapsed, daysInMonth);
                const pct = Math.min(100, percentOf(actualCents, line.plannedCents || 1));
                return (
                  <tr key={cat.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200">{cat.name}</td>
                    <td className="px-4 py-2 text-right">
                      <input
                        disabled={line.locked}
                        value={(line.plannedCents / 100).toFixed(2)}
                        onChange={(e) => updateLine(cat.id, { plannedCents: Math.round((parseFloat(e.target.value) || 0) * 100) })}
                        className="input text-right w-24 py-1 disabled:opacity-60"
                      />
                    </td>
                    <td className="px-4 py-2 text-right tnum">{formatCurrency(actualCents)}</td>
                    <td className={`px-4 py-2 text-right tnum ${line.plannedCents - actualCents < 0 ? 'text-red-600' : 'text-slate-600 dark:text-slate-300'}`}>
                      {formatCurrency(line.plannedCents - actualCents)}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full ${STATUS_STYLES[status]}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] text-slate-400 w-20">{STATUS_LABELS[status]}</span>
                      </div>
                      <span className="text-[10px] text-slate-400">{formatPercent(percentOf(actualCents, line.plannedCents || 1))}</span>
                    </td>
                    <td className="px-4 py-2 text-right tnum text-slate-500">{formatCurrency(projected)}</td>
                    <td className="px-4 py-2 text-right tnum text-slate-400">{formatCurrency(data?.previousMonthActualCents ?? 0)}</td>
                    <td className="px-4 py-2">
                      <button onClick={() => updateLine(cat.id, { locked: !line.locked })} className="text-slate-400 hover:text-slate-700">
                        {line.locked ? <Lock size={14} /> : <Unlock size={14} />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
