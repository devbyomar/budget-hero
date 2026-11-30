import { useState } from 'react';
import { v4 as uuid } from 'uuid';
import { Plus, Target as TargetIcon } from 'lucide-react';
import { useGoals, useAccounts } from '../hooks/useLiveData';
import { Card } from '../components/Card';
import { formatCurrency } from '../lib/money';
import { upsertGoal } from '../data/actions';
import type { FinancialGoal, GoalKind } from '../types/models';

function monthsBetween(a: Date, b: Date): number {
  return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()));
}

export function GoalsPage() {
  const goals = useGoals();
  const accounts = useAccounts();
  const [showForm, setShowForm] = useState(false);
  const active = goals.filter((g) => !g.isArchived);

  const totalMonthlyAllocated = active.reduce((a, g) => a + g.monthlyContributionCents, 0);

  return (
    <div className="space-y-4 max-w-[1200px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Financial Goals</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Money allocated to a goal is not counted toward any other goal simultaneously.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700">
          <Plus size={14} /> New goal
        </button>
      </div>

      <Card className="p-4 text-sm text-slate-500">Total monthly contribution committed across all goals: <strong className="tnum">{formatCurrency(totalMonthlyAllocated)}</strong></Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {active.map((g) => {
          const pct = g.targetCents > 0 ? Math.min(100, (g.currentCents / g.targetCents) * 100) : 0;
          const remaining = Math.max(0, g.targetCents - g.currentCents);
          const monthsToTarget = g.monthlyContributionCents > 0 ? Math.ceil(remaining / g.monthlyContributionCents) : null;
          const requiredMonthly = g.targetDate ? Math.ceil(remaining / monthsBetween(new Date(), new Date(g.targetDate))) : null;

          return (
            <Card key={g.id} className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TargetIcon size={16} className="text-blue-600" />
                  <p className="font-medium text-slate-800 dark:text-slate-100">{g.name}</p>
                </div>
                <span className="text-xs text-slate-400 capitalize">{g.kind.replace(/_/g, ' ')}</span>
              </div>
              <div className="mt-3 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-blue-600" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-xs text-slate-500 mt-1">{formatCurrency(g.currentCents)} of {formatCurrency(g.targetCents)} ({pct.toFixed(0)}%)</p>
              <div className="mt-3 text-sm space-y-1 text-slate-600 dark:text-slate-300">
                <p>Monthly contribution: <strong className="tnum">{formatCurrency(g.monthlyContributionCents)}</strong></p>
                {g.targetDate && <p>Target date: {g.targetDate}</p>}
                {monthsToTarget != null && <p>At current rate: ~{monthsToTarget} month(s) to reach goal.</p>}
                {requiredMonthly != null && requiredMonthly > g.monthlyContributionCents && (
                  <p className="text-amber-600 dark:text-amber-400">
                    To hit the target date, ~{formatCurrency(requiredMonthly)}/month is required (funding gap: {formatCurrency(requiredMonthly - g.monthlyContributionCents)}/mo).
                  </p>
                )}
              </div>
            </Card>
          );
        })}
        {active.length === 0 && <Card className="p-6 col-span-2 text-sm text-slate-400">No goals yet. Common starting points: Emergency Fund, Home Down Payment (Oakville/Milton), Long-Term Investment, Net Worth ($2–3M by 40).</Card>}
      </div>

      {showForm && <AddGoalForm accounts={accounts} onClose={() => setShowForm(false)} />}
    </div>
  );
}

function AddGoalForm({ accounts, onClose }: { accounts: { id: string; name: string }[]; onClose: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GoalKind>('custom');
  const [target, setTarget] = useState('');
  const [current, setCurrent] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [monthly, setMonthly] = useState('');
  const [linkedAccount, setLinkedAccount] = useState('');

  const save = async () => {
    if (!name || !target) return;
    const goal: FinancialGoal = {
      id: uuid(),
      name,
      kind,
      targetCents: Math.round(parseFloat(target) * 100),
      currentCents: Math.round(parseFloat(current || '0') * 100),
      targetDate: targetDate || null,
      monthlyContributionCents: Math.round(parseFloat(monthly || '0') * 100),
      priority: 1,
      linkedAccountId: linkedAccount || null,
      isArchived: false,
      createdAt: new Date().toISOString(),
    };
    await upsertGoal(goal);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <Card className="max-w-md w-full p-5">
        <h3 className="font-semibold mb-3">New financial goal</h3>
        <div className="space-y-3">
          <input className="input" placeholder="Goal name" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="input" value={kind} onChange={(e) => setKind(e.target.value as GoalKind)}>
            <option value="emergency_fund">Emergency Fund</option>
            <option value="home_down_payment">Home Down Payment</option>
            <option value="long_term_investment">Long-Term Investment</option>
            <option value="net_worth">Net Worth</option>
            <option value="custom">Custom</option>
          </select>
          <input className="input" placeholder="Target amount" value={target} onChange={(e) => setTarget(e.target.value)} />
          <input className="input" placeholder="Current amount" value={current} onChange={(e) => setCurrent(e.target.value)} />
          <input type="date" className="input" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          <input className="input" placeholder="Monthly contribution" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
          <select className="input" value={linkedAccount} onChange={(e) => setLinkedAccount(e.target.value)}>
            <option value="">No linked account</option>
            {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
          </select>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700">Cancel</button>
          <button onClick={save} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white">Save</button>
        </div>
      </Card>
    </div>
  );
}
