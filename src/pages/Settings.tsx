import { useRef, useState } from 'react';
import { Download, Upload, Trash2, ShieldAlert } from 'lucide-react';
import { Card, CardHeader } from '../components/Card';
import { useProfile, useCategories } from '../hooks/useLiveData';
import { db } from '../data/db';
import { exportFullBackup, restoreFullBackup, resetAllData } from '../data/actions';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { dollarsToCents, centsToDollars } from '../lib/money';

export function SettingsPage() {
  const profile = useProfile();
  const categories = useCategories();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);

  const handleExport = async () => {
    const blob = await exportFullBackup();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finance-hq-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestore = async (file: File) => {
    try {
      const text = await file.text();
      await restoreFullBackup(text);
      setRestoreMessage('Backup restored successfully. Reloading…');
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      setRestoreMessage(`Restore failed: ${(e as Error).message}`);
    }
  };

  const parentCategories = categories.filter((c) => !c.parentId);

  return (
    <div className="space-y-4 max-w-[900px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Financial profile, categories, and data management.</p>
      </div>

      {profile && (
        <Card className="p-5 space-y-3">
          <CardHeader title="Financial profile" />
          <div className="grid grid-cols-2 gap-4 text-sm">
            <Field label="Country"><input className="input" defaultValue={profile.country} onBlur={(e) => db.profile.update('singleton', { country: e.target.value })} /></Field>
            <Field label="Province"><input className="input" defaultValue={profile.province} onBlur={(e) => db.profile.update('singleton', { province: e.target.value })} /></Field>
            <Field label="Currency"><input className="input" defaultValue={profile.currency} onBlur={(e) => db.profile.update('singleton', { currency: e.target.value })} /></Field>
            <Field label="Employer"><input className="input" defaultValue={profile.employer} onBlur={(e) => db.profile.update('singleton', { employer: e.target.value })} /></Field>
            <Field label="Annual gross income">
              <input className="input" defaultValue={centsToDollars(profile.annualGrossIncomeCents).toString()} onBlur={(e) => db.profile.update('singleton', { annualGrossIncomeCents: dollarsToCents(parseFloat(e.target.value) || 0) })} />
            </Field>
            <Field label="Pay frequency">
              <select className="input" defaultValue={profile.payFrequency} onChange={(e) => db.profile.update('singleton', { payFrequency: e.target.value as typeof profile.payFrequency })}>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly</option>
                <option value="semimonthly">Semi-monthly</option>
                <option value="monthly">Monthly</option>
                <option value="irregular">Irregular</option>
              </select>
            </Field>
          </div>
          <p className="text-xs text-slate-400">All figures here are editable and only used to seed proposed budgets — they never fabricate transactions.</p>
        </Card>
      )}

      <Card className="p-5">
        <CardHeader title="Categories" subtitle="System categories can be archived but not deleted. Add custom categories as needed (coming via Transactions page category selectors)." />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm">
          {parentCategories.map((c) => (
            <div key={c.id} className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{c.name}</div>
          ))}
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <CardHeader title="Backup & restore" subtitle="Your data lives only in this browser's IndexedDB storage." />
        <div className="flex gap-2">
          <button onClick={handleExport} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
            <Download size={14} /> Export full backup (JSON)
          </button>
          <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
            <Upload size={14} /> Restore from backup
          </button>
          <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && handleRestore(e.target.files[0])} />
        </div>
        {restoreMessage && <p className="text-sm text-slate-500">{restoreMessage}</p>}
        <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="flex items-center gap-1.5"><ShieldAlert size={12} /> Data is stored locally in your browser's IndexedDB. It is <strong>not encrypted</strong> and is <strong>not backed up automatically</strong> to any server.</p>
          <p>If you clear your browser's site data, use a different browser/profile, or switch devices, this data will be lost unless you have exported a backup.</p>
          <p>Nothing is transmitted to any external service — all processing happens on your device.</p>
        </div>
      </Card>

      <Card className="p-5 space-y-3 border-red-200 dark:border-red-900">
        <CardHeader title="Danger zone" />
        <button onClick={() => setConfirmReset(true)} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700">
          <Trash2 size={14} /> Reset all data
        </button>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        title="Reset all data?"
        message="This permanently deletes all transactions, accounts, budgets, and settings in this browser. Export a backup first if you want to keep your data."
        confirmLabel="Delete everything"
        destructive
        onConfirm={resetAllData}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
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
