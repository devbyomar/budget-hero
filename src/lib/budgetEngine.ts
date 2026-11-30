/**
 * Zero-based budget recommendation and status calculation engine.
 * Centralized here so dashboard, budget page, and insights all use the
 * same math (deterministic aggregation requirement).
 */
import { v4 as uuid } from 'uuid';
import { dollarsToCents, sumCents, percentOf } from './money';
import type { Category, MonthlyBudget, BudgetCategoryLine, Transaction, BudgetStatus } from '../types/models';

/** Known recurring obligations from the user's stated profile (dollars). */
export const KNOWN_FIXED_OBLIGATIONS_DOLLARS: Record<string, number> = {
  'Personal Rent': 1790.24,
  'Financial Support to Parents': 2500,
  // Phone / Insurance are represented generically; exact category match below.
};

export const ESTIMATED_MONTHLY_AMOUNTS_DOLLARS: Record<string, number> = {
  'Personal Rent': 1790.24,
  'Financial Support to Parents': 2500,
  Utilities: 0, // unknown until real data exists — left at 0, not fabricated
};

const PHONE_BILL_DOLLARS = 83;
// Insurance (~$40/month) is subject to confirmation per the user's profile and
// is intentionally left out of auto-seeded amounts until confirmed.

/**
 * Build a provisional, clearly-labeled recommended budget for a given month.
 * Only categories with confirmed recurring obligations get non-zero
 * suggestions; everything else starts at $0 until real transaction history
 * exists (see `recommendBudgetFromHistory`).
 */
export function recommendBudgetFromProfile(year: number, month: number, categories: Category[]): MonthlyBudget {
  const byName = (name: string) => categories.find((c) => c.name.toLowerCase() === name.toLowerCase());

  const lines: BudgetCategoryLine[] = [];
  const push = (categoryName: string, dollars: number, locked = false) => {
    const cat = byName(categoryName);
    if (!cat) return;
    lines.push({ categoryId: cat.id, plannedCents: dollarsToCents(dollars), rolloverCents: 0, locked });
  };

  push('Personal Rent', 1790.24, true);
  push('Financial Support to Parents', 2500, true);
  push('Mobile/Phone', PHONE_BILL_DOLLARS); // may not exist as a category name; safe no-op if missing
  push('Household Supplies', 0);
  push('Groceries', 0);
  push('TFSA', 0);
  push('RRSP', 0);

  // Ensure every leaf category has at least a $0 line so the budget table is complete.
  for (const cat of categories) {
    if (cat.parentId && !lines.find((l) => l.categoryId === cat.id)) {
      lines.push({ categoryId: cat.id, plannedCents: 0, rolloverCents: 0, locked: false });
    }
  }

  return {
    id: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
    mode: 'recommended',
    approved: false,
    lines,
    rolloverEnabled: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export interface CategoryActuals {
  categoryId: ID_;
  actualCents: number;
  previousMonthActualCents: number;
  transactionCount: number;
}
type ID_ = string;

export function computeCategoryActuals(
  transactions: Transaction[],
  previousMonthTransactions: Transaction[]
): Map<string, CategoryActuals> {
  const map = new Map<string, CategoryActuals>();
  const relevantTypes = new Set(['expense', 'debt_payment']);

  const accumulate = (txs: Transaction[], key: 'actualCents' | 'previousMonthActualCents') => {
    for (const tx of txs) {
      if (!tx.categoryId) continue;
      if (!relevantTypes.has(tx.type)) continue;
      if (tx.splitParentId) continue; // split children counted individually, parent excluded by caller
      const existing = map.get(tx.categoryId) ?? {
        categoryId: tx.categoryId,
        actualCents: 0,
        previousMonthActualCents: 0,
        transactionCount: 0,
      };
      existing[key] += Math.abs(tx.amountCents);
      if (key === 'actualCents') existing.transactionCount += 1;
      map.set(tx.categoryId, existing);
    }
  };

  accumulate(transactions, 'actualCents');
  accumulate(previousMonthTransactions, 'previousMonthActualCents');
  return map;
}

export function budgetStatusFor(actualCents: number, plannedCents: number): BudgetStatus {
  if (plannedCents <= 0) return actualCents > 0 ? 'over_budget' : 'on_track';
  const pct = percentOf(actualCents, plannedCents);
  if (pct > 100) return 'over_budget';
  if (pct >= 100) return 'reached';
  if (pct >= 80) return 'approaching_limit';
  return 'on_track';
}

/** Projected month-end spend using simple run-rate based on days elapsed. */
export function projectMonthEndSpend(actualCents: number, daysElapsed: number, daysInMonth: number): number {
  if (daysElapsed <= 0) return actualCents;
  const dailyRate = actualCents / daysElapsed;
  return Math.round(dailyRate * daysInMonth);
}

export function totalPlanned(budget: MonthlyBudget): number {
  return sumCents(budget.lines.map((l) => l.plannedCents + l.rolloverCents));
}

export function copyBudgetToMonth(source: MonthlyBudget, year: number, month: number): MonthlyBudget {
  return {
    id: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
    mode: 'manual',
    approved: false,
    lines: source.lines.map((l) => ({ ...l, rolloverCents: 0 })),
    rolloverEnabled: source.rolloverEnabled,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function emptyBudget(year: number, month: number, categories: Category[]): MonthlyBudget {
  return {
    id: `${year}-${String(month).padStart(2, '0')}`,
    year,
    month,
    mode: 'manual',
    approved: false,
    lines: categories.filter((c) => c.parentId).map((c) => ({ categoryId: c.id, plannedCents: 0, rolloverCents: 0, locked: false })),
    rolloverEnabled: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function newGoalId(): string {
  return uuid();
}
