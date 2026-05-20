/**
 * Shared post-parse helpers used by Format and Minify.
 *
 *   - {@link sortKeysDeep} returns a structurally-equivalent copy of the value
 *     with every plain-object's keys sorted alphabetically. Array order is
 *     preserved.
 *   - {@link escapeNonAsciiInJson} rewrites a JSON string to `\uXXXX`-escape
 *     every non-ASCII code unit in string literals, leaving everything else
 *     (numbers, booleans, structural characters, whitespace) untouched. Safe to
 *     run on either a minified or pretty-printed JSON document.
 */

const ASCII_MAX = 0x7f;
const HEX_BASE = 16;
const HEX_PAD = 4;

/**
 * Return a copy of `value` with every plain-object key sorted alphabetically.
 *
 * @param value - Any JSON-shaped value.
 * @returns A structurally-equivalent copy with deterministic object key order; arrays keep their original order.
 */
export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((v) => sortKeysDeep(v));
  }
  if (isPlainObject(value)) {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(value).sort();
    for (const k of keys) {
      sorted[k] = sortKeysDeep(value[k]);
    }
    return sorted;
  }
  return value;
}

type ScanState = { inString: boolean; escaped: boolean };

/**
 * Rewrite a JSON document so every non-ASCII code unit inside a string literal becomes a `\uXXXX` escape.
 *
 * @param json - A valid JSON document (minified or pretty-printed).
 * @returns The same document with non-ASCII string contents escaped; everything outside string literals is preserved verbatim.
 */
export function escapeNonAsciiInJson(json: string): string {
  const state: ScanState = { inString: false, escaped: false };
  let out = '';
  for (const ch of json) {
    out += state.inString ? consumeInString(ch, state) : consumeOutsideString(ch, state);
  }
  return out;
}

function consumeInString(ch: string, state: ScanState): string {
  if (state.escaped) {
    state.escaped = false;
    return ch;
  }
  if (ch === '\\') {
    state.escaped = true;
    return ch;
  }
  if (ch === '"') {
    state.inString = false;
    return ch;
  }
  return (ch.codePointAt(0) ?? 0) > ASCII_MAX ? encodeUnit(ch) : ch;
}

function consumeOutsideString(ch: string, state: ScanState): string {
  if (ch === '"') {
    state.inString = true;
  }
  return ch;
}

function encodeUnit(ch: string): string {
  let result = '';
  for (let i = 0; i < ch.length; i++) {
    const code = ch.charCodeAt(i);
    result += `\\u${code.toString(HEX_BASE).padStart(HEX_PAD, '0')}`;
  }
  return result;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
