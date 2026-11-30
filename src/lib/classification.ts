/**
 * Transaction normalization, fingerprinting (for duplicate detection),
 * and rule-based classification.
 */
import type { CategorizationRule, Transaction, TransactionType, OwnerContext, Category } from '../types/models';

/**
 * Infer the correct TransactionType when a user manually assigns/changes a
 * category (Import Center review grid, Transactions page edit, bulk
 * recategorize). Without this, a transaction could end up with a category
 * like "Employment Income" while its underlying `type` stays `unclassified`,
 * silently excluding it from income/expense totals elsewhere in the app.
 */
export function inferTypeFromCategory(category: Category | undefined | null, amountCents: number): TransactionType {
  if (!category) return amountCents >= 0 ? 'unclassified' : 'unclassified';
  const name = category.name.toLowerCase();
  if (category.group === 'income') {
    if (name.includes('employment')) return 'employment_income';
    if (name.includes('rental')) return 'rental_income';
    if (name.includes('interest')) return 'interest_income';
    return 'other_income';
  }
  if (category.group === 'savings_investments') {
    if (name.includes('tfsa') || name.includes('rrsp') || name.includes('invest')) return 'investment_contribution';
    return 'savings_contribution';
  }
  if (category.group === 'financial_obligations' && (name.includes('loan') || name.includes('debt') || name.includes('credit card payment'))) {
    return 'debt_payment';
  }
  // Everything else: an expense-type category with a positive amount is most
  // likely a refund; negative is a normal expense.
  return amountCents < 0 ? 'expense' : 'refund';
}

/** Normalize a raw statement description into a cleaner merchant name. */
export function normalizeMerchant(raw: string): string {
  let s = raw.trim().toUpperCase();
  s = s.replace(/\s+/g, ' ');
  // Strip common noise: trailing reference numbers, POS codes, province codes.
  s = s.replace(/\b(POS|PUR|PURCHASE|DEBIT|CREDIT)\b/g, '');
  s = s.replace(/#\d+/g, '');
  s = s.replace(/\d{4,}/g, '');
  s = s.replace(/\s+(ON|QC|BC|AB|MB|SK|NS|NB|NL|PE|YT|NT|NU)\s*$/i, '');
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s || raw.trim();
}

/** Build a fingerprint used to detect duplicate transactions across imports. */
export function buildFingerprint(params: {
  date: string;
  amountCents: number;
  merchant: string;
  accountId: string;
  reference?: string;
}): string {
  const base = `${params.date}|${params.amountCents}|${normalizeMerchant(params.merchant)}|${params.accountId}|${params.reference ?? ''}`;
  // Simple deterministic hash (djb2) — no crypto dependency needed.
  let hash = 5381;
  for (let i = 0; i < base.length; i++) {
    hash = (hash * 33) ^ base.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

export interface ClassificationResult {
  categoryId: string | null;
  type: TransactionType;
  essential: boolean | null;
  fixed: boolean | null;
  owner: OwnerContext;
  confidence: number; // 0-1
  matchedRuleId: string | null;
}

/**
 * Classify a transaction using the rules engine. Rules are evaluated in
 * priority order (descending), with user-confirmed rules always
 * outranking system rules of equal priority.
 *
 * IMPORTANT: this never overwrites a transaction whose `manuallyClassified`
 * flag is already true — callers must check that before applying results.
 */
export function classifyTransaction(
  description: string,
  merchant: string,
  amountCents: number,
  rules: CategorizationRule[]
): ClassificationResult {
  const direction: 'inflow' | 'outflow' = amountCents >= 0 ? 'inflow' : 'outflow';
  const haystack = `${description} ${merchant}`.toLowerCase();

  const sorted = [...rules].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.source === b.source) return 0;
    return a.source === 'user_confirmed' ? -1 : 1;
  });

  for (const r of sorted) {
    if (r.direction !== 'any' && r.direction !== direction) continue;
    const matched = r.matchIsRegex
      ? safeRegexTest(r.matchText, haystack)
      : haystack.includes(r.matchText.toLowerCase());
    if (matched) {
      return {
        categoryId: r.categoryId,
        type: r.type,
        essential: r.essential,
        fixed: r.fixed,
        owner: r.owner ?? 'personal',
        confidence: r.source === 'user_confirmed' ? 0.95 : 0.75,
        matchedRuleId: r.id,
      };
    }
  }

  // No rule matched — fall back to a conservative default based on direction only.
  return {
    categoryId: null,
    type: direction === 'inflow' ? 'unclassified' : 'unclassified',
    essential: null,
    fixed: null,
    owner: 'personal',
    confidence: 0,
    matchedRuleId: null,
  };
}

function safeRegexTest(pattern: string, text: string): boolean {
  try {
    return new RegExp(pattern, 'i').test(text);
  } catch {
    return false;
  }
}

/**
 * Given a user's manual correction, produce a new persistent rule.
 * Never called automatically — the UI must ask for confirmation first
 * (requirement: never silently create/overwrite rules).
 */
export function buildRuleFromCorrection(params: {
  merchant: string;
  direction: 'inflow' | 'outflow';
  categoryId: string;
  type: TransactionType;
  essential: boolean | null;
  fixed: boolean | null;
  owner: OwnerContext;
}): CategorizationRule {
  return {
    id: `rule_user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    matchText: params.merchant,
    matchIsRegex: false,
    direction: params.direction,
    categoryId: params.categoryId,
    type: params.type,
    essential: params.essential,
    fixed: params.fixed,
    owner: params.owner,
    priority: 100,
    source: 'user_confirmed',
    createdAt: new Date().toISOString(),
  };
}

/** Identify likely duplicate transactions by fingerprint and fuzzy date/amount proximity. */
export function findDuplicates(
  incoming: Pick<Transaction, 'fingerprint' | 'date' | 'amountCents' | 'accountId' | 'merchant'>[],
  existing: Transaction[]
): Map<number, { exact: boolean; candidateId: string }> {
  const result = new Map<number, { exact: boolean; candidateId: string }>();
  const existingByFingerprint = new Map<string, Transaction>();
  for (const tx of existing) existingByFingerprint.set(tx.fingerprint, tx);

  incoming.forEach((tx, idx) => {
    const exact = existingByFingerprint.get(tx.fingerprint);
    if (exact) {
      result.set(idx, { exact: true, candidateId: exact.id });
      return;
    }
    // Fuzzy: same account + amount, date within 3 days, similar merchant.
    const fuzzy = existing.find((e) => {
      if (e.accountId !== tx.accountId) return false;
      if (e.amountCents !== tx.amountCents) return false;
      const dayDiff = Math.abs((new Date(tx.date).getTime() - new Date(e.date).getTime()) / 86400000);
      if (dayDiff > 3) return false;
      return normalizeMerchant(e.merchant) === normalizeMerchant(tx.merchant);
    });
    if (fuzzy) result.set(idx, { exact: false, candidateId: fuzzy.id });
  });

  return result;
}
