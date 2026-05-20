import { describe, expect, it } from 'vitest';

import { csvToJson, jsonToCsv, type CsvConfig } from '../../src/convert/csv';

const baseConfig: CsvConfig = {
  delimiter: ',',
  newline: 'lf',
  hasHeader: true,
  quoteAll: false,
};

describe('jsonToCsv', () => {
  it('converts an array of objects with a header row', () => {
    const r = jsonToCsv('[{"name":"Ana","age":30},{"name":"Bob","age":25}]', baseConfig);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toBe('name,age\nAna,30\nBob,25');
    }
  });

  it('converts a single object to a one-row CSV', () => {
    const r = jsonToCsv('{"name":"Ana","age":30}', baseConfig);
    if (r.ok) {
      expect(r.value).toBe('name,age\nAna,30');
    }
  });

  it('honors the delimiter option', () => {
    const r = jsonToCsv('[{"a":1,"b":2}]', { ...baseConfig, delimiter: ';' });
    if (r.ok) {
      expect(r.value).toContain('a;b');
    }
  });

  it('honors crlf line endings', () => {
    const r = jsonToCsv('[{"a":1},{"a":2}]', { ...baseConfig, newline: 'crlf' });
    if (r.ok) {
      expect(r.value).toContain('\r\n');
    }
  });

  it('quotes every field when quoteAll is true', () => {
    const r = jsonToCsv('[{"a":1,"b":"x"}]', { ...baseConfig, quoteAll: true });
    if (r.ok) {
      expect(r.value).toMatch(/"a","b"/);
    }
  });

  it('returns a data error for invalid JSON', () => {
    const r = jsonToCsv('{bad}', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('returns a convert error for an array of primitives', () => {
    const r = jsonToCsv('[1,2,3]', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('convert');
    }
  });

  it('returns a convert error for a primitive root', () => {
    const r = jsonToCsv('42', baseConfig);
    expect(r.ok).toBe(false);
  });

  it('handles an empty array', () => {
    const r = jsonToCsv('[]', baseConfig);
    if (r.ok) {
      expect(r.value).toBe('');
    }
  });
});

describe('csvToJson', () => {
  it('parses a simple csv with a header row', () => {
    const r = csvToJson('name,age\nAna,30\nBob,25', baseConfig);
    if (r.ok) {
      const parsed = JSON.parse(r.value) as unknown;
      expect(parsed).toEqual([
        { name: 'Ana', age: 30 },
        { name: 'Bob', age: 25 },
      ]);
    }
  });

  it('respects a semicolon delimiter', () => {
    const r = csvToJson('a;b\n1;2', { ...baseConfig, delimiter: ';' });
    if (r.ok) {
      const parsed = JSON.parse(r.value) as unknown;
      expect(parsed).toEqual([{ a: 1, b: 2 }]);
    }
  });

  it('returns arrays of arrays when hasHeader is false', () => {
    const r = csvToJson('1,2\n3,4', { ...baseConfig, hasHeader: false });
    if (r.ok) {
      const parsed = JSON.parse(r.value) as unknown;
      expect(parsed).toEqual([
        [1, 2],
        [3, 4],
      ]);
    }
  });

  it('returns a data error for empty input', () => {
    const r = csvToJson('   ', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('returns a data error when papaparse reports a parse error', () => {
    // Unclosed quote — papaparse emits a "MissingQuotes" parse error.
    const r = csvToJson('name\n"unterminated', baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('rejects CSV with more rows than MAX_CSV_ROWS', () => {
    // 100_001 rows = 100k limit + 1.
    const header = 'a\n';
    const body = Array.from({ length: 100_001 }, (_, i) => String(i)).join('\n');
    const r = csvToJson(header + body, baseConfig);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
      expect(r.error.message).toMatch(/rows/);
    }
  });
});
