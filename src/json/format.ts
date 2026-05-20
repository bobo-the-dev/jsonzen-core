import { type Result, err, ok } from '../types/result';

import { parseJson, type ParseError } from './parse';
import { escapeNonAsciiInJson, sortKeysDeep } from './serialize';

import type { FormatConfig } from '../config/types';

/** Options for `formatJson`. Alias of `FormatConfig`. */
export type FormatOptions = FormatConfig;
/** Error returned by `formatJson`. Alias of `ParseError`. */
export type FormatError = ParseError;

/**
 * Pretty-print a JSON document with optional key-sorting and ASCII escaping.
 *
 * @param input - JSON text to format.
 * @param options - Indent, sort, trailing-newline, and escape flags.
 * @returns A Result whose ok value is the formatted JSON text, or a FormatError with line/column info on failure.
 * @example
 * const r = formatJson('{"b":2,"a":1}', {
 *   indent: 2, sortKeys: true, trailingNewline: false, escapeNonAscii: false,
 * });
 */
export function formatJson(input: string, options: FormatOptions): Result<string, FormatError> {
  const parsed = parseJson(input);
  if (!parsed.ok) {
    return err(parsed.error);
  }
  const value = options.sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
  let output = JSON.stringify(value, null, options.indent);
  if (options.escapeNonAscii) {
    output = escapeNonAsciiInJson(output);
  }
  if (options.trailingNewline && !output.endsWith('\n')) {
    output += '\n';
  }
  return ok(output);
}
