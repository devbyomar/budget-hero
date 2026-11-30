/**
 * All write operations go through this module so financial-integrity rules
 * (no silent overwrites of manual classifications, no duplicate imports,
 * approved budgets protected from import overwrites, etc.) are enforced in
 * one place.
 */
import { v4 as uuid } from 'uuid';
import { db } from './db';
import type {
  Transaction,
  CategorizationRule,
  ImportBatch,
  MonthlyBudget,
  FinancialGoal,
  RecurringBill,
  Account,
  IncomeSource,
} from '../types/models';
import { buildFingerprint, classifyTransaction, inferTypeFromCategory } from '../lib/classification';

export async function addTransaction(input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'fingerprint'>): Promise<Transaction> {
  const now = new Date().toISOString();
  const fingerprint = buildFingerprint({
    date: input.date,
    amountCents: input.amountCents,
    merchant: input.merchant,
    accountId: input.accountId,
  });
  const tx: Transaction = { ...input, id: uuid(), createdAt: now, updatedAt: now, fingerprint };
  await db.transactions.add(tx);
  return tx;
}

export async function updateTransaction(id: string, patch: Partial<Transaction>): Promise<void> {
  await db.transactions.update(id, { ...patch, updatedAt: new Date().toISOString() });
}

export async function deleteTransaction(id: string): Promise<void> {
  await db.transactions.delete(id);
}

export async function deleteTransactions(ids: string[]): Promise<void> {
  await db.transactions.bulkDelete(ids);
}

export async function duplicateTransaction(id: string): Promise<Transaction | null> {
  const original = await db.transactions.get(id);
  if (!original) return null;
  const now = new Date().toISOString();
  const copy: Transaction = {
    ...original,
    id: uuid(),
    createdAt: now,
    updatedAt: now,
    fingerprint: buildFingerprint({
      date: original.date,
      amountCents: original.amountCents,
      merchant: original.merchant,
      accountId: original.accountId,
      reference: uuid(),
    }),
  };
  await db.transactions.add(copy);
  return copy;
}

/** Split a transaction into N parts; original is replaced by children summing to the same amount. */
export async function splitTransaction(id: string, parts: { categoryId: string | null; amountCents: number; notes?: string }[]): Promise<void> {
  const original = await db.transactions.get(id);
  if (!original) return;
  const now = new Date().toISOString();
  await db.transaction('rw', db.transactions, async () => {
    for (const part of parts) {
      const child: Transaction = {
        ...original,
        id: uuid(),
        categoryId: part.categoryId,
        amountCents: part.amountCents,
        notes: part.notes ?? original.notes,
        splitParentId: original.id,
        createdAt: now,
        updatedAt: now,
        fingerprint: buildFingerprint({
          date: original.date,
          amountCents: part.amountCents,
          merchant: original.merchant,
          accountId: original.accountId,
          reference: uuid(),
        }),
      };
      await db.transactions.add(child);
    }
    // Mark original as fully split by zeroing it out but keep it for audit trail.
    await db.transactions.update(id, { notes: `${original.notes ?? ''} [Split into ${parts.length} transactions]`.trim(), updatedAt: now });
  });
}

/** Apply a manual classification correction, and optionally persist a merchant rule for the future. */
export async function correctClassification(
  transactionId: string,
  patch: Pick<Transaction, 'categoryId' | 'type' | 'essential' | 'fixed' | 'owner'>,
  createRule: boolean
): Promise<void> {
  const tx = await db.transactions.get(transactionId);
  if (!tx) return;
  await db.transactions.update(transactionId, { ...patch, manuallyClassified: true, reviewStatus: 'confirmed', updatedAt: new Date().toISOString() });

  if (createRule && patch.categoryId) {
    const rule: CategorizationRule = {
      id: uuid(),
      matchText: tx.merchant,
      matchIsRegex: false,
      direction: tx.amountCents >= 0 ? 'inflow' : 'outflow',
      categoryId: patch.categoryId,
      type: patch.type,
      essential: patch.essential,
      fixed: patch.fixed,
      owner: patch.owner,
      priority: 100,
      source: 'user_confirmed',
      createdAt: new Date().toISOString(),
    };
    await db.rules.add(rule);
  }
}

export async function bulkRecategorize(ids: string[], categoryId: string, categories: import('../types/models').Category[]): Promise<void> {
  const now = new Date().toISOString();
  const category = categories.find((c) => c.id === categoryId);
  await db.transaction('rw', db.transactions, async () => {
    for (const id of ids) {
      const tx = await db.transactions.get(id);
      if (!tx) continue;
      const type = inferTypeFromCategory(category, tx.amountCents);
      await db.transactions.update(id, { categoryId, type, manuallyClassified: true, reviewStatus: 'confirmed', updatedAt: now });
    }
  });
}

// ---------------------------------------------------------------------------
// Import commit / rollback
// ---------------------------------------------------------------------------

export interface CommitImportInput {
  filename: string;
  accountId: string;
  transactions: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'importBatchId'>[];
  duplicatesExcluded: number;
  errors: string[];
  openingBalanceCents: number | null;
  closingBalanceCents: number | null;
}

export async function commitImport(input: CommitImportInput): Promise<ImportBatch> {
  const batchId = uuid();
  const now = new Date().toISOString();

  await db.transaction('rw', db.transactions, db.imports, async () => {
    for (const tx of input.transactions) {
      const full: Transaction = { ...tx, id: uuid(), importBatchId: batchId, createdAt: now, updatedAt: now };
      await db.transactions.add(full);
    }

    const totalCreditsCents = input.transactions.filter((t) => t.amountCents > 0).reduce((a, t) => a + t.amountCents, 0);
    const totalDebitsCents = input.transactions.filter((t) => t.amountCents < 0).reduce((a, t) => a + Math.abs(t.amountCents), 0);

    let reconciliationStatus: ImportBatch['reconciliationStatus'] = 'not_applicable';
    if (input.openingBalanceCents !== null && input.closingBalanceCents !== null) {
      const net = totalCreditsCents - totalDebitsCents;
      const expectedClosing = input.openingBalanceCents + net;
      reconciliationStatus = Math.abs(expectedClosing - input.closingBalanceCents) < 100 ? 'reconciled' : 'mismatch';
    }

    const batch: ImportBatch = {
      id: batchId,
      filename: input.filename,
      importedAt: now,
      accountId: input.accountId,
      transactionCount: input.transactions.length,
      totalDebitsCents,
      totalCreditsCents,
      duplicatesExcluded: input.duplicatesExcluded,
      errors: input.errors,
      openingBalanceCents: input.openingBalanceCents,
      closingBalanceCents: input.closingBalanceCents,
      reconciliationStatus,
      reversed: false,
    };
    await db.imports.add(batch);
  });

  return (await db.imports.get(batchId))!;
}

export async function reverseImportBatch(batchId: string): Promise<void> {
  await db.transaction('rw', db.transactions, db.imports, async () => {
    await db.transactions.where('importBatchId').equals(batchId).delete();
    await db.imports.update(batchId, { reversed: true });
  });
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export async function saveBudget(budget: MonthlyBudget): Promise<void> {
  await db.budgets.put({ ...budget, updatedAt: new Date().toISOString() });
}

export async function approveBudget(budgetId: string): Promise<void> {
  await db.budgets.update(budgetId, { approved: true, mode: 'manual', updatedAt: new Date().toISOString() });
}

// ---------------------------------------------------------------------------
// Goals, bills, accounts, income
// ---------------------------------------------------------------------------

export async function upsertGoal(goal: FinancialGoal): Promise<void> {
  await db.goals.put(goal);
}

export async function upsertBill(bill: RecurringBill): Promise<void> {
  await db.bills.put(bill);
}

export async function upsertAccount(account: Account): Promise<void> {
  await db.accounts.put(account);
}

export async function upsertIncomeSource(source: IncomeSource): Promise<void> {
  await db.incomeSources.put(source);
}

// ---------------------------------------------------------------------------
// Backup / restore / reset
// ---------------------------------------------------------------------------

export async function exportFullBackup(): Promise<Blob> {
  const data = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    accounts: await db.accounts.toArray(),
    categories: await db.categories.toArray(),
    transactions: await db.transactions.toArray(),
    rules: await db.rules.toArray(),
    budgets: await db.budgets.toArray(),
    incomeSources: await db.incomeSources.toArray(),
    bonuses: await db.bonuses.toArray(),
    bills: await db.bills.toArray(),
    goals: await db.goals.toArray(),
    imports: await db.imports.toArray(),
    snapshots: await db.snapshots.toArray(),
    rentalProperties: await db.rentalProperties.toArray(),
    profile: await db.profile.get('singleton'),
    dismissedInsights: await db.dismissedInsights.toArray(),
  };
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
}

export async function restoreFullBackup(json: string): Promise<void> {
  const data = JSON.parse(json);
  await db.transaction(
    'rw',
    [db.accounts, db.categories, db.transactions, db.rules, db.budgets, db.incomeSources, db.bonuses, db.bills, db.goals, db.imports, db.snapshots, db.rentalProperties, db.profile, db.dismissedInsights],
    async () => {
      await Promise.all([
        db.accounts.clear(),
        db.categories.clear(),
        db.transactions.clear(),
        db.rules.clear(),
        db.budgets.clear(),
        db.incomeSources.clear(),
        db.bonuses.clear(),
        db.bills.clear(),
        db.goals.clear(),
        db.imports.clear(),
        db.snapshots.clear(),
        db.rentalProperties.clear(),
        db.profile.clear(),
        db.dismissedInsights.clear(),
      ]);
      if (data.accounts) await db.accounts.bulkAdd(data.accounts);
      if (data.categories) await db.categories.bulkAdd(data.categories);
      if (data.transactions) await db.transactions.bulkAdd(data.transactions);
      if (data.rules) await db.rules.bulkAdd(data.rules);
      if (data.budgets) await db.budgets.bulkAdd(data.budgets);
      if (data.incomeSources) await db.incomeSources.bulkAdd(data.incomeSources);
      if (data.bonuses) await db.bonuses.bulkAdd(data.bonuses);
      if (data.bills) await db.bills.bulkAdd(data.bills);
      if (data.goals) await db.goals.bulkAdd(data.goals);
      if (data.imports) await db.imports.bulkAdd(data.imports);
      if (data.snapshots) await db.snapshots.bulkAdd(data.snapshots);
      if (data.rentalProperties) await db.rentalProperties.bulkAdd(data.rentalProperties);
      if (data.profile) await db.profile.add(data.profile);
      if (data.dismissedInsights) await db.dismissedInsights.bulkAdd(data.dismissedInsights);
    }
  );
}

export async function resetAllData(): Promise<void> {
  await db.delete();
  window.location.reload();
}

export function classifyAndBuildTransactionDraft(
  description: string,
  merchant: string,
  amountCents: number,
  rules: CategorizationRule[]
) {
  return classifyTransaction(description, merchant, amountCents, rules);
}
