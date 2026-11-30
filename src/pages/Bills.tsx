import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import { Plus } from 'lucide-react';
import { useBills, useCategories, useAccounts } from '../hooks/useLiveData';
import { Card, CardHeader } from '../components/Card';
import { formatCurrency } from '../lib/money';
import { upsertBill } from '../data/actions';
import type { RecurringBill } from '../types/models';

export function BillsPage() {
  const bills = useBills();
  const categories = useCategories();
  const accounts = useAccounts();
  const [showForm, setShowForm] = useState(false);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const acctById = new Map(accounts.map((a) => [a.id, a]));

  const active = bills.filter((b) => !b.isDismissed).sort((a, b) => (a.nextExpectedDate ?? '').localeCompare(b.nextExpectedDate ?? ''));

  return (
    <div className="space-y-4 max-w-[1100px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Bills & Subscriptions</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Recurring obligations detected from transactions or added manually.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
          <Plus size={14} /> Add bill
        </button>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Upcoming & recurring bills" subtitle="A bill is only marked paid when a matching transaction exists or you confirm manually." />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
            <tr className="text-left">
              <th className="px-4 py-2">Merchant</th>
              <th className="px-4 py-2">Category</th>
              <th className="px-4 py-2 text-right">Expected</th>
              <th className="px-4 py-2">Frequency</th>
              <th className="px-4 py-2">Next expected</th>
              <th className="px-4 py-2">Last payment</th>
              <th className="px-4 py-2">Account</th>
              <th className="px-4 py-2">Essential</th>
            </tr>
          </thead>
          <tbody>
            {active.length === 0 && (
              <tr><td colSpan={8} className="text-center py-10 text-slate-400">No recurring bills tracked yet.</td></tr>
            )}
            {active.map((b) => (
              <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-4 py-2 font-medium">{b.merchant}</td>
                <td className="px-4 py-2 text-slate-500">{b.categoryId ? catById.get(b.categoryId)?.name : '—'}</td>
                <td className="px-4 py-2 text-right tnum">{formatCurrency(b.expectedAmountCents)}</td>
                <td className="px-4 py-2 capitalize text-slate-500">{b.frequency}</td>
                <td className="px-4 py-2 text-slate-500">{b.nextExpectedDate ?? '—'}</td>
                <td className="px-4 py-2 text-slate-500">{b.lastPaymentDate ?? 'No confirmed payment yet'}</td>
                <td className="px-4 py-2 text-slate-500">{b.accountId ? acctById.get(b.accountId)?.name : '—'}</td>
                <td className="px-4 py-2">{b.essential ? 'Essential' : 'Optional'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {showForm && <AddBillForm categories={categories} accounts={accounts} onClose={() => setShowForm(false)} />}
    </div>
  );
}

function AddBillForm({ categories, accounts, onClose }: { categories: { id: string; name: string; parentId?: string | null }[]; accounts: { id: string; name: string }[]; onClose: () => void }) {
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurringBill['frequency']>('monthly');
  const [nextDate, setNextDate] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [essential, setEssential] = useState(true);

  const save = async () => {
    if (!merchant || !amount) return;
    const bill: RecurringBill = {
      id: uuid(),
      merchant,
      categoryId: categoryId || null,
      expectedAmountCents: Math.round(parseFloat(amount) * 100),
      frequency,
      nextExpectedDate: nextDate || null,
      lastPaymentDate: null,
      lastPaymentAmountCents: null,
      autopay: false,
      accountId: accountId || null,
      essential,
      isDismissed: false,
      detectedAutomatically: false,
    };
    await upsertBill(bill);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <Card className="max-w-md w-full p-5">
        <h3 className="font-semibold mb-3">Add recurring bill</h3>
        <div className="space-y-3">
          <input className="input" placeholder="Merchant" value={merchant} onChange={(e) => setMerchant(e.target.value)} />
          <input className="input" placeholder="Expected amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <select className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as RecurringBill['frequency'])}>
            <option value="weekly">Weekly</option>
            <option value="biweekly">Biweekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annual">Annual</option>
          </select>
          <input type="date" className="input" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">No category</option>
            {categories.filter((c) => c.parentId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
          </select>
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">No account</option>
            {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={essential} onChange={(e) => setEssential(e.target.checked)} /> Essential</label>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Cancel</button>
          <button onClick={save} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white">Save</button>
        </div>
      </Card>
    </div>
  );
}
