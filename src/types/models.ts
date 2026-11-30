/**
 * Centralized, typed data models for Finance HQ.
 * Schema version is tracked in db.ts for migration support.
 */
import type { Cents } from '../lib/money';

export type ID = string;

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export type AccountType =
  | 'checking'
  | 'savings'
  | 'credit_card'
  | 'tfsa'
  | 'rrsp'
  | 'rpp'
  | 'gsop'
  | 'non_registered_investment'
  | 'mortgage'
  | 'loan'
  | 'cash'
  | 'other_asset'
  | 'other_liability';

export type AccountOwnership = 'personal' | 'rental_property' | 'business' | 'joint';

export interface Account {
  id: ID;
  name: string;
  type: AccountType;
  ownership: AccountOwnership;
  institution?: string;
  /** Last 4 digits only — never store full account numbers. */
  maskedNumber?: string;
  currency: string;
  /** Current balance in cents, manually updated or derived from imports. */
  currentBalanceCents: Cents | null;
  balanceAsOf?: string; // ISO date
  isArchived: boolean;
  isAsset: boolean; // true = asset, false = liability
  createdAt: string;
  notes?: string;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export type CategoryGroup =
  | 'income'
  | 'housing'
  | 'food'
  | 'transportation'
  | 'family_support'
  | 'health_fitness'
  | 'shopping'
  | 'entertainment_lifestyle'
  | 'financial_obligations'
  | 'savings_investments'
  | 'other';

export interface Category {
  id: ID;
  name: string;
  group: CategoryGroup;
  parentId?: ID | null;
  isEssential: boolean;
  isFixed: boolean;
  isArchived: boolean;
  /** System categories ship with the app and cannot be deleted, only archived. */
  isSystem: boolean;
  sortOrder: number;
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export type TransactionType =
  | 'employment_income'
  | 'rental_income'
  | 'other_income'
  | 'expense'
  | 'refund'
  | 'reimbursement'
  | 'internal_transfer'
  | 'credit_card_payment'
  | 'investment_contribution'
  | 'savings_contribution'
  | 'interest_income'
  | 'debt_payment'
  | 'unclassified';

export type OwnerContext = 'personal' | 'rental_property' | 'business';
export type ReviewStatus = 'confirmed' | 'needs_review' | 'auto_categorized' | 'duplicate_flagged';

export interface Transaction {
  id: ID;
  date: string; // ISO date (transaction date)
  postingDate?: string | null;
  originalDescription: string;
  merchant: string; // normalized merchant name
  amountCents: Cents; // positive = inflow, negative = outflow
  currency: string;
  type: TransactionType;
  categoryId: ID | null;
  subcategoryId?: ID | null;
  accountId: ID;
  paymentMethod?: string;
  essential: boolean | null; // null = not yet classified
  fixed: boolean | null;
  owner: OwnerContext;
  isRecurring: boolean;
  importSource: string | null; // e.g. "manual", "csv:RBC", "demo"
  importBatchId: ID | null;
  categorizationConfidence: number; // 0-1
  reviewStatus: ReviewStatus;
  notes?: string;
  tags: string[];
  /** If this is a split "child" of another transaction. */
  splitParentId?: ID | null;
  /** A fingerprint used for duplicate detection. */
  fingerprint: string;
  linkedTransactionId?: ID | null; // e.g. refund <-> original expense
  manuallyClassified: boolean; // true once the user confirms/edits classification
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Categorization rules
// ---------------------------------------------------------------------------

export interface CategorizationRule {
  id: ID;
  /** Case-insensitive substring or regex match against merchant/description. */
  matchText: string;
  matchIsRegex: boolean;
  /** Optional: only match transactions with this sign. */
  direction: 'inflow' | 'outflow' | 'any';
  categoryId: ID;
  type: TransactionType;
  essential: boolean | null;
  fixed: boolean | null;
  owner: OwnerContext | null;
  priority: number;
  source: 'system' | 'user_confirmed';
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------

export type BudgetStatus = 'on_track' | 'approaching_limit' | 'reached' | 'over_budget';

export interface BudgetCategoryLine {
  categoryId: ID;
  plannedCents: Cents;
  rolloverCents: Cents; // unused amount carried from previous month, if enabled
  locked: boolean;
}

export interface MonthlyBudget {
  id: ID; // `${year}-${month}`
  year: number;
  month: number; // 1-12
  mode: 'manual' | 'recommended';
  approved: boolean;
  lines: BudgetCategoryLine[];
  rolloverEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Income
// ---------------------------------------------------------------------------

export type PayFrequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'irregular';

export interface IncomeSource {
  id: ID;
  name: string;
  frequency: PayFrequency;
  /** Net amount per pay in cents, effective from `effectiveDate`. */
  netAmountCents: Cents;
  effectiveDate: string; // ISO date — salary changes apply from this date forward
  /** Anchor pay date used to compute the biweekly schedule. */
  anchorPayDate?: string | null;
  isActive: boolean;
  notes?: string;
}

export interface BonusRecord {
  id: ID;
  label: string;
  expectedGrossCents: Cents | null;
  receivedNetCents: Cents | null;
  expectedDate: string | null;
  receivedDate: string | null;
  notes?: string;
}

// ---------------------------------------------------------------------------
// Recurring bills
// ---------------------------------------------------------------------------

export interface RecurringBill {
  id: ID;
  merchant: string;
  categoryId: ID | null;
  expectedAmountCents: Cents;
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annual';
  nextExpectedDate: string | null;
  lastPaymentDate: string | null;
  lastPaymentAmountCents: Cents | null;
  autopay: boolean;
  accountId: ID | null;
  essential: boolean;
  isDismissed: boolean;
  detectedAutomatically: boolean;
}

// ---------------------------------------------------------------------------
// Financial goals
// ---------------------------------------------------------------------------

export type GoalKind = 'emergency_fund' | 'home_down_payment' | 'long_term_investment' | 'net_worth' | 'custom';

export interface FinancialGoal {
  id: ID;
  name: string;
  kind: GoalKind;
  targetCents: Cents;
  currentCents: Cents;
  targetDate: string | null;
  monthlyContributionCents: Cents;
  priority: number;
  linkedAccountId: ID | null;
  isArchived: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Import history
// ---------------------------------------------------------------------------

export interface ImportBatch {
  id: ID;
  filename: string;
  importedAt: string;
  accountId: ID | null;
  transactionCount: number;
  totalDebitsCents: Cents;
  totalCreditsCents: Cents;
  duplicatesExcluded: number;
  errors: string[];
  openingBalanceCents: Cents | null;
  closingBalanceCents: Cents | null;
  reconciliationStatus: 'reconciled' | 'mismatch' | 'not_applicable';
  reversed: boolean;
}

// ---------------------------------------------------------------------------
// Balance snapshots (for net worth history)
// ---------------------------------------------------------------------------

export interface BalanceSnapshot {
  id: ID;
  accountId: ID;
  date: string;
  balanceCents: Cents;
}

// ---------------------------------------------------------------------------
// Rental property profile
// ---------------------------------------------------------------------------

export interface RentalPropertyProfile {
  id: ID;
  name: string;
  location: string;
  monthlyRentalIncomeExpectedCents: Cents;
  maintenanceReserveTargetCents: Cents;
}

// ---------------------------------------------------------------------------
// App settings / financial profile
// ---------------------------------------------------------------------------

export interface FinancialProfile {
  id: 'singleton';
  country: string;
  province: string;
  currency: string;
  employer: string;
  annualGrossIncomeCents: Cents;
  payFrequency: PayFrequency;
  rentalPropertyEnabled: boolean;
  theme: 'light' | 'dark' | 'system';
  sidebarCollapsed: boolean;
  demoModeEnabled: boolean;
  onboardingComplete: boolean;
  schemaVersion: number;
}

export interface DismissedInsight {
  id: ID;
  insightKey: string;
  dismissedAt: string;
}
