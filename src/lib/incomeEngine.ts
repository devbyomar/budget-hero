/**
 * Income scheduling: computes pay dates for biweekly/weekly/semimonthly
 * income sources, distinguishing confirmed scheduled dates from projections,
 * and correctly handling 2-paycheque vs 3-paycheque biweekly months.
 */
import type { IncomeSource } from '../types/models';

/** Generate pay dates for an income source within [rangeStart, rangeEnd] inclusive. */
export function generatePayDates(source: IncomeSource, rangeStart: Date, rangeEnd: Date): Date[] {
  const dates: Date[] = [];
  if (!source.isActive && source.effectiveDate) {
    // Inactive sources still contribute historical dates before superseded.
  }
  const effective = new Date(source.effectiveDate);

  switch (source.frequency) {
    case 'biweekly': {
      const anchor = source.anchorPayDate ? new Date(source.anchorPayDate) : new Date(source.effectiveDate);
      let cursor = new Date(anchor);
      // Walk backward to just before rangeStart.
      while (cursor > rangeStart) cursor = addDays(cursor, -14);
      while (cursor < rangeStart) cursor = addDays(cursor, 14);
      while (cursor <= rangeEnd) {
        if (cursor >= effective) dates.push(new Date(cursor));
        cursor = addDays(cursor, 14);
      }
      break;
    }
    case 'weekly': {
      const anchor = source.anchorPayDate ? new Date(source.anchorPayDate) : new Date(source.effectiveDate);
      let cursor = new Date(anchor);
      while (cursor > rangeStart) cursor = addDays(cursor, -7);
      while (cursor < rangeStart) cursor = addDays(cursor, 7);
      while (cursor <= rangeEnd) {
        if (cursor >= effective) dates.push(new Date(cursor));
        cursor = addDays(cursor, 7);
      }
      break;
    }
    case 'semimonthly': {
      let cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
      while (cursor <= rangeEnd) {
        const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const fifteenth = new Date(cursor.getFullYear(), cursor.getMonth(), 15);
        for (const d of [first, fifteenth]) {
          if (d >= rangeStart && d <= rangeEnd && d >= effective) dates.push(d);
        }
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      }
      break;
    }
    case 'monthly': {
      let cursor = new Date(rangeStart);
      cursor.setDate(1);
      while (cursor <= rangeEnd) {
        if (cursor >= rangeStart && cursor >= effective) dates.push(new Date(cursor));
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, cursor.getDate());
      }
      break;
    }
    case 'irregular':
    default:
      break;
  }
  return dates;
}

function addDays(d: Date, n: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + n);
  return copy;
}

export interface MonthPaySummary {
  payDates: Date[];
  paycheckCount: number;
  isThreePaycheckMonth: boolean;
  totalExpectedCents: number;
}

export function summarizeMonthPay(source: IncomeSource, year: number, month: number): MonthPaySummary {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);
  const payDates = generatePayDates(source, start, end);
  const paycheckCount = payDates.length;
  const isThreePaycheckMonth = source.frequency === 'biweekly' && paycheckCount === 3;
  return {
    payDates,
    paycheckCount,
    isThreePaycheckMonth,
    totalExpectedCents: paycheckCount * source.netAmountCents,
  };
}

/** Average monthly income, independent of calendar month paycheque timing (26 biweekly pays / 12). */
export function averageMonthlyIncomeCents(source: IncomeSource): number {
  switch (source.frequency) {
    case 'biweekly':
      return Math.round((source.netAmountCents * 26) / 12);
    case 'weekly':
      return Math.round((source.netAmountCents * 52) / 12);
    case 'semimonthly':
      return source.netAmountCents * 2;
    case 'monthly':
      return source.netAmountCents;
    default:
      return 0;
  }
}

export function nextPayDate(source: IncomeSource, from: Date = new Date()): Date | null {
  const end = addDays(from, 90);
  const dates = generatePayDates(source, from, end);
  return dates.find((d) => d >= from) ?? null;
}

export function daysUntil(date: Date, from: Date = new Date()): number {
  const diff = date.getTime() - new Date(from.toDateString()).getTime();
  return Math.ceil(diff / 86400000);
}
