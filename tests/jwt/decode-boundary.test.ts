import { describe, expect, it } from 'vitest';

import { decodeJwt } from '../../src/jwt/decode';

/**
 * Regression for bug #5 — `computeExpired` used `<` instead of `<=`.
 * Per RFC 7519 §4.1.4, `exp` is exclusive: a token whose expiry equals
 * the current second IS expired, not "still valid for one more tick".
 */

function base64url(input: object): string {
  return Buffer.from(JSON.stringify(input))
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function tokenWithExp(expSeconds: number): string {
  const header = base64url({ alg: 'HS256', typ: 'JWT' });
  const payload = base64url({ sub: 't', exp: expSeconds });
  // Signature isn't verified — any base64url string is accepted.
  return `${header}.${payload}.AAAA`;
}

describe('decodeJwt — exp boundary (RFC 7519 §4.1.4)', () => {
  it('exp 1 second in the past → expired', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const r = decodeJwt(tokenWithExp(nowSec - 1));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.isExpired).toBe(true);
    }
  });

  it('exp exactly now → expired (boundary)', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const r = decodeJwt(tokenWithExp(nowSec));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.isExpired).toBe(true);
    }
  });

  it('exp 60 seconds in the future → not expired', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const r = decodeJwt(tokenWithExp(nowSec + 60));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.isExpired).toBe(false);
    }
  });
});
