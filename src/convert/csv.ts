import Papa from 'papaparse';

import { parseJson } from '../json/parse';
import { MAX_CSV_CELL_BYTES, MAX_CSV_ROWS } from '../limits';
import { type Result, err, ok } from '../types/result';

import type { ConvertError } from './to-typescript';

/**
 * JSON ↔ CSV conversion. Accepts a JSON array of objects or a single object
 * (which becomes a one-row CSV); `csv → json` always produces an array of
 * objects keyed by the header row.
 */

/** Direction discriminator passed to the bidirectional CSV entry point. */
export type CsvDirection = 'json-to-csv' | 'csv-to-json';

/** Configuration for `jsonToCsv` and `csvToJson`. */
export type CsvConfig = {
  /** Column delimiter — `,`, `;`, `\t`, `|`. */
  delimiter: ',' | ';' | '\t' | '|';
  /** Newline used when writing CSV. */
  newline: 'lf' | 'crlf';
  /** Treat the first row as headers when parsing CSV → JSON. */
  hasHeader: boolean;
  /** Quote every field even when it contains no special chars. */
  quoteAll: boolean;
};

/**
 * Convert a JSON array of objects (or a single object) into CSV text.
 *
 * @param jsonText - JSON source whose value is an object or array of objects.
 * @param config - Delimiter, newline, header, and quoting options.
 * @returns A Result whose ok value is the CSV text, or a ConvertError when the input is invalid JSON or not a flat tabular shape.
 * @example
 * const r = jsonToCsv('[{"a":1,"b":2}]', {
 *   delimiter: ',', newline: 'lf', hasHeader: true, quoteAll: false,
 * });
 */
export function jsonToCsv(jsonText: string, config: CsvConfig): Result<string, ConvertError> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err({ kind: 'data', message: parsed.error.message });
  }
  const rows = normalizeToRows(parsed.value);
  if (!rows.ok) {
    return err({ kind: 'convert', message: rows.error });
  }
  try {
    const csv = Papa.unparse(rows.value, {
      delimiter: config.delimiter,
      newline: config.newline === 'crlf' ? '\r\n' : '\n',
      quotes: config.quoteAll,
      header: true,
    });
    return ok(csv);
  } catch (e) {
    return err({ kind: 'convert', message: messageOf(e) });
  }
}

/**
 * Convert CSV text into a JSON array of objects keyed by the header row.
 *
 * @param csvText - CSV source.
 * @param config - Delimiter and header options. Quoting/newline are ignored here.
 * @returns A Result whose ok value is a pretty-printed JSON array, or a ConvertError when the input is empty, malformed, or exceeds row/cell caps.
 * @example
 * const r = csvToJson('a,b\n1,2', {
 *   delimiter: ',', newline: 'lf', hasHeader: true, quoteAll: false,
 * });
 */
export function csvToJson(csvText: string, config: CsvConfig): Result<string, ConvertError> {
  if (csvText.trim().length === 0) {
    return err({ kind: 'data', message: 'CSV input is empty.' });
  }
  const result = Papa.parse<Record<string, unknown>>(csvText, {
    delimiter: config.delimiter,
    header: config.hasHeader,
    skipEmptyLines: true,
    dynamicTyping: true,
  });
  const parseIssue = firstParseError(result.errors);
  if (parseIssue !== null) {
    return err({ kind: 'data', message: parseIssue });
  }
  const sizeIssue = enforceRowAndCellLimits(result.data);
  if (sizeIssue !== null) {
    return err({ kind: 'data', message: sizeIssue });
  }
  return ok(`${JSON.stringify(result.data, null, 2)}\n`);
}

function firstParseError(errors: { message: string }[]): string | null {
  if (errors.length === 0) {
    return null;
  }
  const first = errors[0];
  return first ? first.message : null;
}

function enforceRowAndCellLimits(rows: Record<string, unknown>[]): string | null {
  if (rows.length > MAX_CSV_ROWS) {
    return `CSV has ${String(rows.length)} rows; limit is ${String(MAX_CSV_ROWS)}.`;
  }
  for (const row of rows) {
    if (rowHasOversizedCell(row)) {
      return `Cell exceeds ${(MAX_CSV_CELL_BYTES / 1024 / 1024).toFixed(0)} MB.`;
    }
  }
  return null;
}

function rowHasOversizedCell(row: Record<string, unknown>): boolean {
  for (const cell of Object.values(row)) {
    if (typeof cell === 'string' && cell.length > MAX_CSV_CELL_BYTES) {
      return true;
    }
  }
  return false;
}

function normalizeToRows(value: unknown): Result<Record<string, unknown>[], string> {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return ok([]);
    }
    if (!value.every(isPlainRow)) {
      return err('CSV only supports a flat array of objects.');
    }
    return ok(value);
  }
  if (isPlainRow(value)) {
    return ok([value]);
  }
  return err('CSV only supports an object or an array of objects.');
}

function isPlainRow(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messageOf(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  return 'Conversion failed';
}
