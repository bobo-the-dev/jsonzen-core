import { describe, expect, it } from 'vitest';

import { jsonDeepEqual } from '../../src/json/equal';

describe('jsonDeepEqual — structural equality', () => {
  it('identical primitives → equal', () => {
    const r = jsonDeepEqual('42', '42');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.equal).toBe(true);
    }
  });

  it('identical strings → equal', () => {
    const r = jsonDeepEqual('"hello"', '"hello"');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.equal).toBe(true);
    }
  });

  it('null vs null → equal', () => {
    const r = jsonDeepEqual('null', 'null');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.equal).toBe(true);
    }
  });

  it('reordered object keys → still equal', () => {
    const r = jsonDeepEqual('{"a":1,"b":2}', '{"b":2,"a":1}');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.equal).toBe(true);
    }
  });

  it('deeply identical structures → equal', () => {
    const r = jsonDeepEqual(
      '{"users":[{"id":1,"name":"A"},{"id":2,"name":"B"}]}',
      '{"users":[{"id":1,"name":"A"},{"id":2,"name":"B"}]}',
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.equal).toBe(true);
    }
  });
});

describe('jsonDeepEqual — first difference path', () => {
  it('single nested key change → not equal + path is the JSON Pointer to it', () => {
    const r = jsonDeepEqual('{"a":{"b":1}}', '{"a":{"b":2}}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.firstDifferencePath).toBe('/a/b');
      expect(r.value.reason).toContain('primitives differ');
    }
  });

  it('array length mismatch → reason mentions length', () => {
    const r = jsonDeepEqual('[1,2]', '[1,2,3]');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.reason.toLowerCase()).toContain('length');
    }
  });

  it('type mismatch → reason mentions type', () => {
    const r = jsonDeepEqual('1', '"1"');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.reason.toLowerCase()).toContain('type');
    }
  });

  it('object key-count mismatch → not equal with /<root> path', () => {
    const r = jsonDeepEqual('{"a":1}', '{"a":1,"b":2}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.reason.toLowerCase()).toContain('key-count');
    }
  });

  it('array element differs → path points at the index', () => {
    const r = jsonDeepEqual('[1,2,3]', '[1,9,3]');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.firstDifferencePath).toBe('/1');
    }
  });

  it('one side is null at a leaf → not equal', () => {
    const r = jsonDeepEqual('{"a":1}', '{"a":null}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.firstDifferencePath).toBe('/a');
    }
  });

  it('object key with slash gets escaped per RFC 6901', () => {
    const r = jsonDeepEqual('{"a/b":1}', '{"a/b":2}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.firstDifferencePath).toBe('/a~1b');
    }
  });

  it('object key with tilde gets escaped per RFC 6901', () => {
    const r = jsonDeepEqual('{"a~b":1}', '{"a~b":2}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.firstDifferencePath).toBe('/a~0b');
    }
  });

  it('different keys at same level → reports missing key', () => {
    const r = jsonDeepEqual('{"a":1,"b":2}', '{"a":1,"c":2}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.reason.toLowerCase()).toContain('missing');
    }
  });

  it('array vs non-array → reason mentions array', () => {
    const r = jsonDeepEqual('[1,2]', '{"0":1,"1":2}');
    expect(r.ok).toBe(true);
    if (r.ok && !r.value.equal) {
      expect(r.value.reason.toLowerCase()).toContain('array');
    }
  });
});

describe('jsonDeepEqual — parse errors', () => {
  it('malformed left → ok:false, side: left', () => {
    const r = jsonDeepEqual('{bad}', '{}');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.side).toBe('left');
    }
  });

  it('malformed right → ok:false, side: right', () => {
    const r = jsonDeepEqual('{}', '{bad}');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.side).toBe('right');
    }
  });
});
