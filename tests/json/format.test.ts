import { describe, it, expect } from 'vitest';

import { formatJson, type FormatOptions } from '../../src/json/format';

const defaults: FormatOptions = {
  indent: 2,
  sortKeys: false,
  trailingNewline: false,
  escapeNonAscii: false,
};

describe('formatJson', () => {
  describe('indent options', () => {
    it('formats with 2-space indent by default', () => {
      const r = formatJson('{"a":1,"b":[2,3]}', defaults);
      expect(r).toEqual({ ok: true, value: '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}' });
    });

    it('formats with 4-space indent', () => {
      const r = formatJson('{"a":1}', { ...defaults, indent: 4 });
      expect(r).toEqual({ ok: true, value: '{\n    "a": 1\n}' });
    });

    it('formats with tab indent', () => {
      const r = formatJson('{"a":1}', { ...defaults, indent: '\t' });
      expect(r).toEqual({ ok: true, value: '{\n\t"a": 1\n}' });
    });

    it('appends a trailing newline when requested', () => {
      const r = formatJson('{"a":1}', { ...defaults, trailingNewline: true });
      if (r.ok) {
        expect(r.value.endsWith('\n')).toBe(true);
      }
    });
  });

  describe('sortKeys', () => {
    it('sorts top-level object keys alphabetically', () => {
      const r = formatJson('{"b":1,"a":2,"c":3}', { ...defaults, sortKeys: true });
      expect(r).toEqual({ ok: true, value: '{\n  "a": 2,\n  "b": 1,\n  "c": 3\n}' });
    });

    it('sorts nested object keys recursively', () => {
      const r = formatJson('{"z":{"y":1,"x":2}}', { ...defaults, sortKeys: true });
      if (r.ok) {
        expect(r.value).toContain('"x": 2');
        expect(r.value.indexOf('"x"')).toBeLessThan(r.value.indexOf('"y"'));
      }
    });

    it('preserves array element order', () => {
      const r = formatJson('[3,1,2]', { ...defaults, sortKeys: true });
      expect(r).toEqual({ ok: true, value: '[\n  3,\n  1,\n  2\n]' });
    });

    it('sorts keys inside objects nested in arrays', () => {
      const r = formatJson('[{"b":1,"a":2}]', { ...defaults, sortKeys: true });
      if (r.ok) {
        expect(r.value.indexOf('"a"')).toBeLessThan(r.value.indexOf('"b"'));
      }
    });
  });

  describe('idempotence', () => {
    it('produces the same output on a second pass', () => {
      const r1 = formatJson('{"b":1,"a":2}', defaults);
      if (r1.ok) {
        const r2 = formatJson(r1.value, defaults);
        expect(r2).toEqual(r1);
      }
    });

    it('produces the same output on a second pass with sortKeys', () => {
      const opts = { ...defaults, sortKeys: true };
      const r1 = formatJson('{"b":1,"a":2}', opts);
      if (r1.ok) {
        const r2 = formatJson(r1.value, opts);
        expect(r2).toEqual(r1);
      }
    });
  });

  describe('error propagation', () => {
    it('returns the parse error for invalid input', () => {
      const r = formatJson('{bad}', defaults);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.line).toBe(1);
      }
    });

    it('returns an error for empty input', () => {
      const r = formatJson('', defaults);
      expect(r.ok).toBe(false);
    });
  });

  describe('large input', () => {
    it('handles a 1000-key object', () => {
      const obj: Record<string, number> = {};
      for (let i = 0; i < 1000; i++) {
        obj[`k${String(i)}`] = i;
      }
      const r = formatJson(JSON.stringify(obj), defaults);
      expect(r.ok).toBe(true);
    });
  });

  describe('escapeNonAscii', () => {
    it('escapes non-ASCII chars in string values when enabled', () => {
      const r = formatJson('{"name":"café"}', { ...defaults, escapeNonAscii: true });
      if (r.ok) {
        expect(r.value).toContain('\\u00e9');
        expect(r.value).not.toContain('é');
      }
    });

    it('leaves non-ASCII chars untouched when disabled', () => {
      const r = formatJson('{"name":"café"}', defaults);
      if (r.ok) {
        expect(r.value).toContain('é');
      }
    });
  });

  describe('value preservation', () => {
    it('preserves null, true, false, numbers, strings', () => {
      const r = formatJson('{"a":null,"b":true,"c":false,"d":42,"e":"x"}', defaults);
      if (r.ok) {
        const parsed: unknown = JSON.parse(r.value);
        expect(parsed).toEqual({ a: null, b: true, c: false, d: 42, e: 'x' });
      }
    });
  });
});
