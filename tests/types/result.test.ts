import { describe, expect, it } from 'vitest';

import { err, ok, type Result } from '../../src/types/result';

describe('Result type', () => {
  describe('ok()', () => {
    it('wraps a value as a successful Result', () => {
      const r = ok(42);
      expect(r).toEqual({ ok: true, value: 42 });
    });

    it('preserves complex object values', () => {
      const value = { id: 1, name: 'Ada' };
      const r = ok(value);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value).toBe(value);
      }
    });
  });

  describe('err()', () => {
    it('wraps an error as a failed Result', () => {
      const r = err('boom');
      expect(r).toEqual({ ok: false, error: 'boom' });
    });

    it('preserves complex error objects', () => {
      const error = { code: 'PARSE_ERR', line: 3, column: 7 };
      const r = err(error);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error).toBe(error);
      }
    });
  });

  describe('discrimination', () => {
    it('narrows correctly via the ok flag', () => {
      const r: Result<number, string> = Math.random() > 1 ? ok(1) : err('nope');
      if (r.ok) {
        const v: number = r.value;
        expect(typeof v).toBe('number');
      } else {
        const e: string = r.error;
        expect(typeof e).toBe('string');
      }
    });
  });
});
