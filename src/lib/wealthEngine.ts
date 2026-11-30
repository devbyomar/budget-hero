/**
 * Net worth, savings rate, and rental property cash-flow calculations.
 * Denominators/numerators are explicit per requirement #15.
 */
import type { Account, Transaction } from '../types/models';
import { sumCents } from './money';

export function totalAssetsCents(accounts: Account[]): number {
  return sumCents(accounts.filter((a) => a.isAsset && a.currentBalanceCents !== null).map((a) => a.currentBalanceCents as number));
}

export function totalLiabilitiesCents(accounts: Account[]): number {
  return sumCents(accounts.filter((a) => !a.isAsset && a.currentBalanceCents !== null).map((a) => Math.abs(a.currentBalanceCents as number)));
}

export function netWorthCents(accounts: Account[]): number {
  return totalAssetsCents(accounts) - totalLiabilitiesCents(accounts);
}

/**
 * Personal savings rate = (personal savings + investment contributions) / net employment income received.
 * Employer-inclusive rate additionally adds employer RPP/GSOP contributions to BOTH numerator and
 * denominator is intentionally NOT done (employer contributions are not spendable income) —
 * instead they are shown as a separate "combined wealth-building contribution" figure.
 */
export function computeSavingsRate(transactions: Transaction[]): {
  netIncomeCents: number;
  personalContributionCents: number;
  personalSavingsRatePct: number;
} {
  const income = transactions.filter((t) => t.type === 'employment_income' || t.type === 'rental_income' || t.type === 'other_income' || t.type === 'interest_income');
  const netIncomeCents = sumCents(income.map((t) => t.amountCents));
  const contributions = transactions.filter((t) => t.type === 'savings_contribution' || t.type === 'investment_contribution');
  const personalContributionCents = sumCents(contributions.map((t) => Math.abs(t.amountCents)));
  const personalSavingsRatePct = netIncomeCents > 0 ? (personalContributionCents / netIncomeCents) * 100 : 0;
  return { netIncomeCents, personalContributionCents, personalSavingsRatePct };
}

export interface RentalCashFlow {
  grossRentalIncomeCents: number;
  operatingExpensesCents: number;
  netOperatingIncomeCents: number;
  debtServicingCents: number;
  netRentalCashFlowCents: number;
}

const OPERATING_EXPENSE_CATEGORY_NAMES = new Set([
  'property tax',
  'condo / maintenance fees',
  'home insurance',
  'repairs & maintenance',
  'household supplies',
  'utilities',
  'rental property expenses',
]);

export function computeRentalCashFlow(transactions: Transaction[], categoryNameById: Map<string, string>): RentalCashFlow {
  const rentalTx = transactions.filter((t) => t.owner === 'rental_property');
  const grossRentalIncomeCents = sumCents(rentalTx.filter((t) => t.type === 'rental_income').map((t) => t.amountCents));

  const debtServicingCents = sumCents(
    rentalTx.filter((t) => t.type === 'debt_payment' || (t.categoryId && categoryNameById.get(t.categoryId)?.toLowerCase() === 'mortgage'))
      .map((t) => Math.abs(t.amountCents))
  );

  const operatingExpensesCents = sumCents(
    rentalTx
      .filter((t) => t.type === 'expense' && t.categoryId && OPERATING_EXPENSE_CATEGORY_NAMES.has(categoryNameById.get(t.categoryId)?.toLowerCase() ?? ''))
      .map((t) => Math.abs(t.amountCents))
  );

  const netOperatingIncomeCents = grossRentalIncomeCents - operatingExpensesCents;
  const netRentalCashFlowCents = netOperatingIncomeCents - debtServicingCents;

  return { grossRentalIncomeCents, operatingExpensesCents, netOperatingIncomeCents, debtServicingCents, netRentalCashFlowCents };
}
