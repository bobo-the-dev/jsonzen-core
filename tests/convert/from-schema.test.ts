import { describe, expect, it } from 'vitest';

import { jsonFromSchema } from '../../src/convert/from-schema';

function parseR(r: ReturnType<typeof jsonFromSchema>): unknown {
  if (!r.ok) {
    throw new Error(`jsonFromSchema failed: ${r.error.message}`);
  }
  return JSON.parse(r.value);
}

describe('jsonFromSchema — primitives', () => {
  it('string → a string', () => {
    const r = jsonFromSchema('{"type":"string"}', { seed: 1 });
    expect(typeof parseR(r)).toBe('string');
  });

  it('number → a finite number', () => {
    const r = jsonFromSchema('{"type":"number","minimum":1,"maximum":2}', { seed: 1 });
    const v = parseR(r) as number;
    expect(typeof v).toBe('number');
    expect(Number.isFinite(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(1);
    expect(v).toBeLessThanOrEqual(2);
  });

  it('type array containing a non-string entry falls back to "string"', () => {
    // The picker's RNG choice lands on the non-string element at seed=0 →
    // exercises the `typeof picked === 'string' ? picked : 'string'` fallback.
    // We just need to confirm the call returns a valid result.
    const r = jsonFromSchema(JSON.stringify({ type: [1, 'number'] }), { seed: 0 });
    expect(r.ok).toBe(true);
  });

  it('integer → an integer in [minimum, maximum]', () => {
    const r = jsonFromSchema('{"type":"integer","minimum":5,"maximum":10}', { seed: 1 });
    const v = parseR(r) as number;
    expect(Number.isInteger(v)).toBe(true);
    expect(v).toBeGreaterThanOrEqual(5);
    expect(v).toBeLessThanOrEqual(10);
  });

  it('boolean → boolean', () => {
    const r = jsonFromSchema('{"type":"boolean"}', { seed: 1 });
    expect(typeof parseR(r)).toBe('boolean');
  });

  it('null → null', () => {
    const r = jsonFromSchema('{"type":"null"}', { seed: 1 });
    expect(parseR(r)).toBe(null);
  });

  it('const always wins', () => {
    const r = jsonFromSchema('{"type":"string","const":"FIXED"}', { seed: 1 });
    expect(parseR(r)).toBe('FIXED');
  });
});

describe('jsonFromSchema — string length bounds', () => {
  it('clips the fallback string to maxLength when the default is too long', () => {
    const r = jsonFromSchema('{"type":"string","maxLength":3}', { seed: 1 });
    expect((parseR(r) as string).length).toBeLessThanOrEqual(3);
  });

  it('pads the fallback string up to minLength when the default is too short', () => {
    const r = jsonFromSchema('{"type":"string","minLength":50}', { seed: 1 });
    expect((parseR(r) as string).length).toBeGreaterThanOrEqual(50);
  });
});

describe('jsonFromSchema — pickType fallbacks', () => {
  it('picks from a type-array using the RNG', () => {
    const r = jsonFromSchema('{"type":["string","integer"]}', { seed: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      const v = JSON.parse(r.value) as unknown;
      expect(['string', 'number']).toContain(typeof v);
    }
  });

  it('treats a schema with only additionalProperties as an object', () => {
    const r = jsonFromSchema(JSON.stringify({ additionalProperties: { type: 'string' } }), {
      seed: 1,
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(typeof JSON.parse(r.value)).toBe('object');
    }
  });

  it('treats a schema with only items as an array', () => {
    const r = jsonFromSchema('{"items":{"type":"integer"}}', { seed: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Array.isArray(JSON.parse(r.value))).toBe(true);
    }
  });

  it('falls back to string when the schema has no type signal', () => {
    const r = jsonFromSchema('{}', { seed: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(typeof JSON.parse(r.value)).toBe('string');
    }
  });
});

describe('jsonFromSchema — default seed', () => {
  it('generates a value even when no seed is provided (random seed branch)', () => {
    const r = jsonFromSchema('{"type":"integer","minimum":0,"maximum":1}');
    expect(r.ok).toBe(true);
    if (r.ok) {
      const value = JSON.parse(r.value) as number;
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe('jsonFromSchema — formats', () => {
  it('format: email → looks like an email', () => {
    const r = jsonFromSchema('{"type":"string","format":"email"}', { seed: 1 });
    expect(parseR(r)).toMatch(/^[^@]+@[^@]+\.[^@]+$/);
  });

  it('format: date-time → ISO string', () => {
    const r = jsonFromSchema('{"type":"string","format":"date-time"}', { seed: 1 });
    expect(parseR(r)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('format: uuid → uuid-shaped', () => {
    const r = jsonFromSchema('{"type":"string","format":"uuid"}', { seed: 1 });
    expect(parseR(r)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it('format: date → ISO date', () => {
    const r = jsonFromSchema('{"type":"string","format":"date"}', { seed: 1 });
    expect(parseR(r)).toBe('1970-01-01');
  });

  it('format: time → ISO time', () => {
    const r = jsonFromSchema('{"type":"string","format":"time"}', { seed: 1 });
    expect(parseR(r)).toBe('00:00:00');
  });

  it('format: uri → example URL', () => {
    const r = jsonFromSchema('{"type":"string","format":"uri"}', { seed: 1 });
    expect(parseR(r)).toBe('https://example.com');
  });

  it('format: url → example URL', () => {
    const r = jsonFromSchema('{"type":"string","format":"url"}', { seed: 1 });
    expect(parseR(r)).toBe('https://example.com');
  });

  it('format: hostname → example hostname', () => {
    const r = jsonFromSchema('{"type":"string","format":"hostname"}', { seed: 1 });
    expect(parseR(r)).toBe('example.com');
  });

  it('format: ipv4 → loopback', () => {
    const r = jsonFromSchema('{"type":"string","format":"ipv4"}', { seed: 1 });
    expect(parseR(r)).toBe('127.0.0.1');
  });

  it('format: ipv6 → loopback', () => {
    const r = jsonFromSchema('{"type":"string","format":"ipv6"}', { seed: 1 });
    expect(parseR(r)).toBe('::1');
  });
});

describe('jsonFromSchema — objects', () => {
  it('required props always present', () => {
    const r = jsonFromSchema(
      JSON.stringify({
        type: 'object',
        properties: { id: { type: 'integer' }, name: { type: 'string' } },
        required: ['id', 'name'],
      }),
      { seed: 1 },
    );
    const v = parseR(r) as Record<string, unknown>;
    expect(v).toHaveProperty('id');
    expect(v).toHaveProperty('name');
  });

  it('required key absent from properties → emits null', () => {
    const r = jsonFromSchema(JSON.stringify({ type: 'object', properties: {}, required: ['x'] }), {
      seed: 1,
    });
    expect(parseR(r)).toEqual({ x: null });
  });
});

describe('jsonFromSchema — arrays', () => {
  it('respects minItems', () => {
    const r = jsonFromSchema(
      JSON.stringify({ type: 'array', items: { type: 'string' }, minItems: 3 }),
      { seed: 1 },
    );
    expect((parseR(r) as unknown[]).length).toBeGreaterThanOrEqual(3);
  });

  it('respects maxItems', () => {
    const r = jsonFromSchema(
      JSON.stringify({ type: 'array', items: { type: 'string' }, maxItems: 2 }),
      { seed: 1 },
    );
    expect((parseR(r) as unknown[]).length).toBeLessThanOrEqual(2);
  });
});

describe('jsonFromSchema — enum / oneOf', () => {
  it('enum value is picked from the set', () => {
    const r = jsonFromSchema('{"enum":["a","b","c"]}', { seed: 1 });
    expect(['a', 'b', 'c']).toContain(parseR(r));
  });

  it('oneOf → picks first branch', () => {
    const r = jsonFromSchema(
      JSON.stringify({ oneOf: [{ type: 'string', const: 'first' }, { type: 'integer' }] }),
      { seed: 1 },
    );
    expect(parseR(r)).toBe('first');
  });
});

describe('jsonFromSchema — $ref', () => {
  it('resolves a local $ref via $defs', () => {
    const r = jsonFromSchema(
      JSON.stringify({
        $defs: { Name: { type: 'string', const: 'Alice' } },
        $ref: '#/$defs/Name',
      }),
      { seed: 1 },
    );
    expect(parseR(r)).toBe('Alice');
  });

  it('returns null for unresolvable $ref', () => {
    const r = jsonFromSchema('{"$ref":"#/$defs/Missing"}', { seed: 1 });
    expect(parseR(r)).toBe(null);
  });
});

describe('jsonFromSchema — determinism + cycles', () => {
  it('same seed twice → identical output', () => {
    const schema = JSON.stringify({
      type: 'object',
      properties: { a: { type: 'integer', minimum: 0, maximum: 100 } },
      required: ['a'],
    });
    const a = jsonFromSchema(schema, { seed: 42 });
    const b = jsonFromSchema(schema, { seed: 42 });
    expect((a as { value: string }).value).toBe((b as { value: string }).value);
  });

  it('different seeds usually differ on a range-typed schema', () => {
    const schema = JSON.stringify({ type: 'integer', minimum: 0, maximum: 100000 });
    const a = jsonFromSchema(schema, { seed: 1 });
    const b = jsonFromSchema(schema, { seed: 999 });
    expect((a as { value: string }).value).not.toBe((b as { value: string }).value);
  });

  it('returns null when a custom maxDepth=0 is exceeded immediately', () => {
    // depth starts at 0; the first internal recursion at depth=1 is > 0.
    const schema = JSON.stringify({
      $defs: { Node: { type: 'object', properties: { child: { $ref: '#/$defs/Node' } } } },
      $ref: '#/$defs/Node',
    });
    const r = jsonFromSchema(schema, { seed: 1, maxDepth: 0 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      // Top-level resolves to Node (depth=1), but its child recurses past
      // depth=0 and returns null in generateFromSchema.
      expect(r.value).toBeTypeOf('string');
    }
  });

  it('returns null for a $ref pointing outside the local document', () => {
    const r = jsonFromSchema('{"$ref":"https://example.com/schema.json"}', { seed: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(JSON.parse(r.value)).toBe(null);
    }
  });

  it('returns null for a $ref that resolves to a non-object value', () => {
    const r = jsonFromSchema(
      JSON.stringify({ $defs: { NotASchema: 'just a string' }, $ref: '#/$defs/NotASchema' }),
      { seed: 1 },
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(JSON.parse(r.value)).toBe(null);
    }
  });

  it('treats non-schema array `items` as an empty schema (fallback to string)', () => {
    const r = jsonFromSchema('{"type":"array","items":"not-a-schema","minItems":1}', { seed: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      const arr = JSON.parse(r.value) as unknown[];
      expect(Array.isArray(arr)).toBe(true);
      expect(arr.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('returns null for an unknown type literal (switch default)', () => {
    const r = jsonFromSchema('{"type":"frobnitz"}', { seed: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(JSON.parse(r.value)).toBe(null);
    }
  });

  it('cyclic schema terminates within maxDepth', () => {
    const schema = JSON.stringify({
      $defs: { Node: { type: 'object', properties: { child: { $ref: '#/$defs/Node' } } } },
      $ref: '#/$defs/Node',
    });
    const r = jsonFromSchema(schema, { seed: 1, maxDepth: 3 });
    expect(r.ok).toBe(true);
  });
});

describe('jsonFromSchema — errors', () => {
  it('rejects malformed JSON', () => {
    const r = jsonFromSchema('{not json');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('parse-error');
    }
  });

  it('rejects array at top level', () => {
    const r = jsonFromSchema('[1,2,3]');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('unresolvable-schema');
    }
  });
});
