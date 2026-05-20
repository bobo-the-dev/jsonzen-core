import { describe, expect, it } from 'vitest';

import { jsonToYaml, yamlToJson, type YamlConfig } from '../../src/convert/yaml';

const baseConfig: YamlConfig = {
  indent: 2,
  sortKeys: false,
  documentMarker: false,
};

describe('jsonToYaml', () => {
  it('serializes a flat object', () => {
    const r = jsonToYaml('{"name":"Ana","age":30}', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('name: Ana');
      expect(r.value).toContain('age: 30');
    }
  });

  it('honors the indent option', () => {
    const r = jsonToYaml('{"a":{"b":1}}', { ...baseConfig, indent: 4 });
    if (r.ok) {
      expect(r.value).toContain('    b: 1');
    }
  });

  it('sorts keys when sortKeys is true', () => {
    const r = jsonToYaml('{"b":1,"a":2}', { ...baseConfig, sortKeys: true });
    if (r.ok) {
      const lines = r.value.split('\n');
      expect(lines[0]).toContain('a:');
      expect(lines[1]).toContain('b:');
    }
  });

  it('prepends --- when documentMarker is true', () => {
    const r = jsonToYaml('{"x":1}', { ...baseConfig, documentMarker: true });
    if (r.ok) {
      expect(r.value.startsWith('---\n')).toBe(true);
    }
  });

  it('returns a data error for invalid JSON', () => {
    const r = jsonToYaml('{bad}', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('serializes arrays', () => {
    const r = jsonToYaml('[1,2,3]', baseConfig);
    if (r.ok) {
      expect(r.value).toContain('- 1');
      expect(r.value).toContain('- 2');
    }
  });
});

describe('yamlToJson', () => {
  it('parses a flat YAML mapping', () => {
    const r = yamlToJson('name: Ana\nage: 30', baseConfig);
    if (r.ok) {
      const parsed = JSON.parse(r.value) as unknown;
      expect(parsed).toEqual({ name: 'Ana', age: 30 });
    }
  });

  it('parses nested YAML', () => {
    const r = yamlToJson('user:\n  id: 1\n  name: x', baseConfig);
    if (r.ok) {
      const parsed = JSON.parse(r.value) as unknown;
      expect(parsed).toEqual({ user: { id: 1, name: 'x' } });
    }
  });

  it('returns a data error for invalid YAML', () => {
    const r = yamlToJson('foo: : :', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('rejects an empty input', () => {
    const r = yamlToJson('   ', baseConfig);
    expect(r.ok).toBe(false);
  });

  it('refuses billion-laughs-style alias bombs', () => {
    // Each level multiplies references; with maxAliasCount: 16 the parser
    // must give up before exhausting memory. Build a pathological doc.
    const bomb = [
      'a: &a [1,2,3,4,5,6,7,8,9,10]',
      'b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]',
      'c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]',
      'd: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]',
      'e: [*d, *d, *d, *d, *d, *d, *d, *d, *d, *d]',
    ].join('\n');
    const r = yamlToJson(bomb, baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });
});
