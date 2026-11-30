/**
 * Financial insights engine. Produces evidence-based observations and
 * recommendations from actual transaction/budget data only — never
 * fabricates figures. Each insight is dismissible (tracked via
 * DismissedInsight records, keyed by a deterministic `insightKey`).
 */
import type { Category, MonthlyBudget, Transaction } from '../types/models';
import { budgetStatusFor, computeCategoryActuals, projectMonthEndSpend } from './budgetEngine';
import { formatCurrency } from './money';

export type InsightKind = 'observation' | 'recommendation';

export interface Insight {
  key: string;
  kind: InsightKind;
  title: string;
  evidence: string;
  whyItMatters: string;
  estimatedImpact: string | null;
  suggestedAction: string | null;
  confidence: 'low' | 'medium' | 'high';
}

const PROTECTED_CATEGORY_NAMES = new Set(['financial support to parents', 'personal rent', 'groceries']);

export function generateInsights(params: {
  categories: Category[];
  currentMonthTransactions: Transaction[];
  previousMonthTransactions: Transaction[];
  budget: MonthlyBudget | null;
  daysElapsed: number;
  daysInMonth: number;
}): Insight[] {
  const { categories, currentMonthTransactions, previousMonthTransactions, budget, daysElapsed, daysInMonth } = params;
  const insights: Insight[] = [];
  const catById = new Map(categories.map((c) => [c.id, c]));

  const actuals = computeCategoryActuals(currentMonthTransactions, previousMonthTransactions);

  for (const [categoryId, data] of actuals) {
    const cat = catById.get(categoryId);
    if (!cat) continue;
    const isProtected = PROTECTED_CATEGORY_NAMES.has(cat.name.toLowerCase());

    // Month-over-month increase observation.
    if (data.previousMonthActualCents > 0) {
      const changePct = ((data.actualCents - data.previousMonthActualCents) / data.previousMonthActualCents) * 100;
      if (changePct >= 20 && data.actualCents > 2000) {
        insights.push({
          key: `mom_increase_${categoryId}`,
          kind: 'observation',
          title: `${cat.name} spending is up ${changePct.toFixed(0)}% vs last month`,
          evidence: `This month: ${formatCurrency(data.actualCents)} across ${data.transactionCount} transaction(s). Last month: ${formatCurrency(data.previousMonthActualCents)}.`,
          whyItMatters: 'A significant month-over-month increase may indicate a one-off event or a new recurring pattern worth reviewing.',
          estimatedImpact: formatCurrency(data.actualCents - data.previousMonthActualCents),
          suggestedAction: isProtected ? null : `Review recent ${cat.name} transactions to confirm this is expected.`,
          confidence: 'high',
        });
      }
    }

    // Budget line projection.
    const line = budget?.lines.find((l) => l.categoryId === categoryId);
    if (line && line.plannedCents > 0) {
      const projected = projectMonthEndSpend(data.actualCents, daysElapsed, daysInMonth);
      const status = budgetStatusFor(projected, line.plannedCents);
      if (status === 'over_budget' && daysElapsed < daysInMonth) {
        insights.push({
          key: `projected_overspend_${categoryId}`,
          kind: 'recommendation',
          title: `${cat.name} is on pace to exceed its budget`,
          evidence: `${formatCurrency(data.actualCents)} spent in ${daysElapsed} of ${daysInMonth} days. Projected month-end: ${formatCurrency(projected)} vs budget of ${formatCurrency(line.plannedCents)}.`,
          whyItMatters: 'Catching this mid-month leaves time to adjust spending or reallocate the budget.',
          estimatedImpact: formatCurrency(projected - line.plannedCents),
          suggestedAction: isProtected
            ? 'This is an essential category — consider reallocating budget from a discretionary category rather than reducing it.'
            : `Consider reducing discretionary ${cat.name} purchases for the rest of the month, or reallocate budget.`,
          confidence: daysElapsed >= 7 ? 'high' : 'medium',
        });
      }
    }
  }

  return insights;
}
