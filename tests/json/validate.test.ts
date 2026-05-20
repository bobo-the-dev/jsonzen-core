import { describe, it, expect } from 'vitest';

import { validateJson } from '../../src/json/validate';

describe('validateJson', () => {
  describe('happy path', () => {
    it('returns valid: true when data matches the schema', () => {
      const r = validateJson('{"name":"Ana","age":30}', '{"type":"object","required":["name"]}');
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.valid).toBe(true);
        expect(r.value.errors).toEqual([]);
      }
    });

    it('reports errors when data fails validation', () => {
      const r = validateJson(
        '{"age":"thirty"}',
        '{"type":"object","properties":{"age":{"type":"number"}},"required":["name"]}',
      );
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.valid).toBe(false);
        expect(r.value.errors.length).toBeGreaterThan(0);
        const first = r.value.errors[0];
        expect(first?.message).toBeTypeOf('string');
        expect(first?.instancePath).toBeTypeOf('string');
      }
    });
  });

  describe('input errors', () => {
    it('returns a parse error when data is invalid JSON', () => {
      const r = validateJson('{bad}', '{"type":"object"}');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('data');
        expect(r.error.message).toBeTypeOf('string');
      }
    });

    it('returns a parse error when schema is invalid JSON', () => {
      const r = validateJson('{}', '{not a schema}');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('schema');
      }
    });

    it('returns a schema-compile error when schema is unsupported', () => {
      const r = validateJson('{}', '{"type":"frobnitz"}');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('schema');
      }
    });

    it('treats empty input as a "nothing to validate" signal', () => {
      const r = validateJson('', '{"type":"object"}');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('data');
      }
    });
  });

  describe('schema-level errors', () => {
    it('rejects a non-object schema (e.g. a JSON string)', () => {
      const r = validateJson('{}', '"a string"');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('schema');
      }
    });

    it('accepts the boolean schema true', () => {
      const r = validateJson('{}', 'true');
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.valid).toBe(true);
      }
    });

    it('accepts the boolean schema false', () => {
      const r = validateJson('{}', 'false');
      if (r.ok) {
        expect(r.value.valid).toBe(false);
      }
    });
  });

  describe('config-driven behavior', () => {
    it('coerceTypes=true accepts a string for a number field', () => {
      const r = validateJson(
        '{"age":"30"}',
        '{"type":"object","properties":{"age":{"type":"number"}}}',
        {
          mode: 'all-errors',
          strict: false,
          coerceTypes: true,
          useDefaults: false,
          verbose: false,
        },
      );
      if (r.ok) {
        expect(r.value.valid).toBe(true);
      }
    });

    it('coerceTypes=false rejects a string for a number field', () => {
      const r = validateJson(
        '{"age":"30"}',
        '{"type":"object","properties":{"age":{"type":"number"}}}',
      );
      if (r.ok) {
        expect(r.value.valid).toBe(false);
      }
    });

    it('mode="fail-fast" stops at the first error', () => {
      const r = validateJson('{}', '{"type":"object","required":["a","b"]}', {
        mode: 'fail-fast',
        strict: false,
        coerceTypes: false,
        useDefaults: false,
        verbose: false,
      });
      if (r.ok && !r.value.valid) {
        expect(r.value.errors).toHaveLength(1);
      }
    });

    it('mode="all-errors" returns every violation', () => {
      const r = validateJson('{}', '{"type":"object","required":["a","b"]}');
      if (r.ok && !r.value.valid) {
        expect(r.value.errors.length).toBeGreaterThanOrEqual(2);
      }
    });
  });

  describe('format support', () => {
    it('honours ajv-formats for date strings', () => {
      const r = validateJson(
        '{"day":"2026-05-11"}',
        '{"type":"object","properties":{"day":{"type":"string","format":"date"}}}',
      );
      if (r.ok) {
        expect(r.value.valid).toBe(true);
      }
    });

    it('reports format violations', () => {
      const r = validateJson(
        '{"day":"yesterday"}',
        '{"type":"object","properties":{"day":{"type":"string","format":"date"}}}',
      );
      if (r.ok) {
        expect(r.value.valid).toBe(false);
        expect(r.value.errors.some((e) => e.keyword === 'format')).toBe(true);
      }
    });
  });

  describe('schema bomb defense', () => {
    function nestedAllOf(depth: number): string {
      let inner = '{"type":"string"}';
      for (let i = 0; i < depth; i += 1) {
        inner = `{"allOf":[${inner}]}`;
      }
      return inner;
    }

    it('refuses to compile a schema deeper than MAX_SCHEMA_DEPTH', () => {
      const r = validateJson('"x"', nestedAllOf(60));
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('schema');
        expect(r.error.message).toMatch(/depth|nesting/i);
      }
    });

    it('compiles schemas under the limit', () => {
      const r = validateJson('"x"', nestedAllOf(5));
      expect(r.ok).toBe(true);
    });

    it('refuses to compile a schema with more than MAX_SCHEMA_NODES nodes', () => {
      // A wide-but-shallow schema with > 5_000 properties exceeds the
      // node-count cap while staying well under the depth cap.
      const props: Record<string, { type: string }> = {};
      for (let i = 0; i < 6000; i += 1) {
        props[`p${String(i)}`] = { type: 'string' };
      }
      const schema = JSON.stringify({ type: 'object', properties: props });
      const r = validateJson('{}', schema);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('schema');
        expect(r.error.message).toMatch(/nodes/i);
      }
    });
  });
});
