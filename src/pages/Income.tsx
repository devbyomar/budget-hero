import { useState } from 'react';
import { Plus, CalendarClock } from 'lucide-react';
import { useIncomeSources, useBonuses } from '../hooks/useLiveData';
import { Card, CardHeader } from '../components/Card';
import { formatCurrency } from '../lib/money';
import { useAppState } from '../state/AppStateContext';
import { averageMonthlyIncomeCents, nextPayDate, daysUntil, summarizeMonthPay } from '../lib/incomeEngine';
import { upsertIncomeSource } from '../data/actions';
import { v4 as uuid } from 'uuid';
import type { IncomeSource, PayFrequency } from '../types/models';

export function IncomePage() {
  const sources = useIncomeSources();
  const bonuses = useBonuses();
  const { year, month } = useAppState();
  const [showForm, setShowForm] = useState(false);

  const activeSources = sources.filter((s) => s.isActive);
  const next = activeSources.map((s) => ({ source: s, date: nextPayDate(s) })).filter((x) => x.date);

  return (
    <div className="space-y-4 max-w-[1100px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Income</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Track expected vs received income across all pay schedules.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
          <Plus size={14} /> Add income source
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {next.map(({ source, date }) => (
          <Card key={source.id} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-slate-800 dark:text-slate-100">{source.name}</p>
                <p className="text-xs text-slate-500 capitalize">{source.frequency} · {formatCurrency(source.netAmountCents)} net</p>
              </div>
              <CalendarClock className="text-blue-500" size={20} />
            </div>
            {date && (
              <p className="text-sm mt-3 text-slate-600 dark:text-slate-300">
                Next payday: <strong>{date.toLocaleDateString('en-CA')}</strong> ({daysUntil(date)} day{daysUntil(date) !== 1 ? 's' : ''} away)
              </p>
            )}
            <p className="text-xs text-slate-400 mt-1">Average monthly: {formatCurrency(averageMonthlyIncomeCents(source))} (independent of calendar-month paycheque timing)</p>
          </Card>
        ))}
        {next.length === 0 && (
          <Card className="p-5 col-span-2 text-sm text-slate-400">No active income sources with a confirmed schedule. Add one above.</Card>
        )}
      </div>

      <Card>
        <CardHeader title={`This month's expected pay (${new Date(year, month - 1).toLocaleString('en-CA', { month: 'long', year: 'numeric' })})`} />
        <div className="px-5 pb-5 space-y-3">
          {activeSources.filter((s) => s.frequency === 'biweekly').map((s) => {
            const summary = summarizeMonthPay(s, year, month);
            return (
              <div key={s.id} className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">{s.name}</span>
                <span className="font-medium tnum">
                  {summary.paycheckCount} paycheque{summary.paycheckCount !== 1 ? 's' : ''} — {formatCurrency(summary.totalExpectedCents)}
                  {summary.isThreePaycheckMonth && <span className="ml-2 text-xs text-emerald-600 font-semibold">3-paycheque month</span>}
                </span>
              </div>
            );
          })}
          <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
            This reflects actual scheduled pay dates for the calendar month — not an assumed "2 pays per month" average. Projected income is never shown as already received.
          </p>
        </div>
      </Card>

      <Card>
        <CardHeader title="Bonuses" subtitle="Historically variable (~$10,000–$11,000 gross). Confirm each occurrence manually — never assumed received." />
        <div className="px-5 pb-5 text-sm space-y-2">
          {bonuses.length === 0 ? (
            <p className="text-slate-400">No bonus records yet.</p>
          ) : (
            bonuses.map((b) => (
              <div key={b.id} className="flex justify-between">
                <span>{b.label}</span>
                <span>{b.receivedNetCents != null ? formatCurrency(b.receivedNetCents) + ' received' : b.expectedGrossCents != null ? formatCurrency(b.expectedGrossCents) + ' expected (gross)' : 'Unconfirmed'}</span>
              </div>
            ))
          )}
        </div>
      </Card>

      {showForm && <AddIncomeForm onClose={() => setShowForm(false)} />}
    </div>
  );
}

function AddIncomeForm({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<PayFrequency>('biweekly');
  const [amount, setAmount] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [anchorDate, setAnchorDate] = useState('');

  const save = async () => {
    if (!name || !amount) return;
    const source: IncomeSource = {
      id: uuid(),
      name,
      frequency,
      netAmountCents: Math.round(parseFloat(amount) * 100),
      effectiveDate,
      anchorPayDate: anchorDate || null,
      isActive: true,
    };
    await upsertIncomeSource(source);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <Card className="max-w-md w-full p-5">
        <h3 className="font-semibold mb-3">Add income source</h3>
        <div className="space-y-3">
          <input className="input" placeholder="Name (e.g. Manulife Salary)" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as PayFrequency)}>
            <option value="biweekly">Biweekly</option>
            <option value="weekly">Weekly</option>
            <option value="semimonthly">Semi-monthly</option>
            <option value="monthly">Monthly</option>
            <option value="irregular">Irregular</option>
          </select>
          <input className="input" placeholder="Net amount per pay" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <label className="block text-xs text-slate-500">Effective from
            <input type="date" className="input mt-1" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
          </label>
          <label className="block text-xs text-slate-500">Anchor pay date (for biweekly/weekly schedules)
            <input type="date" className="input mt-1" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} />
          </label>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Cancel</button>
          <button onClick={save} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white">Save</button>
        </div>
      </Card>
    </div>
  );
}
