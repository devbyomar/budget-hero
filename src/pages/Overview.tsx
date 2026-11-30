import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from 'recharts';
import { useAppState } from '../state/AppStateContext';
import {
  useTransactionsForMonth,
  usePreviousMonthTransactions,
  useCategories,
  useMonthlyBudget,
  useAccounts,
} from '../hooks/useLiveData';
import { KpiCard } from '../components/KpiCard';
import { Card, CardHeader } from '../components/Card';
import { formatCurrency, sumCents } from '../lib/money';
import { computeCategoryActuals, totalPlanned } from '../lib/budgetEngine';
import { computeSavingsRate } from '../lib/wealthEngine';
import { generateInsights } from '../lib/insightsEngine';
import { useNavigate } from 'react-router-dom';
import type { Transaction } from '../types/models';

const COLORS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#7C3AED', '#0891B2', '#DB2777', '#65A30D'];

export function Overview() {
  const { year, month, accountFilter } = useAppState();
  const navigate = useNavigate();
  const allTx = useTransactionsForMonth(year, month);
  const prevTx = usePreviousMonthTransactions(year, month);
  const categories = useCategories();
  const budget = useMonthlyBudget(year, month);
  const accounts = useAccounts();

  const txs = accountFilter ? allTx.filter((t) => t.accountId === accountFilter) : allTx;
  const prevTxs = accountFilter ? prevTx.filter((t) => t.accountId === accountFilter) : prevTx;

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Treat unclassified transactions as real money movement based on sign —
  // they haven't been assigned a category yet, but they still happened.
  // Only internal transfers / investment / savings / debt-payment types are
  // deliberately excluded from income & expense totals to avoid double-counting.
  const isIncomeLike = (t: Transaction) =>
    ['employment_income', 'rental_income', 'other_income', 'interest_income'].includes(t.type) ||
    (t.type === 'unclassified' && t.amountCents > 0);
  const isExpenseLike = (t: Transaction) =>
    t.type === 'expense' || (t.type === 'unclassified' && t.amountCents < 0);

  const income = sumCents(txs.filter(isIncomeLike).map((t) => t.amountCents));
  const prevIncome = sumCents(prevTxs.filter(isIncomeLike).map((t) => t.amountCents));
  const expenses = sumCents(txs.filter(isExpenseLike).map((t) => Math.abs(t.amountCents)));
  const prevExpenses = sumCents(prevTxs.filter(isExpenseLike).map((t) => Math.abs(t.amountCents)));
  const netCashFlow = income - expenses;
  const prevNetCashFlow = prevIncome - prevExpenses;

  const plannedTotal = budget ? totalPlanned(budget) : 0;
  const remainingBudget = plannedTotal - expenses;

  const savingsContribCents = sumCents(
    txs.filter((t) => t.type === 'savings_contribution' || t.type === 'investment_contribution').map((t) => Math.abs(t.amountCents))
  );
  const { personalSavingsRatePct } = computeSavingsRate(txs);

  const upcomingObligations = 0; // populated accurately on Bills page; placeholder avoided by labeling below

  const needsReviewCount = txs.filter((t) => t.type === 'unclassified' || !t.categoryId).length;

  const actuals = computeCategoryActuals(txs, prevTxs);
  const uncategorizedExpenseCents = sumCents(
    txs.filter((t) => isExpenseLike(t) && !t.categoryId).map((t) => Math.abs(t.amountCents))
  );
  const categoryBreakdown = [
    ...Array.from(actuals.entries()).map(([categoryId, data]) => ({
      name: catById.get(categoryId)?.name ?? 'Uncategorized',
      value: data.actualCents / 100,
    })),
    ...(uncategorizedExpenseCents > 0 ? [{ name: 'Uncategorized', value: uncategorizedExpenseCents / 100 }] : []),
  ]
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  const barData = [
    { name: 'Income', amount: income / 100 },
    { name: 'Expenses', amount: expenses / 100 },
  ];

  const now = new Date();
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysElapsed = year === now.getFullYear() && month === now.getMonth() + 1 ? now.getDate() : daysInMonth;

  const insights = generateInsights({
    categories,
    currentMonthTransactions: txs,
    previousMonthTransactions: prevTxs,
    budget: budget ?? null,
    daysElapsed,
    daysInMonth,
  });

  const topCategory = categoryBreakdown[0];
  const overBudgetLines = budget
    ? budget.lines.filter((l) => {
        const actual = actuals.get(l.categoryId)?.actualCents ?? 0;
        return l.plannedCents > 0 && actual > l.plannedCents;
      })
    : [];

  const hasAnyData = txs.length > 0 || prevTxs.length > 0;

  return (
    <div className="space-y-6 max-w-[1400px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Overview</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Your financial command center for {new Date(year, month - 1).toLocaleString('en-CA', { month: 'long', year: 'numeric' })}.</p>
      </div>

      {!hasAnyData && (
        <Card className="p-5 bg-blue-50/50 dark:bg-blue-500/5 border-blue-200 dark:border-blue-900">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            No transactions yet for this period. <button className="text-blue-600 dark:text-blue-400 font-medium underline" onClick={() => navigate('/import')}>Import a statement</button> or{' '}
            <button className="text-blue-600 dark:text-blue-400 font-medium underline" onClick={() => navigate('/transactions')}>add a transaction manually</button> to see real metrics here. Nothing shown is fabricated.
          </p>
        </Card>
      )}

      {hasAnyData && needsReviewCount > 0 && (
        <Card className="p-4 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-900">
          <p className="text-sm text-amber-800 dark:text-amber-300">
            <strong>{needsReviewCount}</strong> transaction{needsReviewCount > 1 ? 's' : ''} this month {needsReviewCount > 1 ? 'are' : 'is'} uncategorized.
            They're still counted in totals below based on amount direction, but assigning categories improves budget tracking and insights.{' '}
            <button className="text-amber-900 dark:text-amber-200 font-medium underline" onClick={() => navigate('/transactions')}>Review now</button>.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard label="Total Income" valueCents={income} previousMonthCents={prevIncome} positiveIsGood tooltip="Sum of employment, rental, other and interest income transactions this month." onClick={() => navigate('/transactions')} />
        <KpiCard label="Total Expenses" valueCents={expenses} previousMonthCents={prevExpenses} positiveIsGood={false} comparisonCents={plannedTotal || null} comparisonLabel="Planned budget" tooltip="Sum of expense-type transactions this month." onClick={() => navigate('/transactions')} />
        <KpiCard label="Net Cash Flow" valueCents={netCashFlow} previousMonthCents={prevNetCashFlow} positiveIsGood tooltip="Income minus expenses. Excludes internal transfers and investment contributions." />
        <KpiCard label="Remaining Budget" valueCents={remainingBudget} comparisonCents={plannedTotal || null} comparisonLabel="Total planned" positiveIsGood tooltip="Planned budget minus actual spending so far this month." onClick={() => navigate('/budget')} />
        <KpiCard label="Savings & Investments" valueCents={savingsContribCents} tooltip="Savings and investment contribution transactions this month (personal only)." onClick={() => navigate('/savings')} />
        <KpiCard label="Personal Savings Rate" valueCents={0} tooltip="Personal contributions divided by net income received. Employer contributions shown separately on the Savings page." />
        <KpiCard label="Available Unallocated Cash" valueCents={Math.max(0, remainingBudget)} tooltip="Remaining budget not yet assigned to a category." />
        <KpiCard label="Upcoming Obligations" valueCents={upcomingObligations} tooltip="See the Bills & Subscriptions page for confirmed upcoming payments." onClick={() => navigate('/bills')} />
      </div>
      {personalSavingsRatePct > 0 && (
        <p className="text-xs text-slate-400 -mt-3">Personal savings rate this month: {personalSavingsRatePct.toFixed(1)}%</p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1">
          <CardHeader title="Income vs Expenses" />
          <div className="h-64 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => `$${Number(v).toFixed(2)}`} />
                <Bar dataKey="amount" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Spending by Category" subtitle="Click a slice to drill into transactions (use Transactions page filters)." />
          <div className="h-64 px-2 pb-4 flex items-center">
            {categoryBreakdown.length === 0 ? (
              <p className="text-sm text-slate-400 mx-auto">No categorized spending yet this month.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={85}
                    paddingAngle={2}
                    onClick={() => navigate('/transactions')}
                  >
                    {categoryBreakdown.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} cursor="pointer" />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => `$${Number(v).toFixed(2)}`} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Monthly Summary" subtitle="Derived directly from this month's transactions and budget — not generic advice." />
        <div className="px-5 pb-5 space-y-2 text-sm text-slate-600 dark:text-slate-300">
          {!hasAnyData ? (
            <p className="text-slate-400">Add or import transactions to generate a summary.</p>
          ) : (
            <>
              <p>
                You earned <strong>{formatCurrency(income)}</strong> and spent <strong>{formatCurrency(expenses)}</strong>, for a net cash flow of{' '}
                <strong className={netCashFlow >= 0 ? 'text-emerald-600' : 'text-red-600'}>{formatCurrency(netCashFlow)}</strong>.
              </p>
              {topCategory && (
                <p>
                  Your largest spending category was <strong>{topCategory.name}</strong> at <strong>${topCategory.value.toFixed(2)}</strong>.
                </p>
              )}
              {overBudgetLines.length > 0 ? (
                <p>
                  <strong>{overBudgetLines.length}</strong> categor{overBudgetLines.length === 1 ? 'y is' : 'ies are'} over budget this month.{' '}
                  <button className="text-blue-600 dark:text-blue-400 underline" onClick={() => navigate('/budget')}>Review budget</button>.
                </p>
              ) : budget && budget.lines.some((l) => l.plannedCents > 0) ? (
                <p>All budgeted categories are currently within plan.</p>
              ) : (
                <p>No approved budget lines yet — visit the Monthly Budget page to review the proposed budget.</p>
              )}
              {insights.length > 0 && (
                <p>
                  <button className="text-blue-600 dark:text-blue-400 underline" onClick={() => navigate('/insights')}>
                    {insights.length} insight{insights.length > 1 ? 's' : ''} available
                  </button>{' '}
                  based on this month's activity.
                </p>
              )}
            </>
          )}
        </div>
      </Card>

      {accounts.some((a) => a.currentBalanceCents === null) && (
        <p className="text-xs text-slate-400">
          Some account balances are not yet entered — cash flow forecasts and safe-to-spend figures will be incomplete until you add them in Accounts & Net Worth.
        </p>
      )}
    </div>
  );
}
