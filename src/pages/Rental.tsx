import { useMemo } from 'react';
import { Card, CardHeader } from '../components/Card';
import { useRentalProperties, useAllTransactions, useCategories } from '../hooks/useLiveData';
import { formatCurrency } from '../lib/money';
import { computeRentalCashFlow } from '../lib/wealthEngine';

export function RentalPage() {
  const properties = useRentalProperties();
  const transactions = useAllTransactions();
  const categories = useCategories();
  const categoryNameById = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const cashFlow = computeRentalCashFlow(transactions, categoryNameById);
  const property = properties[0];

  const annualProjected = cashFlow.netRentalCashFlowCents * 12;

  return (
    <div className="space-y-4 max-w-[1100px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Rental Property</h1>
        {property && <p className="text-sm text-slate-500 dark:text-slate-400">{property.name} — {property.location}</p>}
      </div>

      <Card className="p-4 bg-slate-50 dark:bg-slate-800/40 text-sm text-slate-600 dark:text-slate-300">
        Expected monthly rental income: <strong>{property ? formatCurrency(property.monthlyRentalIncomeExpectedCents) : '—'}</strong>.
        Figures below reflect only transactions tagged as "Rental Property" — enter actual mortgage payments and expenses
        individually rather than relying on the ~$500/month shortfall estimate, to avoid double counting.
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4"><p className="text-xs text-slate-500">Gross rental income</p><p className="text-lg font-semibold tnum">{formatCurrency(cashFlow.grossRentalIncomeCents)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Operating expenses</p><p className="text-lg font-semibold tnum">{formatCurrency(cashFlow.operatingExpensesCents)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Net operating income</p><p className="text-lg font-semibold tnum">{formatCurrency(cashFlow.netOperatingIncomeCents)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Debt servicing</p><p className="text-lg font-semibold tnum">{formatCurrency(cashFlow.debtServicingCents)}</p></Card>
      </div>

      <Card className="p-5">
        <CardHeader title="Net rental cash flow" subtitle="Cash-flow basis, not tax/accounting profit (depreciation and amortization are not applied here)." />
        <p className={`text-2xl font-semibold tnum ${cashFlow.netRentalCashFlowCents >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
          {formatCurrency(cashFlow.netRentalCashFlowCents)} / month
        </p>
        <p className="text-sm text-slate-500 mt-1">Projected annual: {formatCurrency(annualProjected)} (based on year-to-date transactions, not guaranteed)</p>
        {cashFlow.netRentalCashFlowCents < 0 && (
          <p className="text-sm text-amber-600 dark:text-amber-400 mt-2">
            Personal cash contribution required: ~{formatCurrency(Math.abs(cashFlow.netRentalCashFlowCents))}/month based on recorded transactions.
          </p>
        )}
      </Card>

      {transactions.filter((t) => t.owner === 'rental_property').length === 0 && (
        <Card className="p-5 text-sm text-slate-400">
          No transactions tagged "Rental Property" yet. Add or import transactions and set their classification to Rental Property to populate this dashboard.
        </Card>
      )}
    </div>
  );
}
