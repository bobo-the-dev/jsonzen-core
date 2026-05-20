import { describe, expect, it } from 'vitest';

import { jsonToZodSchema } from '../../src/convert/to-zod';

const baseConfig = { schemaName: 'sample', withExport: true };

describe('jsonToZodSchema', () => {
  it('generates a zod schema from a flat object', async () => {
    const r = await jsonToZodSchema('{"name":"Ana","age":30}', baseConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatch(/z\.object/);
      expect(r.value).toMatch(/name/);
      expect(r.value).toMatch(/age/);
    }
  });

  it('respects the schemaName option', async () => {
    const r = await jsonToZodSchema('{"x":1}', { ...baseConfig, schemaName: 'CustomSchema' });
    if (r.ok) {
      expect(r.value).toMatch(/CustomSchema/);
    }
  });

  it('returns a parse error for invalid JSON', async () => {
    const r = await jsonToZodSchema('{bad}', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('omits export when withExport is false', async () => {
    const r = await jsonToZodSchema('{"a":1}', { ...baseConfig, withExport: false });
    if (r.ok) {
      expect(r.value.startsWith('export')).toBe(false);
    }
  });

  it('reports a convert error when the generator overflows the call stack', async () => {
    // Build a JSON value nested deep enough to exceed json-to-zod's
    // recursion budget. The library throws a RangeError, which exercises
    // the catch in jsonToZodSchema.
    let json = '1';
    for (let i = 0; i < 15_000; i += 1) {
      json = `{"x":${json}}`;
    }
    const r = await jsonToZodSchema(json, baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('convert');
    }
  });
});
