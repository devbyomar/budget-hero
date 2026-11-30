import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import { Plus } from 'lucide-react';
import { Card, CardHeader } from '../components/Card';
import { useAccounts } from '../hooks/useLiveData';
import { formatCurrency } from '../lib/money';
import { upsertAccount } from '../data/actions';
import { netWorthCents, totalAssetsCents, totalLiabilitiesCents } from '../lib/wealthEngine';
import type { Account, AccountOwnership, AccountType } from '../types/models';

export function AccountsPage() {
  const accounts = useAccounts();
  const [showForm, setShowForm] = useState(false);
  const [editingBalance, setEditingBalance] = useState<string | null>(null);

  return (
    <div className="space-y-4 max-w-[1100px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Accounts & Net Worth</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Balances are manually entered — never fabricated.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
          <Plus size={14} /> Add account
        </button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4"><p className="text-xs text-slate-500">Total assets</p><p className="text-lg font-semibold tnum">{formatCurrency(totalAssetsCents(accounts))}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Total liabilities</p><p className="text-lg font-semibold tnum">{formatCurrency(totalLiabilitiesCents(accounts))}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Net worth</p><p className="text-lg font-semibold tnum">{formatCurrency(netWorthCents(accounts))}</p></Card>
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Accounts" />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
            <tr className="text-left">
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Ownership</th>
              <th className="px-4 py-2 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-4 py-2 font-medium">{a.name}</td>
                <td className="px-4 py-2 text-slate-500 uppercase text-xs">{a.type.replace(/_/g, ' ')}</td>
                <td className="px-4 py-2 text-slate-500 capitalize">{a.ownership.replace(/_/g, ' ')}</td>
                <td className="px-4 py-2 text-right">
                  {editingBalance === a.id ? (
                    <BalanceEditor account={a} onDone={() => setEditingBalance(null)} />
                  ) : (
                    <button onClick={() => setEditingBalance(a.id)} className="tnum hover:underline">
                      {a.currentBalanceCents != null ? formatCurrency(a.currentBalanceCents) : <span className="text-slate-400 italic">Not entered</span>}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {showForm && <AddAccountForm onClose={() => setShowForm(false)} />}
    </div>
  );
}

function BalanceEditor({ account, onDone }: { account: Account; onDone: () => void }) {
  const [value, setValue] = useState(account.currentBalanceCents != null ? (account.currentBalanceCents / 100).toFixed(2) : '');
  const save = async () => {
    await upsertAccount({ ...account, currentBalanceCents: Math.round((parseFloat(value) || 0) * 100), balanceAsOf: new Date().toISOString().slice(0, 10) });
    onDone();
  };
  return (
    <div className="flex items-center gap-1 justify-end">
      <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} className="input w-28 py-1 text-right" onKeyDown={(e) => e.key === 'Enter' && save()} />
      <button onClick={save} className="text-xs text-blue-600 font-medium">Save</button>
    </div>
  );
}

function AddAccountForm({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [ownership, setOwnership] = useState<AccountOwnership>('personal');
  const [isAsset, setIsAsset] = useState(true);

  const save = async () => {
    if (!name) return;
    const account: Account = {
      id: uuid(),
      name,
      type,
      ownership,
      currency: 'CAD',
      currentBalanceCents: null,
      isArchived: false,
      isAsset,
      createdAt: new Date().toISOString(),
    };
    await upsertAccount(account);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <Card className="max-w-md w-full p-5">
        <h3 className="font-semibold mb-3">Add account</h3>
        <div className="space-y-3">
          <input className="input" placeholder="Account name" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="input" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {['checking', 'savings', 'credit_card', 'tfsa', 'rrsp', 'rpp', 'gsop', 'non_registered_investment', 'mortgage', 'loan', 'cash', 'other_asset', 'other_liability'].map((t) => (
              <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <select className="input" value={ownership} onChange={(e) => setOwnership(e.target.value as AccountOwnership)}>
            <option value="personal">Personal</option>
            <option value="rental_property">Rental Property</option>
            <option value="business">Business</option>
            <option value="joint">Joint</option>
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isAsset} onChange={(e) => setIsAsset(e.target.checked)} /> This is an asset (uncheck for liabilities/debt)</label>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Cancel</button>
          <button onClick={save} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white">Save</button>
        </div>
      </Card>
    </div>
  );
}
