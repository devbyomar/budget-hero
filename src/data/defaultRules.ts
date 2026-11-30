/**
 * Default categorization rules seeded from the user's stated patterns.
 * These are "system" rules and can be overridden by user-confirmed rules,
 * which always take priority (higher `priority` wins; ties favor
 * `source === 'user_confirmed'`).
 */
import type { CategorizationRule } from '../types/models';

export function buildDefaultRules(categoryIdByChildName: (name: string) => string | null): CategorizationRule[] {
  const now = new Date().toISOString();
  const rule = (
    matchText: string,
    categoryName: string,
    type: CategorizationRule['type'],
    direction: CategorizationRule['direction'],
    opts: Partial<CategorizationRule> = {}
  ): CategorizationRule | null => {
    const categoryId = categoryIdByChildName(categoryName);
    if (!categoryId) return null;
    return {
      id: `rule_${matchText.replace(/\W+/g, '_').toLowerCase()}`,
      matchText,
      matchIsRegex: false,
      direction,
      categoryId,
      type,
      essential: opts.essential ?? null,
      fixed: opts.fixed ?? null,
      owner: opts.owner ?? null,
      priority: opts.priority ?? 10,
      source: 'system',
      createdAt: now,
    };
  };

  const candidates = [
    rule('walmart', 'Groceries', 'expense', 'outflow'),
    rule('manulife', 'Employment Income', 'employment_income', 'inflow', { priority: 20 }),
    rule('rent deposit', 'Rental Income', 'rental_income', 'inflow', { owner: 'rental_property' }),
    rule('mom', 'Financial Support to Parents', 'expense', 'outflow', { owner: 'personal' }),
    rule('mother', 'Financial Support to Parents', 'expense', 'outflow', { owner: 'personal' }),
    rule('netflix', 'Streaming Subscriptions', 'expense', 'outflow'),
    rule('spotify', 'Streaming Subscriptions', 'expense', 'outflow'),
    rule('uber', 'Public Transit', 'expense', 'outflow'),
    rule('presto', 'Public Transit', 'expense', 'outflow'),
    rule('petro', 'Fuel', 'expense', 'outflow'),
    rule('shell', 'Fuel', 'expense', 'outflow'),
    rule('esso', 'Fuel', 'expense', 'outflow'),
    rule('lcbo', 'Alcohol', 'expense', 'outflow'),
    rule('tfsa', 'TFSA', 'investment_contribution', 'outflow'),
    rule('rrsp', 'RRSP', 'investment_contribution', 'outflow'),
  ].filter((r): r is CategorizationRule => r !== null);

  return candidates;
}
