import { useMemo, useState } from 'react';
import { Trash2, Copy, Split, Download, Search, X } from 'lucide-react';
import { useAllTransactions, useCategories, useAccounts, useRules } from '../hooks/useLiveData';
import { Card } from '../components/Card';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { formatCurrency } from '../lib/money';
import {
  deleteTransactions,
  duplicateTransaction,
  bulkRecategorize,
  splitTransaction,
  correctClassification,
} from '../data/actions';
import { inferTypeFromCategory } from '../lib/classification';
import type { Transaction, Category as CategoryModel } from '../types/models';

type SortKey = 'date' | 'amountCents' | 'merchant';

export function TransactionsPage() {
  const transactions = useAllTransactions();
  const categories = useCategories();
  const accounts = useAccounts();
  useRules();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [accountFilterLocal, setAccountFilterLocal] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [splittingId, setSplittingId] = useState<string | null>(null);
  const pageSize = 50;

  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const acctById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const leafCategories = categories.filter((c) => c.parentId);

  const filtered = useMemo(() => {
    let rows = transactions;
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter((t) => t.originalDescription.toLowerCase().includes(q) || t.merchant.toLowerCase().includes(q));
    }
    if (categoryFilter) rows = rows.filter((t) => t.categoryId === categoryFilter);
    if (accountFilterLocal) rows = rows.filter((t) => t.accountId === accountFilterLocal);
    if (startDate) rows = rows.filter((t) => t.date >= startDate);
    if (endDate) rows = rows.filter((t) => t.date <= endDate);

    rows = [...rows].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'date') cmp = a.date.localeCompare(b.date);
      else if (sortKey === 'amountCents') cmp = a.amountCents - b.amountCents;
      else cmp = a.merchant.localeCompare(b.merchant);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return rows;
  }, [transactions, search, categoryFilter, accountFilterLocal, startDate, endDate, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const toggleSelected = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleSelectAllOnPage = () => {
    const allSelected = pageRows.every((r) => selected.has(r.id));
    const next = new Set(selected);
    for (const r of pageRows) {
      if (allSelected) next.delete(r.id);
      else next.add(r.id);
    }
    setSelected(next);
  };

  const handleBulkDelete = async () => {
    await deleteTransactions(Array.from(selected));
    setSelected(new Set());
    setConfirmBulkDelete(false);
  };

  const handleBulkRecategorize = async (categoryId: string) => {
    if (!categoryId) return;
    await bulkRecategorize(Array.from(selected), categoryId, categories);
    setSelected(new Set());
  };

  const exportCsv = () => {
    const header = ['Date', 'Description', 'Merchant', 'Amount', 'Type', 'Category', 'Account', 'Review Status'];
    const rows = filtered.map((t) => [
      t.date,
      `"${t.originalDescription.replace(/"/g, '""')}"`,
      t.merchant,
      (t.amountCents / 100).toFixed(2),
      t.type,
      t.categoryId ? catById.get(t.categoryId)?.name ?? '' : '',
      acctById.get(t.accountId)?.name ?? '',
      t.reviewStatus,
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finance-hq-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setAccountFilterLocal('');
    setStartDate('');
    setEndDate('');
  };

  return (
    <div className="space-y-4 max-w-[1400px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Transactions</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{filtered.length} transaction(s) match current filters.</p>
        </div>
        <button onClick={exportCsv} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
          <Download size={16} /> Export CSV
        </button>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search description or merchant…" className="input pl-8 w-64" />
        </div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="input w-48">
          <option value="">All categories</option>
          {leafCategories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select value={accountFilterLocal} onChange={(e) => setAccountFilterLocal(e.target.value)} className="input w-44">
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input w-40" />
        <span className="text-slate-400 text-sm">to</span>
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input w-40" />
        {(search || categoryFilter || accountFilterLocal || startDate || endDate) && (
          <button onClick={clearFilters} className="text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1">
            <X size={14} /> Clear
          </button>
        )}
      </Card>

      {selected.size > 0 && (
        <Card className="p-3 flex items-center gap-3 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-900">
          <span className="text-sm font-medium text-blue-700 dark:text-blue-300">{selected.size} selected</span>
          <select onChange={(e) => handleBulkRecategorize(e.target.value)} defaultValue="" className="input w-52">
            <option value="" disabled>Bulk recategorize to…</option>
            {leafCategories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <button onClick={() => setConfirmBulkDelete(true)} className="flex items-center gap-1 text-sm text-red-600 hover:text-red-700">
            <Trash2 size={14} /> Delete selected
          </button>
          <button onClick={() => setSelected(new Set())} className="text-sm text-slate-500 ml-auto">Clear selection</button>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10">
              <tr className="text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-3 py-2 w-8">
                  <input type="checkbox" checked={pageRows.length > 0 && pageRows.every((r) => selected.has(r.id))} onChange={toggleSelectAllOnPage} />
                </th>
                <th className="px-3 py-2 cursor-pointer" onClick={() => toggleSort('date')}>Date</th>
                <th className="px-3 py-2 cursor-pointer" onClick={() => toggleSort('merchant')}>Description</th>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2">Account</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right cursor-pointer" onClick={() => toggleSort('amountCents')}>Amount</th>
                <th className="px-3 py-2 w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-10 text-slate-400 text-sm">
                    No transactions found. Add one with the "Add transaction" button, or visit Import Center.
                  </td>
                </tr>
              )}
              {pageRows.map((t) => (
                <TransactionRow
                  key={t.id}
                  tx={t}
                  categoryName={t.categoryId ? catById.get(t.categoryId)?.name ?? '—' : '—'}
                  accountName={acctById.get(t.accountId)?.name ?? '—'}
                  leafCategories={leafCategories}
                  selected={selected.has(t.id)}
                  onToggleSelect={() => toggleSelected(t.id)}
                  editing={editingId === t.id}
                  onEdit={() => setEditingId(t.id)}
                  onStopEdit={() => setEditingId(null)}
                  onDuplicate={() => duplicateTransaction(t.id)}
                  onSplit={() => setSplittingId(t.id)}
                  splitting={splittingId === t.id}
                  onCloseSplit={() => setSplittingId(null)}
                />
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-sm">
          <span className="text-slate-500">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40">Previous</button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-md border border-slate-200 dark:border-slate-700 disabled:opacity-40">Next</button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmBulkDelete}
        title="Delete selected transactions?"
        message={`This will permanently delete ${selected.size} transaction(s). This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleBulkDelete}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </div>
  );
}

function TransactionRow({
  tx,
  categoryName,
  accountName,
  leafCategories,
  selected,
  onToggleSelect,
  editing,
  onEdit,
  onStopEdit,
  onDuplicate,
  onSplit,
  splitting,
  onCloseSplit,
}: {
  tx: Transaction;
  categoryName: string;
  accountName: string;
  leafCategories: CategoryModel[];
  selected: boolean;
  onToggleSelect: () => void;
  editing: boolean;
  onEdit: () => void;
  onStopEdit: () => void;
  onDuplicate: () => void;
  onSplit: () => void;
  splitting: boolean;
  onCloseSplit: () => void;
}) {
  const [draftCategory, setDraftCategory] = useState(tx.categoryId ?? '');
  const [offerRule, setOfferRule] = useState(false);
  const [confirmDeleteOne, setConfirmDeleteOne] = useState(false);

  const saveCategory = async () => {
    if (draftCategory === tx.categoryId) {
      onStopEdit();
      return;
    }
    const chosenCategory = leafCategories.find((c) => c.id === draftCategory);
    const inferredType = inferTypeFromCategory(chosenCategory, tx.amountCents);
    await correctClassification(
      tx.id,
      { categoryId: draftCategory || null, type: inferredType, essential: tx.essential, fixed: tx.fixed, owner: tx.owner },
      false
    );
    setOfferRule(true);
  };

  const confirmCreateRule = async (create: boolean) => {
    if (create) {
      const chosenCategory = leafCategories.find((c) => c.id === draftCategory);
      const inferredType = inferTypeFromCategory(chosenCategory, tx.amountCents);
      await correctClassification(
        tx.id,
        { categoryId: draftCategory || null, type: inferredType, essential: tx.essential, fixed: tx.fixed, owner: tx.owner },
        true
      );
    }
    setOfferRule(false);
    onStopEdit();
  };

  return (
    <>
      <tr className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
        <td className="px-3 py-2"><input type="checkbox" checked={selected} onChange={onToggleSelect} /></td>
        <td className="px-3 py-2 whitespace-nowrap tnum text-slate-600 dark:text-slate-300">{tx.date}</td>
        <td className="px-3 py-2 max-w-[260px] truncate" title={tx.originalDescription}>
          <div className="font-medium text-slate-800 dark:text-slate-100">{tx.merchant}</div>
          <div className="text-xs text-slate-400 truncate">{tx.originalDescription}</div>
        </td>
        <td className="px-3 py-2">
          {editing ? (
            <div className="flex items-center gap-1">
              <select value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} className="input w-40 py-1">
                <option value="">Unassigned</option>
                {leafCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button onClick={saveCategory} className="text-xs text-blue-600 font-medium">Save</button>
            </div>
          ) : (
            <button onClick={onEdit} className="text-slate-600 dark:text-slate-300 hover:underline text-left">{categoryName}</button>
          )}
          {offerRule && (
            <div className="mt-1 text-xs bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 rounded px-2 py-1">
              Create a rule so future "{tx.merchant}" transactions use this category?
              <button onClick={() => confirmCreateRule(true)} className="ml-2 font-semibold underline">Yes</button>
              <button onClick={() => confirmCreateRule(false)} className="ml-2 underline">No</button>
            </div>
          )}
        </td>
        <td className="px-3 py-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">{accountName}</td>
        <td className="px-3 py-2">
          <span className={`text-xs px-2 py-0.5 rounded-full ${
            tx.reviewStatus === 'needs_review' ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400'
            : tx.reviewStatus === 'duplicate_flagged' ? 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400'
            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400'
          }`}>
            {tx.reviewStatus.replace('_', ' ')}
          </span>
        </td>
        <td className={`px-3 py-2 text-right tnum font-medium whitespace-nowrap ${tx.amountCents >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'}`}>
          {formatCurrency(tx.amountCents)}
        </td>
        <td className="px-3 py-2">
          <div className="flex items-center gap-1.5 text-slate-400">
            <button onClick={onDuplicate} title="Duplicate"><Copy size={14} /></button>
            <button onClick={onSplit} title="Split"><Split size={14} /></button>
            <button onClick={() => setConfirmDeleteOne(true)} title="Delete" className="hover:text-red-600"><Trash2 size={14} /></button>
          </div>
        </td>
      </tr>
      {splitting && <SplitRow tx={tx} leafCategories={leafCategories} onClose={onCloseSplit} />}
      <ConfirmDialog
        open={confirmDeleteOne}
        title="Delete this transaction?"
        message="This will reverse its impact on your budget and cash flow calculations."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          const { deleteTransaction } = await import('../data/actions');
          await deleteTransaction(tx.id);
          setConfirmDeleteOne(false);
        }}
        onCancel={() => setConfirmDeleteOne(false)}
      />
    </>
  );
}

function SplitRow({ tx, leafCategories, onClose }: { tx: Transaction; leafCategories: { id: string; name: string }[]; onClose: () => void }) {
  const [parts, setParts] = useState([
    { categoryId: tx.categoryId ?? '', amount: (Math.abs(tx.amountCents) / 2 / 100).toFixed(2) },
    { categoryId: '', amount: (Math.abs(tx.amountCents) / 2 / 100).toFixed(2) },
  ]);

  const total = parts.reduce((a, p) => a + (parseFloat(p.amount) || 0), 0);
  const original = Math.abs(tx.amountCents) / 100;
  const sign = tx.amountCents < 0 ? -1 : 1;

  const apply = async () => {
    if (Math.abs(total - original) > 0.01) return;
    await splitTransaction(
      tx.id,
      parts.map((p) => ({ categoryId: p.categoryId || null, amountCents: Math.round(parseFloat(p.amount) * 100) * sign }))
    );
    onClose();
  };

  return (
    <tr>
      <td colSpan={8} className="bg-slate-50 dark:bg-slate-800/60 px-6 py-3">
        <div className="space-y-2">
          <p className="text-xs text-slate-500">Split {formatCurrency(tx.amountCents)} into multiple categories:</p>
          {parts.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <select value={p.categoryId} onChange={(e) => setParts((prev) => prev.map((pp, idx) => idx === i ? { ...pp, categoryId: e.target.value } : pp))} className="input w-48 py-1">
                <option value="">Unassigned</option>
                {leafCategories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <input value={p.amount} onChange={(e) => setParts((prev) => prev.map((pp, idx) => idx === i ? { ...pp, amount: e.target.value } : pp))} className="input w-28 py-1" />
              <button onClick={() => setParts((prev) => prev.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-red-600"><X size={14} /></button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <button onClick={() => setParts((prev) => [...prev, { categoryId: '', amount: '0.00' }])} className="text-xs text-blue-600 font-medium">+ Add part</button>
            <span className={`text-xs ${Math.abs(total - original) > 0.01 ? 'text-red-600' : 'text-emerald-600'}`}>
              Total: ${total.toFixed(2)} / ${original.toFixed(2)}
            </span>
            <button onClick={apply} disabled={Math.abs(total - original) > 0.01} className="ml-auto text-xs font-medium bg-blue-600 text-white px-3 py-1.5 rounded-lg disabled:opacity-40">Apply split</button>
            <button onClick={onClose} className="text-xs text-slate-500">Cancel</button>
          </div>
        </div>
      </td>
    </tr>
  );
}
