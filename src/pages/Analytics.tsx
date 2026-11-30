import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Card, CardHeader } from '../components/Card';
import { useAllTransactions, useCategories } from '../hooks/useLiveData';
import { formatCurrency, sumCents } from '../lib/money';

export function AnalyticsPage() {
  const transactions = useAllTransactions();
  const categories = useCategories();
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const [compareA, setCompareA] = useState(() => new Date().toISOString().slice(0, 7));
  const [compareB, setCompareB] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  });

  const expenses = transactions.filter((t) => t.type === 'expense' || (t.type === 'unclassified' && t.amountCents < 0));

  const byMerchant = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of expenses) map.set(t.merchant, (map.get(t.merchant) ?? 0) + Math.abs(t.amountCents));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: value / 100 })).sort((a, b) => b.value - a.value).slice(0, 10);
  }, [expenses]);

  const byDayOfWeek = useMemo(() => {
    const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const totals = new Array(7).fill(0);
    for (const t of expenses) {
      const d = new Date(t.date);
      totals[d.getDay()] += Math.abs(t.amountCents);
    }
    return labels.map((name, i) => ({ name, value: totals[i] / 100 }));
  }, [expenses]);

  const largest = useMemo(() => [...expenses].sort((a, b) => Math.abs(b.amountCents) - Math.abs(a.amountCents)).slice(0, 10), [expenses]);

  const heatmap = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of expenses) map.set(t.date, (map.get(t.date) ?? 0) + Math.abs(t.amountCents));
    return map;
  }, [expenses]);

  const compareTotal = (ym: string) => sumCents(expenses.filter((t) => t.date.startsWith(ym)).map((t) => Math.abs(t.amountCents)));

  const totalA = compareTotal(compareA);
  const totalB = compareTotal(compareB);

  const today = new Date();
  const monthDays = Array.from({ length: new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), i + 1);
    return d.toISOString().slice(0, 10);
  });

  const maxHeat = Math.max(1, ...Array.from(heatmap.values()));

  return (
    <div className="space-y-4 max-w-[1300px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Spending Analytics</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Drill-down ready visualizations across merchants, time and category.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader title="Top merchants" />
          <div className="h-72 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byMerchant} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => `$${Number(v).toFixed(2)}`} />
                <Bar dataKey="value" fill="#2563EB" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Spending by day of week" />
          <div className="h-72 px-2 pb-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byDayOfWeek}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => `$${Number(v).toFixed(2)}`} />
                <Bar dataKey="value" fill="#059669" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Spending calendar heatmap" subtitle="Current calendar month. Darker = higher spend that day." />
        <div className="px-5 pb-5 grid grid-cols-7 gap-1">
          {monthDays.map((d) => {
            const val = heatmap.get(d) ?? 0;
            const intensity = val / maxHeat;
            return (
              <div
                key={d}
                title={`${d}: ${formatCurrency(val)}`}
                className="aspect-square rounded flex items-center justify-center text-[10px] text-slate-500"
                style={{ backgroundColor: val > 0 ? `rgba(37,99,235,${0.15 + intensity * 0.65})` : 'rgba(148,163,184,0.1)' }}
              >
                {Number(d.slice(-2))}
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardHeader title="Period comparison" />
        <div className="px-5 pb-5 flex items-center gap-4 flex-wrap">
          <input type="month" value={compareA} onChange={(e) => setCompareA(e.target.value)} className="input w-40" />
          <span className="text-slate-400">vs</span>
          <input type="month" value={compareB} onChange={(e) => setCompareB(e.target.value)} className="input w-40" />
          <div className="text-sm">
            <span className="font-semibold tnum">{formatCurrency(totalA)}</span> vs <span className="font-semibold tnum">{formatCurrency(totalB)}</span>
            {totalB > 0 && (
              <span className={`ml-2 ${totalA > totalB ? 'text-red-600' : 'text-emerald-600'}`}>
                ({(((totalA - totalB) / totalB) * 100).toFixed(1)}%)
              </span>
            )}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="Largest individual transactions" />
        <table className="w-full text-sm">
          <tbody>
            {largest.map((t) => (
              <tr key={t.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{t.date}</td>
                <td className="px-4 py-2 font-medium">{t.merchant}</td>
                <td className="px-4 py-2 text-slate-500">{t.categoryId ? catById.get(t.categoryId)?.name : '—'}</td>
                <td className="px-4 py-2 text-right tnum">{formatCurrency(Math.abs(t.amountCents))}</td>
              </tr>
            ))}
            {largest.length === 0 && (
              <tr><td className="text-center py-10 text-slate-400">No expense data yet.</td></tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
