/**
 * Default category tree, derived directly from the user's requested
 * hierarchy. These are "system" categories — archivable but not deletable.
 * Users can add custom categories alongside these.
 */
import type { Category, CategoryGroup } from '../types/models';

interface Seed {
  name: string;
  group: CategoryGroup;
  essential: boolean;
  fixed: boolean;
  children?: { name: string; essential: boolean; fixed: boolean }[];
}

const SEEDS: Seed[] = [
  {
    name: 'Income',
    group: 'income',
    essential: true,
    fixed: true,
    children: [
      { name: 'Employment Income', essential: true, fixed: true },
      { name: 'Employment Bonus', essential: false, fixed: false },
      { name: 'Rental Income', essential: true, fixed: true },
      { name: 'Business Income', essential: false, fixed: false },
      { name: 'Interest Income', essential: false, fixed: false },
      { name: 'Dividends', essential: false, fixed: false },
      { name: 'Other Income', essential: false, fixed: false },
    ],
  },
  {
    name: 'Housing',
    group: 'housing',
    essential: true,
    fixed: true,
    children: [
      { name: 'Personal Rent', essential: true, fixed: true },
      { name: 'Mortgage', essential: true, fixed: true },
      { name: 'Property Tax', essential: true, fixed: true },
      { name: 'Condo / Maintenance Fees', essential: true, fixed: true },
      { name: 'Utilities', essential: true, fixed: false },
      { name: 'Home Insurance', essential: true, fixed: true },
      { name: 'Repairs & Maintenance', essential: true, fixed: false },
      { name: 'Household Supplies', essential: true, fixed: false },
    ],
  },
  {
    name: 'Food',
    group: 'food',
    essential: true,
    fixed: false,
    children: [
      { name: 'Groceries', essential: true, fixed: false },
      { name: 'Restaurants', essential: false, fixed: false },
      { name: 'Takeout & Delivery', essential: false, fixed: false },
      { name: 'Coffee & Snacks', essential: false, fixed: false },
    ],
  },
  {
    name: 'Transportation',
    group: 'transportation',
    essential: true,
    fixed: false,
    children: [
      { name: 'Fuel', essential: true, fixed: false },
      { name: 'Public Transit', essential: true, fixed: false },
      { name: 'Parking', essential: false, fixed: false },
      { name: 'Tolls', essential: false, fixed: false },
      { name: 'Car Insurance', essential: true, fixed: true },
      { name: 'Vehicle Maintenance', essential: true, fixed: false },
      { name: 'Car Payments', essential: true, fixed: true },
    ],
  },
  {
    name: 'Family Support',
    group: 'family_support',
    essential: true,
    fixed: true,
    children: [
      { name: 'Financial Support to Parents', essential: true, fixed: true },
      { name: 'Family Assistance', essential: false, fixed: false },
      { name: 'Gifts', essential: false, fixed: false },
      { name: 'Other Family Obligations', essential: false, fixed: false },
    ],
  },
  {
    name: 'Health & Fitness',
    group: 'health_fitness',
    essential: false,
    fixed: false,
    children: [
      { name: 'Gym', essential: false, fixed: true },
      { name: 'Supplements', essential: false, fixed: false },
      { name: 'Medical Expenses', essential: true, fixed: false },
      { name: 'Dental Expenses', essential: true, fixed: false },
      { name: 'Personal Care', essential: false, fixed: false },
    ],
  },
  {
    name: 'Shopping',
    group: 'shopping',
    essential: false,
    fixed: false,
    children: [
      { name: 'Clothing', essential: false, fixed: false },
      { name: 'Electronics', essential: false, fixed: false },
      { name: 'Household Purchases', essential: false, fixed: false },
      { name: 'General Shopping', essential: false, fixed: false },
    ],
  },
  {
    name: 'Entertainment & Lifestyle',
    group: 'entertainment_lifestyle',
    essential: false,
    fixed: false,
    children: [
      { name: 'Streaming Subscriptions', essential: false, fixed: true },
      { name: 'Entertainment', essential: false, fixed: false },
      { name: 'Travel', essential: false, fixed: false },
      { name: 'Sports & Hobbies', essential: false, fixed: false },
      { name: 'Gambling & Sports Betting', essential: false, fixed: false },
      { name: 'Alcohol', essential: false, fixed: false },
      { name: 'Social Activities', essential: false, fixed: false },
    ],
  },
  {
    name: 'Financial Obligations',
    group: 'financial_obligations',
    essential: true,
    fixed: true,
    children: [
      { name: 'Bank Fees', essential: true, fixed: false },
      { name: 'Interest Charges', essential: true, fixed: false },
      { name: 'Credit Card Interest', essential: true, fixed: false },
      { name: 'Loan Interest', essential: true, fixed: true },
      { name: 'Debt Servicing', essential: true, fixed: true },
      { name: 'Professional Fees', essential: false, fixed: false },
      { name: 'Taxes', essential: true, fixed: false },
    ],
  },
  {
    name: 'Savings & Investments',
    group: 'savings_investments',
    essential: false,
    fixed: false,
    children: [
      { name: 'TFSA', essential: false, fixed: false },
      { name: 'RRSP', essential: false, fixed: false },
      { name: 'RPP', essential: false, fixed: true },
      { name: 'GSOP', essential: false, fixed: true },
      { name: 'Emergency Fund', essential: false, fixed: false },
      { name: 'Home Down Payment Fund', essential: false, fixed: false },
      { name: 'Non-Registered Investments', essential: false, fixed: false },
      { name: 'Other Savings', essential: false, fixed: false },
    ],
  },
  {
    name: 'Other',
    group: 'other',
    essential: false,
    fixed: false,
    children: [
      { name: 'Business Expenses', essential: false, fixed: false },
      { name: 'Rental Property Expenses', essential: true, fixed: false },
      { name: 'Internal Transfers', essential: false, fixed: false },
      { name: 'Reimbursements', essential: false, fixed: false },
      { name: 'Uncategorized Transactions', essential: false, fixed: false },
    ],
  },
];

export function buildDefaultCategories(): Category[] {
  const categories: Category[] = [];
  let sortOrder = 0;
  for (const seed of SEEDS) {
    const parentId = `cat_${seed.group}`;
    categories.push({
      id: parentId,
      name: seed.name,
      group: seed.group,
      parentId: null,
      isEssential: seed.essential,
      isFixed: seed.fixed,
      isArchived: false,
      isSystem: true,
      sortOrder: sortOrder++,
    });
    for (const child of seed.children ?? []) {
      categories.push({
        id: `cat_${seed.group}_${slug(child.name)}`,
        name: child.name,
        group: seed.group,
        parentId,
        isEssential: child.essential,
        isFixed: child.fixed,
        isArchived: false,
        isSystem: true,
        sortOrder: sortOrder++,
      });
    }
  }
  return categories;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
