import { describe, expect, it } from 'vitest';

import { jsonToYaml, yamlToJson } from '../src/convert';
import { formatJson, minifyJson, parseJson } from '../src/json';
import { decodeJwt } from '../src/jwt';
import { runQuery } from '../src/query';

/**
 * Confirms every public subpath export resolves and runs in plain Node — no
 * jsdom, no React, no `window`. If any of these throw, the package leaked a
 * browser-only dependency that would break the CLI build.
 */
describe('@jsonzen/core node runtime', () => {
  it('json: parse + format + minify', () => {
    const parsed = parseJson('{"a":1}');
    expect(parsed.ok).toBe(true);
    const formatted = formatJson('{"a":1}', {
      indent: 2,
      sortKeys: false,
      insertFinalNewline: false,
      escapeNonAscii: false,
    });
    expect(formatted.ok).toBe(true);
    const minified = minifyJson('{"a":\n  1}');
    expect(minified.ok).toBe(true);
  });

  it('jwt: decode without atob/TextDecoder shim', () => {
    // anonymous {"alg":"none"} . {} . ""
    const token = 'eyJhbGciOiJub25lIn0.e30.';
    const decoded = decodeJwt(token, {});
    expect(decoded.ok).toBe(true);
  });

  it('query: jsonpath evaluation', () => {
    const result = runQuery('{"a":[1,2]}', '$.a[*]', 'jsonpath');
    expect(result.ok).toBe(true);
  });

  it('convert: yaml round-trip', () => {
    const toYaml = jsonToYaml('{"a":1}', { indent: 2, sortKeys: false });
    expect(toYaml.ok).toBe(true);
    if (!toYaml.ok) {
      return;
    }
    const back = yamlToJson(toYaml.value, { indent: 2, sortKeys: false });
    expect(back.ok).toBe(true);
  });
});
