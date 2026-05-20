import { describe, expect, it } from 'vitest';

import { jsonToTypeScript } from '../../src/convert/to-typescript';

const baseConfig = {
  topLevelName: 'Sample',
  preferInterface: true,
  questionMarkOptional: true,
};

describe('jsonToTypeScript', () => {
  it('generates a TypeScript declaration from a flat object', async () => {
    const r = await jsonToTypeScript('{"name":"Ana","age":30}', baseConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatch(/Sample/);
      expect(r.value).toMatch(/name/);
      expect(r.value).toMatch(/age/);
    }
  });

  it('respects the topLevelName option', async () => {
    const r = await jsonToTypeScript('{"x":1}', { ...baseConfig, topLevelName: 'CustomType' });
    if (r.ok) {
      expect(r.value).toMatch(/CustomType/);
    }
  });

  it('returns a parse error for invalid JSON', async () => {
    const r = await jsonToTypeScript('{bad}', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('reports a convert error when quicktype overflows the call stack', async () => {
    // Deeply nested JSON makes quicktype recurse past the V8 stack budget.
    // The library throws a RangeError, which we catch and surface as a
    // convert-kind error.
    let json = '1';
    for (let i = 0; i < 3000; i += 1) {
      json = `{"x":${json}}`;
    }
    const r = await jsonToTypeScript(json, baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('convert');
    }
  });
});
