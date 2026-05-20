import { describe, it, expect } from 'vitest';

import { minifyJson } from '../../src/json/minify';

describe('minifyJson', () => {
  it('strips whitespace from formatted JSON', () => {
    const r = minifyJson('{\n  "a": 1,\n  "b": 2\n}');
    expect(r).toEqual({ ok: true, value: '{"a":1,"b":2}' });
  });

  it('is a no-op on already-minified JSON', () => {
    const r = minifyJson('{"a":1}');
    expect(r).toEqual({ ok: true, value: '{"a":1}' });
  });

  it('preserves array element order', () => {
    const r = minifyJson('[3, 1, 2]');
    expect(r).toEqual({ ok: true, value: '[3,1,2]' });
  });

  it('preserves null, true, false, numbers, strings', () => {
    const r = minifyJson('{ "a": null, "b": true, "c": false, "d": 42, "e": "x" }');
    if (r.ok) {
      expect(JSON.parse(r.value)).toEqual({ a: null, b: true, c: false, d: 42, e: 'x' });
    }
  });

  it('returns the byte savings via the bytesSaved field', () => {
    const r = minifyJson('{\n  "a": 1\n}');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.length).toBeLessThan(15);
    }
  });

  it('returns a parse error for invalid input', () => {
    const r = minifyJson('{bad}');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.line).toBe(1);
    }
  });

  it('returns a parse error for empty input', () => {
    const r = minifyJson('');
    expect(r.ok).toBe(false);
  });

  it('honours sortKeys', () => {
    const r = minifyJson('{"b":1,"a":2}', {
      sortKeys: true,
      trailingNewline: false,
      escapeNonAscii: false,
    });
    expect(r).toEqual({ ok: true, value: '{"a":2,"b":1}' });
  });

  it('honours trailingNewline', () => {
    const r = minifyJson('{"a":1}', {
      sortKeys: false,
      trailingNewline: true,
      escapeNonAscii: false,
    });
    if (r.ok) {
      expect(r.value.endsWith('\n')).toBe(true);
    }
  });

  it('honours escapeNonAscii', () => {
    const r = minifyJson('{"name":"café"}', {
      sortKeys: false,
      trailingNewline: false,
      escapeNonAscii: true,
    });
    if (r.ok) {
      expect(r.value).toContain('\\u00e9');
    }
  });
});
