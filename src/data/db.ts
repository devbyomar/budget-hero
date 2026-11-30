/**
 * Finance HQ persistence layer — IndexedDB via Dexie.
 *
 * Data storage architecture:
 * - All financial data lives in the browser's IndexedDB (database name
 *   "finance-hq"). Nothing is sent to a server; this is a local-first app.
 * - IndexedDB is NOT encrypted by the browser. If the user clears site
 *   data/storage, or uses a different browser/profile, the data is lost.
 *   Use Settings > Backup to export a JSON file regularly.
 * - Schema is versioned (`schemaVersion` in FinancialProfile + Dexie's own
 *   version chain) so future releases can migrate data safely.
 */
import Dexie, { type EntityTable } from 'dexie';
import type {
  Account,
  Category,
  Transaction,
  CategorizationRule,
  MonthlyBudget,
  IncomeSource,
  BonusRecord,
  RecurringBill,
  FinancialGoal,
  ImportBatch,
  BalanceSnapshot,
  RentalPropertyProfile,
  FinancialProfile,
  DismissedInsight,
} from '../types/models';

export class FinanceHQDatabase extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  rules!: EntityTable<CategorizationRule, 'id'>;
  budgets!: EntityTable<MonthlyBudget, 'id'>;
  incomeSources!: EntityTable<IncomeSource, 'id'>;
  bonuses!: EntityTable<BonusRecord, 'id'>;
  bills!: EntityTable<RecurringBill, 'id'>;
  goals!: EntityTable<FinancialGoal, 'id'>;
  imports!: EntityTable<ImportBatch, 'id'>;
  snapshots!: EntityTable<BalanceSnapshot, 'id'>;
  rentalProperties!: EntityTable<RentalPropertyProfile, 'id'>;
  profile!: EntityTable<FinancialProfile, 'id'>;
  dismissedInsights!: EntityTable<DismissedInsight, 'id'>;

  constructor() {
    super('finance-hq');
    this.version(1).stores({
      accounts: 'id, type, ownership, isArchived',
      categories: 'id, group, parentId, isArchived',
      transactions: 'id, date, accountId, categoryId, type, reviewStatus, importBatchId, fingerprint, owner',
      rules: 'id, categoryId, priority',
      budgets: 'id, [year+month]',
      incomeSources: 'id, isActive',
      bonuses: 'id',
      bills: 'id, categoryId, isDismissed',
      goals: 'id, kind, isArchived',
      imports: 'id, importedAt, reversed',
      snapshots: 'id, accountId, date',
      rentalProperties: 'id',
      profile: 'id',
      dismissedInsights: 'id, insightKey',
    });
    this.version(2).stores({
      categories: 'id, group, parentId, isArchived, sortOrder',
      transactions: 'id, date, accountId, categoryId, type, reviewStatus, importBatchId, fingerprint, owner',
      rules: 'id, categoryId, priority',
      budgets: 'id, [year+month]',
      incomeSources: 'id, isActive',
      bonuses: 'id',
      bills: 'id, categoryId, isDismissed',
      goals: 'id, kind, isArchived',
      imports: 'id, importedAt, reversed',
      snapshots: 'id, accountId, date',
      rentalProperties: 'id',
      profile: 'id',
      dismissedInsights: 'id, insightKey',
    });
  }
}

export const db = new FinanceHQDatabase();
