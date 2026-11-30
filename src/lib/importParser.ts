/**
 * CSV / XLSX import parsing and normalization.
 *
 * Supported: CSV, XLSX, XLS (via SheetJS), pasted tabular text.
 * NOT supported in this build: PDF bank/credit-card statements, OFX/QFX.
 * These require a PDF text-extraction library and an OFX parser that were
 * not included to keep the bundle lean and avoid unreliable client-side PDF
 * parsing. See ImportCenter page for the disclosed limitation and the
 * recommended workaround (export your statement as CSV from your bank,
 * or paste the transaction table directly).
 */
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { buildFingerprint, normalizeMerchant } from './classification';
import { parseAmountToCents } from './money';

export interface RawParsedRow {
  [key: string]: string | number | undefined;
}

export interface ParsedImportRow {
  date: string | null;
  description: string;
  merchant: string;
  amountCents: number | null;
  reference?: string;
  raw: RawParsedRow;
  errors: string[];
}

const DATE_COLUMN_HINTS = ['date', 'transaction date', 'posted date', 'posting date'];
const DESC_COLUMN_HINTS = ['description', 'details', 'memo', 'transaction', 'narrative'];
const DEBIT_HINTS = ['debit', 'withdrawal', 'amount debit', 'out'];
const CREDIT_HINTS = ['credit', 'deposit', 'amount credit', 'in'];
const AMOUNT_HINTS = ['amount', 'value'];

function findColumn(headers: string[], hints: string[]): string | null {
  const lower = headers.map((h) => h.toLowerCase().trim());
  for (const hint of hints) {
    const idx = lower.findIndex((h) => h === hint);
    if (idx !== -1) return headers[idx];
  }
  for (const hint of hints) {
    const idx = lower.findIndex((h) => h.includes(hint));
    if (idx !== -1) return headers[idx];
  }
  return null;
}

function parseDate(value: string): string | null {
  if (!value) return null;
  const v = value.trim();
  // Try ISO first.
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  // Try MM/DD/YYYY or DD/MM/YYYY — assume MM/DD/YYYY (common for CA/US banks) when ambiguous.
  const m = v.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    let [, a, b, y] = m;
    if (y.length === 2) y = `20${y}`;
    const month = Number(a) > 12 ? b : a;
    const day = Number(a) > 12 ? a : b;
    return `${y}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const d = new Date(v);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

export function detectColumns(headers: string[]) {
  return {
    date: findColumn(headers, DATE_COLUMN_HINTS),
    description: findColumn(headers, DESC_COLUMN_HINTS),
    debit: findColumn(headers, DEBIT_HINTS),
    credit: findColumn(headers, CREDIT_HINTS),
    amount: findColumn(headers, AMOUNT_HINTS),
  };
}

export function rowsToParsedTransactions(
  rows: RawParsedRow[],
  headers: string[],
  accountId: string
): ParsedImportRow[] {
  const cols = detectColumns(headers);
  return rows.map((row) => {
    const errors: string[] = [];
    const dateRaw = cols.date ? String(row[cols.date] ?? '') : '';
    const date = parseDate(dateRaw);
    if (!date) errors.push(`Unrecognized date: "${dateRaw}"`);

    const description = cols.description ? String(row[cols.description] ?? '').trim() : '';
    if (!description) errors.push('Missing description');

    let amountCents: number | null = null;
    if (cols.amount) {
      amountCents = parseAmountToCents(String(row[cols.amount] ?? ''));
    } else if (cols.debit || cols.credit) {
      const debit = cols.debit ? parseAmountToCents(String(row[cols.debit] ?? '')) : null;
      const credit = cols.credit ? parseAmountToCents(String(row[cols.credit] ?? '')) : null;
      if (credit && credit !== 0) amountCents = Math.abs(credit);
      else if (debit && debit !== 0) amountCents = -Math.abs(debit);
    }
    if (amountCents === null) errors.push('Could not determine transaction amount');

    const merchant = normalizeMerchant(description);
    const fingerprint = date && amountCents !== null ? buildFingerprint({ date, amountCents, merchant, accountId }) : '';

    return { date, description, merchant, amountCents, raw: row, errors, reference: fingerprint };
  });
}

export async function parseCsvFile(file: File): Promise<{ headers: string[]; rows: RawParsedRow[] }> {
  return new Promise((resolve, reject) => {
    Papa.parse<RawParsedRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (result) => {
        const headers = result.meta.fields ?? [];
        resolve({ headers, rows: result.data });
      },
      error: (err: Error) => reject(err),
    });
  });
}

export function parseSpreadsheetFile(buffer: ArrayBuffer): { headers: string[]; rows: RawParsedRow[] } {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json = XLSX.utils.sheet_to_json<RawParsedRow>(sheet, { defval: '' });
  const headers = json.length > 0 ? Object.keys(json[0]) : [];
  return { headers, rows: json };
}

export function parsePastedText(text: string): { headers: string[]; rows: RawParsedRow[] } {
  const delimiter = text.includes('\t') ? '\t' : ',';
  const result = Papa.parse<RawParsedRow>(text, { header: true, skipEmptyLines: true, delimiter });
  const headers = result.meta.fields ?? [];
  return { headers, rows: result.data };
}

export const UNSUPPORTED_FORMATS_MESSAGE =
  'PDF bank/credit-card statements and OFX/QFX files are not supported in this build — client-side PDF text extraction is unreliable for tabular bank data and OFX parsing was out of scope for this release. Workaround: export your statement as CSV or XLSX from your bank\'s website, or paste the transaction table directly using "Paste Transactions".';
