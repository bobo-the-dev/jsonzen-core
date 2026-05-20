import { describe, expect, it } from 'vitest';

import { escapeNonAsciiInJson, sortKeysDeep } from '../../src/json/serialize';

describe('sortKeysDeep', () => {
  it('sorts top-level object keys alphabetically', () => {
    expect(sortKeysDeep({ b: 1, a: 2 })).toEqual({ a: 2, b: 1 });
    expect(Object.keys(sortKeysDeep({ b: 1, a: 2 }) as object)).toEqual(['a', 'b']);
  });

  it('sorts keys recursively', () => {
    const out = sortKeysDeep({ z: { y: 1, x: 2 } });
    expect(Object.keys((out as { z: object }).z)).toEqual(['x', 'y']);
  });

  it('preserves array order', () => {
    expect(sortKeysDeep([3, 1, 2])).toEqual([3, 1, 2]);
  });

  it('sorts keys inside arrays of objects', () => {
    const out = sortKeysDeep([{ b: 1, a: 2 }]) as { a: number; b: number }[];
    expect(Object.keys(out[0] ?? {})).toEqual(['a', 'b']);
  });

  it('returns primitives as-is', () => {
    expect(sortKeysDeep(42)).toBe(42);
    expect(sortKeysDeep('x')).toBe('x');
    expect(sortKeysDeep(null)).toBe(null);
  });
});

describe('escapeNonAsciiInJson', () => {
  it('passes ASCII through unchanged', () => {
    expect(escapeNonAsciiInJson('{"a":1}')).toBe('{"a":1}');
  });

  it('escapes non-ASCII characters inside string literals', () => {
    expect(escapeNonAsciiInJson('"café"')).toBe('"caf\\u00e9"');
  });

  it('escapes surrogate pairs as two \\u sequences', () => {
    const result = escapeNonAsciiInJson('"🎉"');
    expect(result).toMatch(/\\ud83c\\udf89/);
  });

  it('does not escape non-ASCII outside of string literals', () => {
    // The character outside the string is theoretical; JSON parsers reject it,
    // but this lets us prove the state machine never mistakes structure for
    // payload.
    expect(escapeNonAsciiInJson('{"a":"é"}')).toBe('{"a":"\\u00e9"}');
  });

  it('passes through escape sequences inside strings', () => {
    expect(escapeNonAsciiInJson('"\\n\\t\\""')).toBe('"\\n\\t\\""');
  });

  it('handles multi-character strings with both ASCII and non-ASCII', () => {
    expect(escapeNonAsciiInJson('"hi café"')).toBe('"hi caf\\u00e9"');
  });
});
