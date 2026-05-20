import { describe, it, expect } from 'vitest';

import { diffJson } from '../../src/json/diff';

describe('diffJson', () => {
  it('returns a no-op delta when both sides are identical', () => {
    const r = diffJson('{"a":1}', '{"a":1}');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.changes.length).toBe(0);
      expect(r.value.identical).toBe(true);
    }
  });

  it('reports added keys', () => {
    const r = diffJson('{}', '{"a":1}');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'added' && c.path === '/a')).toBe(true);
    }
  });

  it('reports removed keys', () => {
    const r = diffJson('{"a":1}', '{}');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'removed' && c.path === '/a')).toBe(true);
    }
  });

  it('reports modified values', () => {
    const r = diffJson('{"a":1}', '{"a":2}');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'modified' && c.path === '/a')).toBe(true);
    }
  });

  it('reports nested modifications', () => {
    const r = diffJson('{"a":{"b":1}}', '{"a":{"b":2}}');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.path === '/a/b')).toBe(true);
    }
  });

  it('returns a parse error for invalid left input', () => {
    const r = diffJson('{bad}', '{"a":1}');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.side).toBe('left');
    }
  });

  it('returns a parse error for invalid right input', () => {
    const r = diffJson('{"a":1}', '{bad}');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.side).toBe('right');
    }
  });

  it('returns a parse error for empty inputs', () => {
    expect(diffJson('', '{}').ok).toBe(false);
    expect(diffJson('{}', '').ok).toBe(false);
  });

  it('reports a type-change as a modification', () => {
    const r = diffJson('{"a":1}', '{"a":"1"}');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'modified' && c.path === '/a')).toBe(true);
    }
  });

  it('detects array length changes', () => {
    const r = diffJson('[1,2]', '[1,2,3]');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'added' && c.path === '/2')).toBe(true);
    }
  });

  it('detects array removed elements when left is longer than right', () => {
    const r = diffJson('[1,2,3]', '[1,2]');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'removed' && c.path === '/2')).toBe(true);
    }
  });

  it('reports a root-level scalar modification with path "/"', () => {
    const r = diffJson('1', '2');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.changes).toHaveLength(1);
      expect(r.value.changes[0]?.path).toBe('/');
      expect(r.value.changes[0]?.kind).toBe('modified');
    }
  });

  it('detects object key-count changes', () => {
    const r = diffJson('{"a":1}', '{"a":1,"b":2}');
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'added' && c.path === '/b')).toBe(true);
    }
  });

  it('escapes "/" in key names as ~1 in the path', () => {
    const r = diffJson('{}', '{"a/b":1}');
    if (r.ok) {
      expect(r.value.changes[0]?.path).toBe('/a~1b');
    }
  });

  it('considers arrays of different lengths as not deep-equal', () => {
    const r = diffJson('{"a":[1,2,3]}', '{"a":[1,2,3,4]}');
    if (r.ok) {
      expect(r.value.identical).toBe(false);
    }
  });

  it('considers objects with different key counts as not deep-equal nested', () => {
    const r = diffJson('{"x":{"a":1}}', '{"x":{"a":1,"b":2}}');
    if (r.ok) {
      expect(r.value.identical).toBe(false);
    }
  });

  it('treats deeply equal arrays/objects as identical', () => {
    const r = diffJson('{"x":[{"a":1}]}', '{"x":[{"a":1}]}');
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });
});

describe('diffJson · config', () => {
  const baseConfig = {
    arrayMatching: 'position' as const,
    coerceTypes: false,
    ignoreCase: false,
    ignoreWhitespace: false,
    depthLimit: Number.POSITIVE_INFINITY,
    inlineHighlight: 'line' as const,
  };

  it('coerceTypes=true treats 1 == "1" as equal', () => {
    const r = diffJson('{"a":1}', '{"a":"1"}', { ...baseConfig, coerceTypes: true });
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });

  it('ignoreCase=true treats "JSON" == "json"', () => {
    const r = diffJson('{"a":"JSON"}', '{"a":"json"}', { ...baseConfig, ignoreCase: true });
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });

  it('ignoreWhitespace=true collapses whitespace in strings', () => {
    const r = diffJson('{"a":"hello   world"}', '{"a":"hello world"}', {
      ...baseConfig,
      ignoreWhitespace: true,
    });
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });

  it('arrayMatching="value" matches reordered arrays as equal', () => {
    const r = diffJson('[1,2,3]', '[3,1,2]', { ...baseConfig, arrayMatching: 'value' });
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });

  it('arrayMatching="value" still reports added/removed elements', () => {
    const r = diffJson('[1,2]', '[2,3]', { ...baseConfig, arrayMatching: 'value' });
    if (r.ok) {
      expect(r.value.changes.some((c) => c.kind === 'removed')).toBe(true);
      expect(r.value.changes.some((c) => c.kind === 'added')).toBe(true);
    }
  });

  it('depthLimit collapses deep modifications into a single change at the limit', () => {
    const r = diffJson('{"a":{"b":{"c":1}}}', '{"a":{"b":{"c":2}}}', {
      ...baseConfig,
      depthLimit: 1,
    });
    if (r.ok) {
      // Limit hits at depth 1, so we get a single 'modified' for /a (not /a/b/c)
      expect(r.value.changes).toHaveLength(1);
      expect(r.value.changes[0]?.path).toBe('/a');
    }
  });

  it('depthLimit=0 fires at the root and reports path "/"', () => {
    const r = diffJson('{"a":1}', '{"a":2}', { ...baseConfig, depthLimit: 0 });
    if (r.ok) {
      expect(r.value.changes).toHaveLength(1);
      expect(r.value.changes[0]?.path).toBe('/');
    }
  });

  it('coerceTypes considers scalars equal across each scalar type on both sides', () => {
    // Exercises bothScalar across number/boolean/null on the b side too,
    // so every scalar-type check is reached.
    const r = diffJson(
      '{"n":"1","b":"true","z":"null","s":1}',
      '{"n":1,"b":true,"z":null,"s":"1"}',
      {
        ...baseConfig,
        coerceTypes: true,
      },
    );
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });

  it('coerceTypes considers null == "null" via String()', () => {
    // bothScalar must accept booleans, numbers, strings, and null on both
    // sides — coerce them, and the comparison becomes a string equality.
    const r = diffJson('{"a":null,"b":true}', '{"a":"null","b":"true"}', {
      ...baseConfig,
      coerceTypes: true,
    });
    if (r.ok) {
      expect(r.value.identical).toBe(true);
    }
  });
});
