/**
 * Decimal-safe monetary utilities.
 *
 * All amounts are stored and calculated in integer CENTS to avoid
 * floating-point rounding errors. UI components convert cents to
 * display strings using `formatCurrency`, and parse user input back
 * to cents using `parseAmountToCents`.
 */

export type Cents = number;

/** Convert a floating point dollar amount to integer cents (rounded). */
export function dollarsToCents(dollars: number): Cents {
  if (!isFinite(dollars)) return 0;
  return Math.round(dollars * 100);
}

/** Convert integer cents to a floating point dollar amount. */
export function centsToDollars(cents: Cents): number {
  return cents / 100;
}

/** Parse a free-text amount (handles $, commas, parentheses for negatives) into cents. */
export function parseAmountToCents(input: string): Cents | null {
  if (input == null) return null;
  let s = input.trim();
  if (s === '') return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  s = s.replace(/[^0-9.]/g, '');
  if (s === '') return null;
  const value = parseFloat(s);
  if (isNaN(value)) return null;
  const cents = Math.round(value * 100);
  return negative ? -cents : cents;
}

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string): Intl.NumberFormat {
  let f = currencyFormatters.get(currency);
  if (!f) {
    f = new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency,
      currencyDisplay: 'symbol',
    });
    currencyFormatters.set(currency, f);
  }
  return f;
}

/** Format integer cents as a localized currency string, e.g. "$1,234.56". */
export function formatCurrency(cents: Cents, currency = 'CAD'): string {
  return getFormatter(currency).format(centsToDollars(cents));
}

/** Format cents as a signed currency string with explicit +/- prefix. */
export function formatSignedCurrency(cents: Cents, currency = 'CAD'): string {
  const formatted = formatCurrency(Math.abs(cents), currency);
  if (cents > 0) return `+${formatted}`;
  if (cents < 0) return `-${formatted}`;
  return formatted;
}

/** Sum an array of cent amounts safely (avoids float drift). */
export function sumCents(values: Cents[]): Cents {
  return values.reduce((acc, v) => acc + Math.round(v), 0);
}

/** Percentage (0-100+) of actual against planned, safe against divide-by-zero. */
export function percentOf(actual: Cents, planned: Cents): number {
  if (planned === 0) return actual === 0 ? 0 : Infinity;
  return (actual / planned) * 100;
}

export function formatPercent(value: number, digits = 0): string {
  if (!isFinite(value)) return '—';
  return `${value.toFixed(digits)}%`;
}
