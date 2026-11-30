/**
 * First-run initialization. Populates editable defaults from the user's
 * stated financial profile. NEVER creates fabricated transactions —
 * the ledger starts empty and is populated only by manual entry or import.
 */
import { v4 as uuid } from 'uuid';
import { db } from './db';
import { buildDefaultCategories } from './defaultCategories';
import { buildDefaultRules } from './defaultRules';
import { dollarsToCents } from '../lib/money';
import type { FinancialProfile, IncomeSource, RentalPropertyProfile, Account, MonthlyBudget } from '../types/models';
import { recommendBudgetFromProfile } from '../lib/budgetEngine';

export const SCHEMA_VERSION = 1;

export async function ensureInitialized(): Promise<void> {
  const existing = await db.profile.get('singleton');
  if (existing) return;

  await db.transaction(
    'rw',
    [db.profile, db.categories, db.rules, db.incomeSources, db.rentalProperties, db.accounts, db.budgets],
    async () => {
      // --- Categories ---
      const categories = buildDefaultCategories();
      await db.categories.bulkAdd(categories);

      const findChild = (name: string): string | null => {
        const c = categories.find((cat) => cat.name.toLowerCase() === name.toLowerCase());
        return c ? c.id : null;
      };

      // --- Rules ---
      const rules = buildDefaultRules(findChild);
      await db.rules.bulkAdd(rules);

      // --- Income sources (biweekly, salary change effective Oct 2026) ---
      const incomeSources: IncomeSource[] = [
        {
          id: uuid(),
          name: 'Manulife Employment Income (prior rate)',
          frequency: 'biweekly',
          netAmountCents: dollarsToCents(3198),
          effectiveDate: '2000-01-01',
          anchorPayDate: null,
          isActive: false,
          notes: 'Historical net biweekly pay prior to the Oct 2026 increase. Confirm exact pay dates in Settings.',
        },
        {
          id: uuid(),
          name: 'Manulife Employment Income',
          frequency: 'biweekly',
          netAmountCents: dollarsToCents(3480),
          effectiveDate: '2026-10-01',
          anchorPayDate: null,
          isActive: true,
          notes: 'Estimated effective date (approximately October 2026). Confirm exact pay dates in Settings — biweekly schedules are not assumed to be exactly two pays per calendar month.',
        },
      ];
      await db.incomeSources.bulkAdd(incomeSources);

      // --- Rental property ---
      const rental: RentalPropertyProfile = {
        id: uuid(),
        name: 'Port Dover Rental Property',
        location: 'Port Dover, Ontario',
        monthlyRentalIncomeExpectedCents: dollarsToCents(2500),
        maintenanceReserveTargetCents: dollarsToCents(1500),
      };
      await db.rentalProperties.add(rental);

      // --- Starter accounts (balances left null — never fabricated) ---
      const accounts: Account[] = [
        {
          id: uuid(),
          name: 'Primary Checking',
          type: 'checking',
          ownership: 'personal',
          currency: 'CAD',
          currentBalanceCents: null,
          isArchived: false,
          isAsset: true,
          createdAt: new Date().toISOString(),
          notes: 'Update your real balance in Accounts & Net Worth.',
        },
        {
          id: uuid(),
          name: 'Primary Credit Card',
          type: 'credit_card',
          ownership: 'personal',
          currency: 'CAD',
          currentBalanceCents: null,
          isArchived: false,
          isAsset: false,
          createdAt: new Date().toISOString(),
        },
        {
          id: uuid(),
          name: 'Port Dover Rental — Mortgage',
          type: 'mortgage',
          ownership: 'rental_property',
          currency: 'CAD',
          currentBalanceCents: null,
          isArchived: false,
          isAsset: false,
          createdAt: new Date().toISOString(),
        },
      ];
      await db.accounts.bulkAdd(accounts);

      // --- Proposed (provisional, unapproved) budget for current month ---
      const now = new Date();
      const provisional = recommendBudgetFromProfile(now.getFullYear(), now.getMonth() + 1, categories);
      const budget: MonthlyBudget = provisional;
      await db.budgets.add(budget);

      // --- Profile ---
      const profile: FinancialProfile = {
        id: 'singleton',
        country: 'Canada',
        province: 'Ontario',
        currency: 'CAD',
        employer: 'Manulife',
        annualGrossIncomeCents: dollarsToCents(115000),
        payFrequency: 'biweekly',
        rentalPropertyEnabled: true,
        theme: 'system',
        sidebarCollapsed: false,
        demoModeEnabled: false,
        onboardingComplete: false,
        schemaVersion: SCHEMA_VERSION,
      };
      await db.profile.add(profile);
    }
  );
}
