import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useAppState } from '../state/AppStateContext';
import { useAccounts, useCategories, useRules } from '../hooks/useLiveData';
import { addTransaction, classifyAndBuildTransactionDraft } from '../data/actions';
import { normalizeMerchant } from '../lib/classification';
import type { TransactionType } from '../types/models';

const TYPE_OPTIONS: { value: TransactionType; label: string }[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'employment_income', label: 'Employment Income' },
  { value: 'rental_income', label: 'Rental Income' },
  { value: 'other_income', label: 'Other Income' },
  { value: 'refund', label: 'Refund' },
  { value: 'reimbursement', label: 'Reimbursement' },
  { value: 'internal_transfer', label: 'Internal Transfer' },
  { value: 'credit_card_payment', label: 'Credit Card Payment' },
  { value: 'investment_contribution', label: 'Investment Contribution' },
  { value: 'savings_contribution', label: 'Savings Contribution' },
  { value: 'interest_income', label: 'Interest Income' },
  { value: 'debt_payment', label: 'Debt Payment' },
];

export function QuickAddModal() {
  const { quickAddOpen, setQuickAddOpen } = useAppState();
  const accounts = useAccounts();
  const categories = useCategories();
  const rules = useRules();

  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [addedCount, setAddedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  if (!quickAddOpen) return null;

  const leafCategories = categories.filter((c) => c.parentId);

  const handleDescriptionBlur = () => {
    if (!description || categoryId) return;
    const parsed = parseFloat(amount || '0');
    if (!parsed) return;
    const amountCents = Math.round(parsed * 100) * (type === 'expense' ? -1 : 1);
    const result = classifyAndBuildTransactionDraft(description, normalizeMerchant(description), amountCents, rules);
    if (result.categoryId) setCategoryId(result.categoryId);
  };

  const reset = () => {
    setDescription('');
    setAmount('');
    setCategoryId('');
  };

  const handleSubmit = async (andAddAnother: boolean) => {
    setError(null);
    const parsed = parseFloat(amount);
    if (!description.trim()) return setError('Description is required.');
    if (isNaN(parsed) || parsed === 0) return setError('Enter a valid non-zero amount.');
    if (!accountId) return setError('Select an account.');
    if (!date) return setError('Select a date.');

    const inflowTypes: TransactionType[] = [
      'employment_income', 'rental_income', 'other_income', 'refund', 'reimbursement', 'interest_income',
    ];
    const sign = inflowTypes.includes(type) ? 1 : -1;
    const amountCents = Math.round(Math.abs(parsed) * 100) * sign;
    const merchant = normalizeMerchant(description);

    await addTransaction({
      date,
      postingDate: null,
      originalDescription: description,
      merchant,
      amountCents,
      currency: 'CAD',
      type,
      categoryId: categoryId || null,
      accountId,
      essential: null,
      fixed: null,
      owner: 'personal',
      isRecurring: false,
      importSource: 'manual',
      importBatchId: null,
      categorizationConfidence: categoryId ? 0.9 : 0,
      reviewStatus: categoryId ? 'confirmed' : 'needs_review',
      tags: [],
      manuallyClassified: true,
    });

    setAddedCount((c) => c + 1);
    reset();
    if (!andAddAnother) setQuickAddOpen(false);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-slate-900 dark:text-slate-50">Add transaction</h3>
          <button
            onClick={() => {
              setQuickAddOpen(false);
              setAddedCount(0);
            }}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        {addedCount > 0 && (
          <div className="mb-3 text-xs bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-3 py-2 rounded-lg">
            {addedCount} transaction{addedCount > 1 ? 's' : ''} added this session.
          </div>
        )}
        {error && (
          <div className="mb-3 text-xs bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 px-3 py-2 rounded-lg">{error}</div>
        )}

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" />
            </Field>
            <Field label="Type">
              <select value={type} onChange={(e) => setType(e.target.value as TransactionType)} className="input">
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Description">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={handleDescriptionBlur}
              placeholder="e.g. Walmart, Manulife Payroll, Rent"
              className="input"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (CAD)">
              <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" inputMode="decimal" className="input" />
            </Field>
            <Field label="Account">
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="input">
                <option value="">Select…</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Category">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input">
              <option value="">Unassigned</option>
              {leafCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <button onClick={() => handleSubmit(true)} className="px-3.5 py-1.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
            Save & add another
          </button>
          <button onClick={() => handleSubmit(false)} className="px-3.5 py-1.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white">
            Save
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">{label}</span>
      {children}
    </label>
  );
}
