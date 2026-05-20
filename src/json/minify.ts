import { type Result, err, ok } from '../types/result';

import { parseJson, type ParseError } from './parse';
import { escapeNonAsciiInJson, sortKeysDeep } from './serialize';

import type { MinifyConfig } from '../config/types';

/** Error returned by `minifyJson`. Alias of `ParseError`. */
export type MinifyError = ParseError;

/**
 * Strip whitespace from a JSON document.
 *
 * @param input - JSON text to minify.
 * @param config - Sort, trailing-newline, and escape flags.
 * @returns A Result whose ok value is the minified JSON text, or a MinifyError with line/column info on failure.
 * @example
 * const r = minifyJson('{ "a": 1 }', {
 *   sortKeys: false, trailingNewline: false, escapeNonAscii: false,
 * });
 */
export function minifyJson(
  input: string,
  config: MinifyConfig = {
    sortKeys: false,
    trailingNewline: false,
    escapeNonAscii: false,
  },
): Result<string, MinifyError> {
  const parsed = parseJson(input);
  if (!parsed.ok) {
    return err(parsed.error);
  }
  const value = config.sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
  let output = JSON.stringify(value);
  if (config.escapeNonAscii) {
    output = escapeNonAsciiInJson(output);
  }
  if (config.trailingNewline && !output.endsWith('\n')) {
    output += '\n';
  }
  return ok(output);
}
