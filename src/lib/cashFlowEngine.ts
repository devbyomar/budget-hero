/**
 * Cash flow forecasting. Combines confirmed account balances, scheduled
 * income, recurring bills, and historical variable-spending averages to
 * project a daily cash balance curve. Forecasted days are explicitly
 * flagged `isForecast: true` so the UI never confuses projection with fact.
 */
import type { Account, IncomeSource, RecurringBill, MonthlyBudget, Transaction } from '../types/models';
import { generatePayDates } from './incomeEngine';
import { sumCents } from './money';

export interface ForecastDay {
  date: string;
  isForecast: boolean;
  incomeCents: number;
  billsCents: number;
  variableSpendCents: number;
  netChangeCents: number;
  balanceCents: number | null; // null if no starting balance available
}

export interface ForecastResult {
  days: ForecastDay[];
  startingBalanceKnown: boolean;
  safeToSpendCents: number | null;
  shortfallDates: string[];
}

export function forecastCashFlow(params: {
  horizonDays: number;
  accounts: Account[];
  incomeSources: IncomeSource[];
  bills: RecurringBill[];
  currentMonthBudget: MonthlyBudget | null;
  recentTransactions: Transaction[]; // last ~90 days, for variable-spend averages
  protectedSavingsCents: number; // savings/investment allocations to exclude from "safe to spend"
}): ForecastResult {
  const { horizonDays, accounts, incomeSources, bills, recentTransactions, protectedSavingsCents } = params;

  const liquidAccounts = accounts.filter((a) => a.isAsset && (a.type === 'checking' || a.type === 'savings' || a.type === 'cash'));
  const knownBalances = liquidAccounts.filter((a) => a.currentBalanceCents !== null);
  const startingBalanceKnown = knownBalances.length > 0 && knownBalances.length === liquidAccounts.length && liquidAccounts.length > 0;
  let runningBalance: number | null = startingBalanceKnown
    ? sumCents(knownBalances.map((a) => a.currentBalanceCents as number))
    : null;

  // Daily average variable discretionary spend from recent actuals (last 90 days).
  const discretionarySpend = recentTransactions.filter((t) => t.type === 'expense' && t.essential === false);
  const avgDailyDiscretionaryCents =
    discretionarySpend.length > 0
      ? Math.round(sumCents(discretionarySpend.map((t) => Math.abs(t.amountCents))) / 90)
      : 0;

  const today = new Date();
  const days: ForecastDay[] = [];
  const shortfallDates: string[] = [];

  for (let i = 0; i < horizonDays; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const dateStr = d.toISOString().slice(0, 10);

    let incomeCents = 0;
    for (const source of incomeSources.filter((s) => s.isActive)) {
      const matches = generatePayDates(source, d, d);
      if (matches.length > 0) incomeCents += source.netAmountCents;
    }

    let billsCents = 0;
    for (const bill of bills.filter((b) => !b.isDismissed)) {
      if (bill.nextExpectedDate === dateStr) billsCents += bill.expectedAmountCents;
    }

    const variableSpendCents = i === 0 ? 0 : avgDailyDiscretionaryCents;
    const netChangeCents = incomeCents - billsCents - variableSpendCents;

    if (runningBalance !== null) {
      runningBalance += netChangeCents;
      if (runningBalance < 0) shortfallDates.push(dateStr);
    }

    days.push({
      date: dateStr,
      isForecast: i > 0,
      incomeCents,
      billsCents,
      variableSpendCents,
      netChangeCents,
      balanceCents: runningBalance,
    });
  }

  const safeToSpendCents =
    runningBalance !== null ? Math.max(0, runningBalance - protectedSavingsCents) : null;

  return { days, startingBalanceKnown, safeToSpendCents, shortfallDates };
}
