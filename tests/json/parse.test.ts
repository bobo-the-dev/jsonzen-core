import { describe, it, expect } from 'vitest';

import { _internals, parseJson } from '../../src/json/parse';

describe('parseJson', () => {
  describe('valid input', () => {
    it('parses an object', () => {
      const r = parseJson('{"a":1,"b":"two"}');
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value).toEqual({ a: 1, b: 'two' });
      }
    });

    it('parses an array', () => {
      const r = parseJson('[1,2,3]');
      expect(r).toEqual({ ok: true, value: [1, 2, 3] });
    });

    it('parses primitives', () => {
      expect(parseJson('42')).toEqual({ ok: true, value: 42 });
      expect(parseJson('"hi"')).toEqual({ ok: true, value: 'hi' });
      expect(parseJson('true')).toEqual({ ok: true, value: true });
      expect(parseJson('false')).toEqual({ ok: true, value: false });
      expect(parseJson('null')).toEqual({ ok: true, value: null });
    });

    it('parses nested structures', () => {
      const r = parseJson('{"a":[1,{"b":"c"}],"d":null}');
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value).toEqual({ a: [1, { b: 'c' }], d: null });
      }
    });

    it('handles unicode strings', () => {
      const r = parseJson('"caf\\u00e9 \\u4e2d\\u6587 \\ud83c\\udf89"');
      expect(r).toEqual({ ok: true, value: 'café 中文 🎉' });
    });

    it('strips a leading BOM', () => {
      const r = parseJson('﻿{"a":1}');
      expect(r).toEqual({ ok: true, value: { a: 1 } });
    });

    it('parses deeply nested input without blowing up', () => {
      const depth = 500;
      const text = `${'['.repeat(depth)}0${']'.repeat(depth)}`;
      const r = parseJson(text);
      expect(r.ok).toBe(true);
    });
  });

  describe('invalid input', () => {
    it('returns an error for an empty string', () => {
      const r = parseJson('');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.message).toMatch(/empty/i);
        expect(r.error.line).toBe(1);
        expect(r.error.column).toBe(1);
      }
    });

    it('returns an error for whitespace-only input', () => {
      const r = parseJson('   \n  \n  ');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.line).toBe(1);
      }
    });

    it('returns an error for an unquoted key', () => {
      const r = parseJson('{a:1}');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.line).toBe(1);
        expect(r.error.column).toBeGreaterThanOrEqual(1);
      }
    });

    it('returns an error for a trailing comma', () => {
      const r = parseJson('{"a":1,}');
      expect(r.ok).toBe(false);
    });

    it('returns an error for an unterminated string', () => {
      const r = parseJson('{"a":"oops}');
      expect(r.ok).toBe(false);
    });

    it('returns an error for non-JSON input', () => {
      const r = parseJson('hello');
      expect(r.ok).toBe(false);
    });

    it('reports correct line/column for an error on a later line', () => {
      const r = parseJson('{\n  "a": 1,\n  bad\n}');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.line).toBeGreaterThanOrEqual(2);
      }
    });

    it('strips position annotations from the human message', () => {
      const r = parseJson('{bad}');
      if (!r.ok) {
        expect(r.error.message).not.toMatch(/at position/);
        expect(r.error.message).not.toMatch(/\(line \d+ column \d+\)/);
      }
    });
  });
});

describe('parseJson internals (engine-format fallbacks)', () => {
  it('extracts line/column from a Firefox-style message', () => {
    const out = _internals.extractError(
      'JSON.parse: unexpected character at line 3 column 5 of the JSON data',
      '',
    );
    expect(out).toEqual({
      message: 'JSON.parse: unexpected character',
      line: 3,
      column: 5,
    });
  });

  it('falls back to 1:1 when no recognizable position is in the message', () => {
    const out = _internals.extractError('Generic error with no offsets', '');
    expect(out).toEqual({
      message: 'Generic error with no offsets',
      line: 1,
      column: 1,
    });
  });

  it('extracts line/column from a V8 parenthesised tail', () => {
    const out = _internals.extractError(
      'Unexpected token \'b\', "{bad}" is not valid JSON (line 5 column 12)',
      '{bad}',
    );
    expect(out.line).toBe(5);
    expect(out.column).toBe(12);
  });

  it('extracts position-only V8 messages and converts to line/column', () => {
    const input = 'a\nbb\nccc';
    const out = _internals.extractError('Bad something at position 5', input);
    expect(out.line).toBe(3);
    expect(out.column).toBeGreaterThanOrEqual(1);
  });

  it('positionToLineCol clamps positions past the end of input', () => {
    const r = _internals.positionToLineCol('abc', 100);
    expect(r).toEqual({ line: 1, column: 4 });
  });

  it('positionToLineCol counts newlines into line numbers', () => {
    const r = _internals.positionToLineCol('a\nb\nc', 4);
    expect(r.line).toBe(3);
  });

  it('cleanMessage strips Firefox tail and V8 annotations', () => {
    expect(_internals.cleanMessage('Boom at line 2 column 3 of the JSON data')).toBe('Boom');
    expect(_internals.cleanMessage('Boom at position 4')).toBe('Boom');
    expect(_internals.cleanMessage('Boom (line 1 column 2)')).toBe('Boom');
  });

  describe('size cap', () => {
    it('rejects input above the configured maxBytes', () => {
      const big = `"${'x'.repeat(2000)}"`;
      const r = parseJson(big, { maxBytes: 1000 });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('too-large');
      }
    });

    it('accepts input under the cap', () => {
      const r = parseJson('{"a":1}', { maxBytes: 1000 });
      expect(r.ok).toBe(true);
    });

    it('uses default cap (5 MiB) when no override is given', () => {
      // Generate a payload over 5 MiB to confirm the default kicks in.
      const big = `"${'x'.repeat(6 * 1024 * 1024)}"`;
      const r = parseJson(big);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('too-large');
      }
    });
  });
});
