import { useRef, useState } from 'react';
import { UploadCloud, AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import { Card, CardHeader } from '../components/Card';
import { useAccounts, useCategories, useRules, useAllTransactions, useImportBatches } from '../hooks/useLiveData';
import { parseCsvFile, parseSpreadsheetFile, parsePastedText, rowsToParsedTransactions, UNSUPPORTED_FORMATS_MESSAGE, type ParsedImportRow } from '../lib/importParser';
import { classifyTransaction, findDuplicates, inferTypeFromCategory } from '../lib/classification';
import { commitImport, reverseImportBatch } from '../data/actions';
import { formatCurrency } from '../lib/money';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Transaction } from '../types/models';

interface ReviewRow extends ParsedImportRow {
  categoryId: string | null;
  type: Transaction['type'];
  confidence: number;
  duplicateStatus: 'none' | 'exact' | 'uncertain';
  include: boolean;
}

export function ImportCenterPage() {
  const accounts = useAccounts();
  const categories = useCategories();
  const rules = useRules();
  const existingTransactions = useAllTransactions();
  const batches = useImportBatches();

  const [accountId, setAccountId] = useState('');
  const [filename, setFilename] = useState<string | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [openingBalance, setOpeningBalance] = useState('');
  const [closingBalance, setClosingBalance] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [committed, setCommitted] = useState<{ count: number; batchId: string } | null>(null);
  const [reverseTarget, setReverseTarget] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const processParsed = (headers: string[], rawRows: Record<string, string | number | undefined>[]) => {
    if (!accountId) {
      alert('Select an account before uploading.');
      return;
    }
    const parsed = rowsToParsedTransactions(rawRows, headers, accountId);
    const dupResults = findDuplicates(
      parsed.map((p) => ({
        fingerprint: p.reference ?? '',
        date: p.date ?? '',
        amountCents: p.amountCents ?? 0,
        accountId,
        merchant: p.merchant,
      })),
      existingTransactions
    );

    const reviewRows: ReviewRow[] = parsed.map((p, idx) => {
      const dup = dupResults.get(idx);
      const classification = p.amountCents != null
        ? classifyTransaction(p.description, p.merchant, p.amountCents, rules)
        : { categoryId: null, type: 'unclassified' as const, confidence: 0 };
      return {
        ...p,
        categoryId: classification.categoryId,
        type: p.amountCents != null && p.amountCents >= 0 && !classification.categoryId ? 'unclassified' : classification.type,
        confidence: classification.confidence,
        duplicateStatus: dup ? (dup.exact ? 'exact' : 'uncertain') : 'none',
        include: !dup?.exact,
      };
    });
    setRows(reviewRows);
  };

  const handleFiles = async (files: FileList) => {
    const file = files[0];
    if (!file) return;
    setFilename(file.name);
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'csv') {
      const { headers, rows: raw } = await parseCsvFile(file);
      processParsed(headers, raw);
    } else if (ext === 'xlsx' || ext === 'xls') {
      const buffer = await file.arrayBuffer();
      const { headers, rows: raw } = parseSpreadsheetFile(buffer);
      processParsed(headers, raw);
    } else if (ext === 'pdf' || ext === 'ofx' || ext === 'qfx') {
      alert(UNSUPPORTED_FORMATS_MESSAGE);
    } else {
      alert(`Unsupported file type ".${ext}". ${UNSUPPORTED_FORMATS_MESSAGE}`);
    }
  };

  const handlePaste = () => {
    if (!pasteText.trim()) return;
    setFilename('Pasted data');
    const { headers, rows: raw } = parsePastedText(pasteText);
    processParsed(headers, raw);
  };

  const totalDebits = rows.filter((r) => r.include && (r.amountCents ?? 0) < 0).reduce((a, r) => a + Math.abs(r.amountCents ?? 0), 0);
  const totalCredits = rows.filter((r) => r.include && (r.amountCents ?? 0) > 0).reduce((a, r) => a + (r.amountCents ?? 0), 0);
  const uncategorizedCount = rows.filter((r) => r.include && !r.categoryId).length;
  const errorCount = rows.filter((r) => r.errors.length > 0).length;
  const duplicateCount = rows.filter((r) => r.duplicateStatus !== 'none').length;

  const toggleInclude = (idx: number) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, include: !r.include } : r)));
  const updateCategory = (idx: number, categoryId: string) =>
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const category = categoryId ? catById.get(categoryId) : undefined;
        const inferredType = category && r.amountCents != null ? inferTypeFromCategory(category, r.amountCents) : r.type;
        return { ...r, categoryId: categoryId || null, type: inferredType };
      })
    );

  const handleCommit = async () => {
    const toCommit = rows.filter((r) => r.include && r.date && r.amountCents != null && r.errors.length === 0);
    const txs = toCommit.map((r) => ({
      date: r.date!,
      postingDate: null,
      originalDescription: r.description,
      merchant: r.merchant,
      amountCents: r.amountCents!,
      currency: 'CAD',
      type: r.type,
      categoryId: r.categoryId,
      accountId,
      essential: null as boolean | null,
      fixed: null as boolean | null,
      owner: 'personal' as const,
      isRecurring: false,
      importSource: `file:${filename}`,
      categorizationConfidence: r.confidence,
      reviewStatus: r.categoryId ? ('auto_categorized' as const) : ('needs_review' as const),
      tags: [],
      splitParentId: null,
      fingerprint: r.reference ?? '',
      manuallyClassified: false,
    }));

    const batch = await commitImport({
      filename: filename ?? 'unknown',
      accountId,
      transactions: txs,
      duplicatesExcluded: rows.filter((r) => r.duplicateStatus === 'exact').length,
      errors: rows.filter((r) => r.errors.length > 0).flatMap((r) => r.errors),
      openingBalanceCents: openingBalance ? Math.round(parseFloat(openingBalance) * 100) : null,
      closingBalanceCents: closingBalance ? Math.round(parseFloat(closingBalance) * 100) : null,
    });

    setCommitted({ count: txs.length, batchId: batch.id });
    setRows([]);
    setFilename(null);
  };

  const leafCategories = categories.filter((c) => c.parentId);

  return (
    <div className="space-y-4 max-w-[1300px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Import Center</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Upload bank/credit-card exports, review, then commit.</p>
      </div>

      <Card className="p-4 bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-900 text-sm text-amber-800 dark:text-amber-300 flex gap-2">
        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
        <span>{UNSUPPORTED_FORMATS_MESSAGE}</span>
      </Card>

      {committed && (
        <Card className="p-4 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
          <CheckCircle2 size={16} /> Imported {committed.count} transaction(s) successfully.
        </Card>
      )}

      {rows.length === 0 && (
        <>
          <Card className="p-5 space-y-3">
            <label className="block text-xs font-medium text-slate-500">Target account</label>
            <select className="input w-72" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Select account…</option>
              {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
            </select>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); }}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-3 border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${dragOver ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10' : 'border-slate-200 dark:border-slate-700'}`}
            >
              <UploadCloud className="mx-auto mb-2 text-slate-400" size={28} />
              <p className="text-sm text-slate-600 dark:text-slate-300">Drag & drop a CSV, XLSX or XLS file here, or click to browse.</p>
              <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => e.target.files && handleFiles(e.target.files)} />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <input className="input" placeholder="Opening balance (optional)" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} />
              <input className="input" placeholder="Closing balance (optional)" value={closingBalance} onChange={(e) => setClosingBalance(e.target.value)} />
            </div>
          </Card>

          <Card className="p-5 space-y-2">
            <CardHeader title="Or paste tabular transaction data" />
            <textarea className="input h-32" placeholder="Date, Description, Amount (tab or comma separated, with header row)" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
            <button onClick={handlePaste} disabled={!accountId} className="text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-40">Parse pasted data</button>
          </Card>
        </>
      )}

      {rows.length > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Card className="p-3"><p className="text-xs text-slate-500">Detected</p><p className="font-semibold">{rows.length}</p></Card>
            <Card className="p-3"><p className="text-xs text-slate-500">Debits</p><p className="font-semibold tnum">{formatCurrency(totalDebits)}</p></Card>
            <Card className="p-3"><p className="text-xs text-slate-500">Credits</p><p className="font-semibold tnum">{formatCurrency(totalCredits)}</p></Card>
            <Card className="p-3"><p className="text-xs text-slate-500">Uncategorized</p><p className="font-semibold">{uncategorizedCount}</p></Card>
            <Card className="p-3"><p className="text-xs text-slate-500">Duplicates / Errors</p><p className="font-semibold">{duplicateCount} / {errorCount}</p></Card>
          </div>

          <Card className="overflow-hidden">
            <CardHeader title="Review before committing" subtitle="Uncheck rows to exclude them (e.g. confirmed duplicates)." />
            <div className="overflow-x-auto max-h-[50vh] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
                  <tr className="text-left">
                    <th className="px-3 py-2">Include</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Description</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => (
                    <tr key={idx} className={`border-t border-slate-100 dark:border-slate-800 ${!r.include ? 'opacity-40' : ''}`}>
                      <td className="px-3 py-2"><input type="checkbox" checked={r.include} onChange={() => toggleInclude(idx)} /></td>
                      <td className="px-3 py-2 whitespace-nowrap tnum">{r.date ?? <span className="text-red-500">invalid</span>}</td>
                      <td className="px-3 py-2 max-w-[260px] truncate" title={r.description}>{r.description}</td>
                      <td className="px-3 py-2 text-right tnum">{r.amountCents != null ? formatCurrency(r.amountCents) : <span className="text-red-500">?</span>}</td>
                      <td className="px-3 py-2">
                        <select value={r.categoryId ?? ''} onChange={(e) => updateCategory(idx, e.target.value)} className="input w-40 py-1">
                          <option value="">Unassigned</option>
                          {leafCategories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        {r.errors.length > 0 && <span className="text-xs text-red-600">{r.errors.join('; ')}</span>}
                        {r.duplicateStatus === 'exact' && <span className="text-xs text-red-600">Duplicate</span>}
                        {r.duplicateStatus === 'uncertain' && <span className="text-xs text-amber-600">Possible duplicate — review</span>}
                        {r.errors.length === 0 && r.duplicateStatus === 'none' && (
                          <span className="text-xs text-slate-400">{catById.get(r.categoryId ?? '')?.name ? `Auto: ${(r.confidence * 100).toFixed(0)}%` : 'Needs review'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800">
              <button onClick={() => setRows([])} className="text-sm font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">Cancel</button>
              <button onClick={handleCommit} className="text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white">Commit {rows.filter((r) => r.include).length} transaction(s)</button>
            </div>
          </Card>
        </>
      )}

      <Card className="overflow-hidden">
        <CardHeader title="Import history" subtitle="Each batch can be fully reversed." />
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-500">
            <tr className="text-left">
              <th className="px-4 py-2">File</th>
              <th className="px-4 py-2">Date</th>
              <th className="px-4 py-2 text-right">Count</th>
              <th className="px-4 py-2">Reconciliation</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-4 py-2">{b.filename}</td>
                <td className="px-4 py-2 text-slate-500">{new Date(b.importedAt).toLocaleString('en-CA')}</td>
                <td className="px-4 py-2 text-right">{b.transactionCount}</td>
                <td className="px-4 py-2 capitalize text-slate-500">{b.reconciliationStatus.replace('_', ' ')}</td>
                <td className="px-4 py-2">{b.reversed ? <span className="text-red-500">Reversed</span> : <span className="text-emerald-600">Active</span>}</td>
                <td className="px-4 py-2">
                  {!b.reversed && (
                    <button onClick={() => setReverseTarget(b.id)} title="Reverse import" className="text-slate-400 hover:text-red-600"><RotateCcw size={14} /></button>
                  )}
                </td>
              </tr>
            ))}
            {batches.length === 0 && <tr><td colSpan={6} className="text-center py-8 text-slate-400">No imports yet.</td></tr>}
          </tbody>
        </table>
      </Card>

      <ConfirmDialog
        open={!!reverseTarget}
        title="Reverse this import?"
        message="All transactions from this batch will be permanently deleted."
        confirmLabel="Reverse import"
        destructive
        onConfirm={async () => { if (reverseTarget) await reverseImportBatch(reverseTarget); setReverseTarget(null); }}
        onCancel={() => setReverseTarget(null)}
      />
    </div>
  );
}
