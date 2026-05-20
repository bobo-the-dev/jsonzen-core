/**
 * Gap-closing tests for the @jsonzen/core coverage gate.
 *
 * Each block here exists to push a specific file from below the 95 % line
 * / 90 % branch bar over it. New behavior should NOT be tested here — it
 * belongs in the per-module test file. Treat this file as a punch list,
 * not a feature surface.
 */
import { describe, expect, it } from 'vitest';

import { csvToJson, type CsvConfig } from '../src/convert/csv';
import { jsonToPydantic, type ToPydanticConfig } from '../src/convert/to-pydantic';
import { yamlToJson, type YamlConfig } from '../src/convert/yaml';
import { validateJson } from '../src/json/validate';
import { MAX_CSV_CELL_BYTES, MAX_YAML_BYTES } from '../src/limits';

const csvConfig: CsvConfig = {
  delimiter: ',',
  newline: 'lf',
  hasHeader: true,
  quoteAll: false,
};

const yamlConfig: YamlConfig = {
  indent: 2,
  sortKeys: false,
  documentMarker: false,
};

const pydanticConfig: ToPydanticConfig = {
  topLevelName: 'Root',
  optionalSyntax: 'optional',
};

describe('coverage gaps: csv', () => {
  it('rejects a cell larger than MAX_CSV_CELL_BYTES', () => {
    const giant = 'a'.repeat(MAX_CSV_CELL_BYTES + 1);
    const csv = `name\n${giant}`;
    const r = csvToJson(csv, csvConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
      expect(r.error.message).toMatch(/MB/);
    }
  });
});

describe('coverage gaps: yaml', () => {
  it('rejects YAML input larger than MAX_YAML_BYTES', () => {
    // Build a payload whose char length exceeds MAX_YAML_BYTES so the
    // length pre-check fires. Real-world this would be an anchor-bombed
    // alias attack; we just need the byte count.
    const oversized = 'x'.repeat(MAX_YAML_BYTES + 1);
    const r = yamlToJson(oversized, yamlConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
      expect(r.error.message).toMatch(/MB/);
    }
  });

  it('returns a data error on malformed YAML syntax', () => {
    // Mismatched braces — yaml@2 rejects with a parse error.
    const bad = '{ a: 1 b: 2 ';
    const r = yamlToJson(bad, yamlConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });
});

describe('coverage gaps: to-pydantic', () => {
  it('emits a comment alias when the root JSON is a primitive', () => {
    const r = jsonToPydantic('42', pydanticConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatch(/# Root value is a/);
    }
  });

  it('emits an empty BaseModel pass class for an empty object', () => {
    const r = jsonToPydantic('{}', pydanticConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatch(/class Root\(BaseModel\):\s+pass/);
    }
  });

  it('returns a data error for invalid JSON', () => {
    const r = jsonToPydantic('{bad}', pydanticConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });
});

describe('coverage gaps: validate / pickAjvClass', () => {
  const data = '{"name":"alice"}';

  it('uses Ajv2020 for draft-2020-12 schemas', () => {
    const schema = JSON.stringify({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
    });
    const r = validateJson(data, schema);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.valid).toBe(true);
    }
  });

  it('uses Ajv2019 for draft-2019-09 schemas', () => {
    const schema = JSON.stringify({
      $schema: 'https://json-schema.org/draft/2019-09/schema',
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
    });
    const r = validateJson(data, schema);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.valid).toBe(true);
    }
  });

  it('falls back to default Ajv when $schema is missing', () => {
    const schema = JSON.stringify({
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
    });
    const r = validateJson(data, schema);
    expect(r.ok).toBe(true);
  });

  it('falls back to default Ajv for a known string $schema that is not 2019/2020', () => {
    const schema = JSON.stringify({
      $schema: 'http://json-schema.org/draft-04/schema#',
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
    });
    const r = validateJson(data, schema);
    expect(typeof r.ok).toBe('boolean');
  });

  it('falls back to default Ajv when $schema is not a string', () => {
    // Numeric $schema exercises the `typeof header !== 'string'` early
    // return in pickAjvClass — picker shouldn't throw on it. The Ajv
    // compile step downstream may reject the value as invalid, which
    // surfaces as a schema-compile error rather than a picker crash.
    const schema = JSON.stringify({
      $schema: 123,
      type: 'object',
    });
    const r = validateJson(data, schema);
    // We don't care whether r.ok is true or false — only that we got a
    // Result (i.e. the picker didn't throw). Ajv's strict-mode rejection
    // of a numeric $schema is acceptable.
    expect(typeof r.ok).toBe('boolean');
  });
});
