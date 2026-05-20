import { describe, expect, it } from 'vitest';

import { locateJsonPointers } from '../../src/json/locate';

describe('locateJsonPointers', () => {
  it('locates the root of a primitive', () => {
    const locs = locateJsonPointers('42');
    expect(locs.get('')).toEqual({
      startLine: 1,
      startColumn: 1,
      endLine: 1,
      endColumn: 3,
    });
  });

  it('locates top-level object keys', () => {
    const text = '{\n  "name": "Ana",\n  "age": 30\n}';
    const locs = locateJsonPointers(text);
    const name = locs.get('/name');
    const age = locs.get('/age');
    expect(name?.startLine).toBe(2);
    expect(age?.startLine).toBe(3);
  });

  it('locates nested object paths', () => {
    const text = '{\n  "user": {\n    "id": 1\n  }\n}';
    const locs = locateJsonPointers(text);
    expect(locs.get('/user/id')?.startLine).toBe(3);
  });

  it('locates array elements by index', () => {
    const text = '[\n  "a",\n  "b",\n  "c"\n]';
    const locs = locateJsonPointers(text);
    expect(locs.get('/0')?.startLine).toBe(2);
    expect(locs.get('/1')?.startLine).toBe(3);
    expect(locs.get('/2')?.startLine).toBe(4);
  });

  it('escapes ~ and / in object keys per RFC 6901', () => {
    const text = '{"a/b": 1, "c~d": 2}';
    const locs = locateJsonPointers(text);
    expect(locs.has('/a~1b')).toBe(true);
    expect(locs.has('/c~0d')).toBe(true);
  });

  it('handles deeply nested mixed structures', () => {
    const text =
      '{\n  "store": {\n    "book": [\n      {"title": "X"},\n      {"title": "Y"}\n    ]\n  }\n}';
    const locs = locateJsonPointers(text);
    expect(locs.get('/store/book/0/title')?.startLine).toBe(4);
    expect(locs.get('/store/book/1/title')?.startLine).toBe(5);
  });

  it('returns an empty map for empty input', () => {
    expect(locateJsonPointers('').size).toBe(0);
  });

  it('handles strings with escape sequences in keys', () => {
    const text = '{\n  "a\\nb": 1,\n  "c\\td": 2,\n  "e\\"f": 3\n}';
    const locs = locateJsonPointers(text);
    expect(locs.get('/a\nb')?.startLine).toBe(2);
    expect(locs.get('/c\td')?.startLine).toBe(3);
    expect(locs.get('/e"f')?.startLine).toBe(4);
  });

  it('handles unicode escapes in keys', () => {
    const text = '{"\\u00e9": 1}';
    const locs = locateJsonPointers(text);
    expect(locs.has('/é')).toBe(true);
  });

  it('parses string values without confusing the structure', () => {
    const text = '{\n  "msg": "hello \\"world\\"",\n  "ok": true\n}';
    const locs = locateJsonPointers(text);
    expect(locs.get('/ok')?.startLine).toBe(3);
  });

  it('throws on malformed input (unterminated string)', () => {
    expect(() => locateJsonPointers('"open')).toThrow();
  });

  it('throws on malformed input (bad array delimiter)', () => {
    expect(() => locateJsonPointers('[1 2]')).toThrow();
  });

  it('throws on malformed input (bad object delimiter)', () => {
    // After parsing `"a": 1`, the parser expects either `,` or `}` —
    // a stray `:` should bail.
    expect(() => locateJsonPointers('{"a": 1 :')).toThrow();
  });

  it('throws on malformed input (missing colon after object key)', () => {
    expect(() => locateJsonPointers('{"a" 1}')).toThrow();
  });

  it('handles empty objects and empty arrays', () => {
    const locs = locateJsonPointers('{\n  "obj": {},\n  "arr": []\n}');
    expect(locs.get('/obj')?.startLine).toBe(2);
    expect(locs.get('/arr')?.startLine).toBe(3);
  });
});
