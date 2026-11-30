import { Lightbulb, Eye } from 'lucide-react';
import { Card } from '../components/Card';
import { useAppState } from '../state/AppStateContext';
import { useCategories, useTransactionsForMonth, usePreviousMonthTransactions, useMonthlyBudget, useDismissedInsights } from '../hooks/useLiveData';
import { generateInsights } from '../lib/insightsEngine';
import { db } from '../data/db';
import { v4 as uuid } from 'uuid';

export function InsightsPage() {
  const { year, month } = useAppState();
  const categories = useCategories();
  const txs = useTransactionsForMonth(year, month);
  const prevTxs = usePreviousMonthTransactions(year, month);
  const budget = useMonthlyBudget(year, month);
  const dismissed = useDismissedInsights();
  const dismissedKeys = new Set(dismissed.map((d) => d.insightKey));

  const now = new Date();
  const daysInMonth = new Date(year, month, 0).getDate();
  const daysElapsed = year === now.getFullYear() && month === now.getMonth() + 1 ? now.getDate() : daysInMonth;

  const all = generateInsights({ categories, currentMonthTransactions: txs, previousMonthTransactions: prevTxs, budget: budget ?? null, daysElapsed, daysInMonth });
  const visible = all.filter((i) => !dismissedKeys.has(i.key));

  const dismiss = async (key: string) => {
    await db.dismissedInsights.add({ id: uuid(), insightKey: key, dismissedAt: new Date().toISOString() });
  };

  return (
    <div className="space-y-4 max-w-[1000px]">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">Financial Insights</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Evidence-based observations and recommendations — never generic advice.</p>
      </div>

      {visible.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-400">
          No insights right now. As you add more transactions and approve a budget, Finance HQ will surface evidence-based observations here.
        </Card>
      )}

      <div className="space-y-3">
        {visible.map((insight) => (
          <Card key={insight.key} className="p-5">
            <div className="flex items-start gap-3">
              <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${insight.kind === 'recommendation' ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/10' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}>
                {insight.kind === 'recommendation' ? <Lightbulb size={16} /> : <Eye size={16} />}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-slate-800 dark:text-slate-100">{insight.title}</p>
                  <span className="text-[10px] uppercase tracking-wide text-slate-400">{insight.kind} · {insight.confidence} confidence</span>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{insight.evidence}</p>
                <p className="text-xs text-slate-400 mt-1">{insight.whyItMatters}</p>
                {insight.suggestedAction && <p className="text-sm text-blue-600 dark:text-blue-400 mt-2">Suggested action: {insight.suggestedAction}</p>}
                {insight.estimatedImpact && <p className="text-xs text-slate-400 mt-1">Estimated impact: {insight.estimatedImpact}</p>}
                <button onClick={() => dismiss(insight.key)} className="text-xs text-slate-400 hover:text-slate-600 mt-2 underline">Dismiss</button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
