import { describe, expect, it } from 'vitest';

import { flattenJson, unflattenJson } from '../../src/json/flatten';

function parseR(r: ReturnType<typeof flattenJson>): Record<string, unknown> {
  if (!r.ok) {
    throw new Error('flatten failed');
  }
  return JSON.parse(r.value) as Record<string, unknown>;
}

describe('flattenJson — happy paths', () => {
  it('flattens a single-level nested object with default separator', () => {
    const r = flattenJson('{"a":{"b":1}}');
    expect(parseR(r)).toEqual({ 'a.b': 1 });
  });

  it('flattens a deeper nested object', () => {
    const r = flattenJson('{"a":{"b":{"c":1,"d":2}}}');
    expect(parseR(r)).toEqual({ 'a.b.c': 1, 'a.b.d': 2 });
  });

  it('emits arrays in bracket mode by default', () => {
    const r = flattenJson('{"a":[10,20]}');
    expect(parseR(r)).toEqual({ 'a[0]': 10, 'a[1]': 20 });
  });

  it('emits arrays in index mode when configured', () => {
    const r = flattenJson('{"a":[10,20]}', { arrayMode: 'index' });
    expect(parseR(r)).toEqual({ 'a.0': 10, 'a.1': 20 });
  });

  it('uses a custom separator', () => {
    const r = flattenJson('{"a":{"b":1}}', { separator: '/' });
    expect(parseR(r)).toEqual({ 'a/b': 1 });
  });

  it('leaves nested objects intact past maxDepth', () => {
    const r = flattenJson('{"a":{"b":{"c":1}}}', { maxDepth: 1 });
    expect(parseR(r)).toEqual({ a: { b: { c: 1 } } });
  });

  it('preserves null leaves (does not descend)', () => {
    const r = flattenJson('{"a":null,"b":{"c":null}}');
    expect(parseR(r)).toEqual({ a: null, 'b.c': null });
  });

  it('encodes empty objects + empty arrays at terminals', () => {
    const r = flattenJson('{"a":{},"b":[]}');
    expect(parseR(r)).toEqual({ a: {}, b: [] });
  });

  it('flattens a top-level scalar to the empty-string key', () => {
    const r = flattenJson('42');
    expect(parseR(r)).toEqual({ '': 42 });
  });

  it('flattens a top-level null to the empty-string key', () => {
    const r = flattenJson('null');
    expect(parseR(r)).toEqual({ '': null });
  });
});

describe('unflattenJson — happy paths', () => {
  it('reverses a basic flatten', () => {
    const r = unflattenJson('{"a.b":1}');
    expect(JSON.parse((r as { ok: true; value: string }).value)).toEqual({ a: { b: 1 } });
  });

  it('reverses bracket-mode array paths', () => {
    const r = unflattenJson('{"a[0]":10,"a[1]":20}');
    expect(JSON.parse((r as { ok: true; value: string }).value)).toEqual({ a: [10, 20] });
  });

  it('respects custom separator', () => {
    const r = unflattenJson('{"a/b":1}', { separator: '/' });
    expect(JSON.parse((r as { ok: true; value: string }).value)).toEqual({ a: { b: 1 } });
  });
});

describe('round-trip', () => {
  const FIXTURES: string[] = [
    '{"a":1}',
    '{"a":{"b":1}}',
    '{"a":{"b":{"c":1,"d":2}}}',
    '{"users":[{"id":1,"name":"A"},{"id":2,"name":"B"}]}',
    '{"empty":{},"emptyArr":[],"deep":{"nested":{"value":42}}}',
  ];

  for (const fixture of FIXTURES) {
    it(`round-trips ${fixture.slice(0, 40)}...`, () => {
      const flat = flattenJson(fixture);
      expect(flat.ok).toBe(true);
      if (flat.ok) {
        const back = unflattenJson(flat.value);
        expect(back.ok).toBe(true);
        if (back.ok) {
          expect(JSON.parse(back.value)).toEqual(JSON.parse(fixture));
        }
      }
    });
  }
});

describe('unflattenJson — conflict + parse errors', () => {
  it('rejects an empty path key (segments resolve to nothing)', () => {
    const r = unflattenJson('{"":1}');
    expect(r.ok).toBe(false);
    if (!r.ok && 'kind' in r.error) {
      expect(r.error.kind).toBe('conflicting-paths');
      expect(r.error.message).toMatch(/empty/i);
    }
  });

  it('treats a path with an unbalanced bracket as a plain object key', () => {
    // `foo[` doesn't match the bracketed-index regex; the parser falls
    // back to using the whole part as a literal object key.
    const r = unflattenJson('{"foo[":1}');
    expect(r.ok).toBe(true);
    if (r.ok) {
      const out = JSON.parse(r.value) as Record<string, unknown>;
      expect(out['foo[']).toBe(1);
    }
  });

  it('rejects conflicting object-vs-array at the same prefix', () => {
    // 'a' tries to be both an array element AND an object key.
    const r = unflattenJson('{"a[0]":1,"a.b":2}');
    expect(r.ok).toBe(false);
    if (!r.ok && 'kind' in r.error) {
      expect(r.error.kind).toBe('conflicting-paths');
    }
  });

  it('rejects scalar conflict (a then a.b)', () => {
    const r = unflattenJson('{"a":1,"a.b":2}');
    expect(r.ok).toBe(false);
  });

  it('rejects array input at the root', () => {
    const r = unflattenJson('[1,2,3]');
    expect(r.ok).toBe(false);
  });

  it('propagates parse errors from malformed JSON', () => {
    const r = unflattenJson('{not json');
    expect(r.ok).toBe(false);
  });
});

describe('flattenJson — parse errors', () => {
  it('propagates parse errors', () => {
    const r = flattenJson('{not json');
    expect(r.ok).toBe(false);
  });
});
