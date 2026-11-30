import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Card, CardHeader } from '../components/Card';
import { useAccounts, useAllTransactions } from '../hooks/useLiveData';
import { formatCurrency } from '../lib/money';
import { computeSavingsRate, totalAssetsCents, totalLiabilitiesCents, netWorthCents } from '../lib/wealthEngine';

export function SavingsPage() {
  const accounts = useAccounts();
  const transactions = useAllTransactions();

  const investmentAccounts = accounts.filter((a) => ['tfsa', 'rrsp', 'rpp', 'gsop', 'non_registered_investment', 'savings'].includes(a.type));

  const { netIncomeCents, personalContributionCents, personalSavingsRatePct } = computeSavingsRate(transactions);

  const monthly = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (t.type !== 'savings_contribution' && t.type !== 'investment_contribution') continue;
      const ym = t.date.slice(0, 7);
      map.set(ym, (map.get(ym) ?? 0) + Math.abs(t.amountCents));
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([ym, value]) => ({ ym, value: value / 100 }));
  }, [transactions]);

  return (
    <div className="space-y-4 max-w-[1200px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Savings & Investments</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Employer-inclusive and personal contribution rates are shown separately.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Net income received (numerator denominator base)</p>
          <p className="text-lg font-semibold tnum">{formatCurrency(netIncomeCents)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Personal savings + investment contributions</p>
          <p className="text-lg font-semibold tnum">{formatCurrency(personalContributionCents)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Personal savings rate</p>
          <p className="text-lg font-semibold">{personalSavingsRatePct.toFixed(1)}%</p>
          <p className="text-[11px] text-slate-400 mt-1">= personal contributions ÷ net income received this history.</p>
        </Card>
      </div>

      <Card className="p-4 bg-slate-50 dark:bg-slate-800/40 text-sm text-slate-600 dark:text-slate-300">
        RPP (~$700/mo) and GSOP (~$300/mo) contributions include employer amounts already reflected in your net pay. Employer
        contributions are <strong>not</strong> treated as spendable income and are not added to the personal savings rate above —
        track the employee/employer split under Accounts if known; otherwise it is labeled "unknown" rather than estimated.
      </Card>

      <Card>
        <CardHeader title="Investment & savings accounts" />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
            <tr className="text-left"><th className="px-4 py-2">Account</th><th className="px-4 py-2 uppercase">Type</th><th className="px-4 py-2 text-right">Balance</th></tr>
          </thead>
          <tbody>
            {investmentAccounts.map((a) => (
              <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-4 py-2 font-medium">{a.name}</td>
                <td className="px-4 py-2 text-slate-500 uppercase text-xs">{a.type}</td>
                <td className="px-4 py-2 text-right tnum">{a.currentBalanceCents != null ? formatCurrency(a.currentBalanceCents) : 'Not entered'}</td>
              </tr>
            ))}
            {investmentAccounts.length === 0 && (
              <tr><td colSpan={3} className="text-center py-8 text-slate-400">No investment accounts yet — add one in Accounts & Net Worth.</td></tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card>
        <CardHeader title="Contribution trend (last 12 months)" />
        <div className="h-64 px-2 pb-4">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="ym" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => `$${Number(v).toFixed(2)}`} />
              <Line type="monotone" dataKey="value" stroke="#059669" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-4 text-sm text-slate-500">
        Net worth: assets {formatCurrency(totalAssetsCents(accounts))} − liabilities {formatCurrency(totalLiabilitiesCents(accounts))} = <strong className="tnum">{formatCurrency(netWorthCents(accounts))}</strong>.
        Visit Accounts & Net Worth to manage balances and view history.
      </Card>
    </div>
  );
}
