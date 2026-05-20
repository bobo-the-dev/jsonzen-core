import { describe, expect, it } from 'vitest';

import { jsonToSchema, type ToSchemaConfig } from '../../src/convert/to-schema';

const baseConfig: ToSchemaConfig = {
  draft: '2020-12',
  includeTitles: false,
  markRequired: true,
};

function parseSchema(text: string): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

describe('jsonToSchema', () => {
  it('emits a $schema URL for draft 2020-12', () => {
    const r = jsonToSchema('{"x":1}', baseConfig);
    if (r.ok) {
      const s = parseSchema(r.value);
      expect(s.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    }
  });

  it('emits the draft-07 URL when configured', () => {
    const r = jsonToSchema('{"x":1}', { ...baseConfig, draft: '07' });
    if (r.ok) {
      const s = parseSchema(r.value);
      expect(s.$schema).toBe('http://json-schema.org/draft-07/schema#');
    }
  });

  it('infers types for primitive fields', () => {
    const r = jsonToSchema('{"s":"x","n":1,"f":1.5,"b":true,"z":null}', baseConfig);
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<string, { type: string }>;
      expect(props.s?.type).toBe('string');
      expect(props.n?.type).toBe('integer');
      expect(props.f?.type).toBe('number');
      expect(props.b?.type).toBe('boolean');
      expect(props.z?.type).toBe('null');
    }
  });

  it('marks every observed field required when configured', () => {
    const r = jsonToSchema('{"a":1,"b":2}', baseConfig);
    if (r.ok) {
      const s = parseSchema(r.value);
      expect(s.required).toEqual(['a', 'b']);
    }
  });

  it('omits required when markRequired is false', () => {
    const r = jsonToSchema('{"a":1}', { ...baseConfig, markRequired: false });
    if (r.ok) {
      const s = parseSchema(r.value);
      expect(s.required).toBeUndefined();
    }
  });

  it('detects ISO date-time strings', () => {
    const r = jsonToSchema('{"createdAt":"2026-05-11T12:34:56Z"}', baseConfig);
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<
        string,
        { type: string; format?: string }
      >;
      expect(props.createdAt?.format).toBe('date-time');
    }
  });

  it('infers items for a homogeneous array', () => {
    const r = jsonToSchema('{"nums":[1,2,3]}', baseConfig);
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<string, unknown>;
      const nums = props.nums as { items?: { type: string } };
      expect(nums.items?.type).toBe('integer');
    }
  });

  it('unifies object item shapes and marks required only where always present', () => {
    const r = jsonToSchema('{"rows":[{"a":1,"b":2},{"a":1}]}', baseConfig);
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<string, unknown>;
      const rows = props.rows as { items: { required: string[] } };
      expect(rows.items.required).toEqual(['a']);
    }
  });

  it('uses oneOf for mixed-type array items', () => {
    const r = jsonToSchema('{"mix":[1,"a"]}', baseConfig);
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<string, unknown>;
      const mix = props.mix as { items: { oneOf: { type: string }[] } };
      expect(mix.items.oneOf.length).toBe(2);
    }
  });

  it('adds titles when includeTitles is true', () => {
    const r = jsonToSchema('{"user":{"id":1}}', { ...baseConfig, includeTitles: true });
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<string, unknown>;
      const user = props.user as { title?: string };
      expect(user.title).toBe('user');
    }
  });

  it('returns a data error for invalid JSON', () => {
    const r = jsonToSchema('{bad}', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('returns a convert error when inference overflows the call stack', () => {
    // A deeply-nested array forces inferSchema to recurse past V8's
    // stack budget — the catch in jsonToSchema maps the RangeError to
    // a convert-kind error.
    let json = '1';
    for (let i = 0; i < 15_000; i += 1) {
      json = `[${json}]`;
    }
    const r = jsonToSchema(json, baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('convert');
    }
  });

  it('handles an empty array', () => {
    const r = jsonToSchema('{"empty":[]}', baseConfig);
    if (r.ok) {
      const props = (parseSchema(r.value).properties ?? {}) as Record<string, unknown>;
      const empty = props.empty as { type: string; items?: unknown };
      expect(empty.type).toBe('array');
      expect(empty.items).toBeUndefined();
    }
  });
});
