/**
 * Live-query hooks over Dexie. Centralizing these keeps every page's
 * financial math fed by the exact same source of truth.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import type { Transaction } from '../types/models';

export function useAccounts() {
  return useLiveQuery(() => db.accounts.toArray(), []) ?? [];
}

export function useCategories() {
  return useLiveQuery(() => db.categories.orderBy('sortOrder').toArray(), []) ?? [];
}

export function useRules() {
  return useLiveQuery(() => db.rules.toArray(), []) ?? [];
}

export function useProfile() {
  return useLiveQuery(() => db.profile.get('singleton'), []);
}

export function useIncomeSources() {
  return useLiveQuery(() => db.incomeSources.toArray(), []) ?? [];
}

export function useBonuses() {
  return useLiveQuery(() => db.bonuses.toArray(), []) ?? [];
}

export function useBills() {
  return useLiveQuery(() => db.bills.toArray(), []) ?? [];
}

export function useGoals() {
  return useLiveQuery(() => db.goals.toArray(), []) ?? [];
}

export function useImportBatches() {
  return useLiveQuery(() => db.imports.orderBy('importedAt').reverse().toArray(), []) ?? [];
}

export function useRentalProperties() {
  return useLiveQuery(() => db.rentalProperties.toArray(), []) ?? [];
}

export function useMonthlyBudget(year: number, month: number) {
  const id = `${year}-${String(month).padStart(2, '0')}`;
  return useLiveQuery(() => db.budgets.get(id), [id]);
}

export function useAllBudgets() {
  return useLiveQuery(() => db.budgets.toArray(), []) ?? [];
}

function monthRange(year: number, month: number): [string, string] {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDate = new Date(year, month, 0).getDate();
  const end = `${year}-${String(month).padStart(2, '0')}-${String(endDate).padStart(2, '0')}`;
  return [start, end];
}

export function useTransactionsForMonth(year: number, month: number): Transaction[] {
  const [start, end] = monthRange(year, month);
  return (
    useLiveQuery(
      () => db.transactions.where('date').between(start, end, true, true).toArray(),
      [start, end]
    ) ?? []
  );
}

export function usePreviousMonthTransactions(year: number, month: number): Transaction[] {
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  return useTransactionsForMonth(prevYear, prevMonth);
}

export function useAllTransactions(): Transaction[] {
  return useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), []) ?? [];
}

export function useRecentTransactions(days = 90): Transaction[] {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  return useLiveQuery(() => db.transactions.where('date').aboveOrEqual(cutoffStr).toArray(), [cutoffStr]) ?? [];
}

export function useDismissedInsights() {
  return useLiveQuery(() => db.dismissedInsights.toArray(), []) ?? [];
}
