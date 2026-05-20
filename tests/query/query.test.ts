import { describe, expect, it } from 'vitest';

import { runQuery } from '../../src/query/query';

describe('runQuery — jsonpath', () => {
  const data = '{"store":{"book":[{"title":"a","price":10},{"title":"b","price":20}]}}';

  it('returns a single matched value', () => {
    const r = runQuery(data, '$.store.book[0].title', 'jsonpath');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.matches).toEqual(['a']);
    }
  });

  it('returns multiple matched values', () => {
    const r = runQuery(data, '$.store.book[*].title', 'jsonpath');
    if (r.ok) {
      expect(r.value.matches).toEqual(['a', 'b']);
    }
  });

  it('returns an empty array when no matches', () => {
    const r = runQuery(data, '$.does.not.exist', 'jsonpath');
    if (r.ok) {
      expect(r.value.matches).toEqual([]);
    }
  });

  it('handles deep-descent ($..) without crashing', () => {
    const r = runQuery(data, '$..title', 'jsonpath');
    if (r.ok) {
      expect(r.value.matches).toEqual(['a', 'b']);
    }
  });

  it('returns an error for malformed jsonpath syntax', () => {
    // `@@@` is not a valid token — jsonpath-plus throws "Unknown value type",
    // which exercises the catch path in runJsonPath.
    const r = runQuery(data, '@@@', 'jsonpath');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('query');
    }
  });
});

describe('runQuery — jmespath', () => {
  const data = '{"users":[{"name":"Ana"},{"name":"Bob"}]}';

  it('returns top-level scalar', () => {
    const r = runQuery(data, 'users[0].name', 'jmespath');
    if (r.ok) {
      expect(r.value.matches).toEqual(['Ana']);
    }
  });

  it('returns wildcard projections', () => {
    const r = runQuery(data, 'users[*].name', 'jmespath');
    if (r.ok) {
      expect(r.value.matches).toEqual([['Ana', 'Bob']]);
    }
  });

  it('returns an error for invalid jmespath syntax', () => {
    const r = runQuery(data, 'users[*.name', 'jmespath');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('query');
    }
  });
});

describe('runQuery — input errors', () => {
  it('returns a data-parse error for invalid JSON', () => {
    const r = runQuery('{bad}', '$', 'jsonpath');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('data');
    }
  });

  it('rejects an empty data input', () => {
    const r = runQuery('', '$', 'jsonpath');
    expect(r.ok).toBe(false);
  });

  it('rejects an empty query', () => {
    const r = runQuery('{}', '', 'jsonpath');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('query');
    }
  });

  it('rejects a query string longer than MAX_QUERY_LENGTH', () => {
    const big = '$..'.padEnd(2000, 'a');
    const r = runQuery('{}', big, 'jsonpath');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.kind).toBe('query');
      expect(r.error.message).toMatch(/character/i);
    }
  });

  it('truncates result sets above MAX_QUERY_RESULTS', () => {
    const items = Array.from({ length: 11_000 }, (_, i) => i);
    const r = runQuery(JSON.stringify(items), '$.*', 'jsonpath');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.matches.length).toBe(10_000);
    }
  });
});
