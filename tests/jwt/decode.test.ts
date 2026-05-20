import { describe, it, expect } from 'vitest';

import { decodeJwt } from '../../src/jwt/decode';

// Standard RFC 7519 example token (HS256, secret "your-256-bit-secret")
// Header: { alg: 'HS256', typ: 'JWT' }
// Payload: { sub: '1234567890', name: 'John Doe', iat: 1516239022 }
const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

describe('decodeJwt', () => {
  describe('happy path', () => {
    it('decodes header and payload of a valid token', () => {
      const r = decodeJwt(SAMPLE_JWT);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.header).toEqual({ alg: 'HS256', typ: 'JWT' });
        expect(r.value.payload).toMatchObject({ sub: '1234567890', name: 'John Doe' });
        expect(r.value.signature).toBe('SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c');
      }
    });

    it('exposes issuedAt as a Date when iat is present', () => {
      const r = decodeJwt(SAMPLE_JWT);
      if (r.ok) {
        expect(r.value.issuedAt).toBeInstanceOf(Date);
        expect(r.value.issuedAt?.getUTCFullYear()).toBe(2018);
      }
    });

    it('flags isExpired correctly for a past exp', () => {
      // payload: { exp: 1000000000 } — Sun Sep 09 2001
      const token = makeJwt({ alg: 'none', typ: 'JWT' }, { exp: 1_000_000_000 });
      const r = decodeJwt(token);
      if (r.ok) {
        expect(r.value.isExpired).toBe(true);
      }
    });

    it('flags isExpired=false for a future exp', () => {
      const future = Math.floor(Date.now() / 1000) + 3600;
      const token = makeJwt({ alg: 'none', typ: 'JWT' }, { exp: future });
      const r = decodeJwt(token);
      if (r.ok) {
        expect(r.value.isExpired).toBe(false);
      }
    });

    it('strips a leading "Bearer " prefix', () => {
      const r = decodeJwt(`Bearer ${SAMPLE_JWT}`);
      expect(r.ok).toBe(true);
    });

    it('does not strip "Bearer " when stripBearer=false', () => {
      const r = decodeJwt(`Bearer ${SAMPLE_JWT}`, { stripBearer: false });
      expect(r.ok).toBe(false);
    });

    it('trims surrounding whitespace', () => {
      const r = decodeJwt(`  ${SAMPLE_JWT}  \n`);
      expect(r.ok).toBe(true);
    });
  });

  describe('error cases', () => {
    it('rejects an empty input', () => {
      const r = decodeJwt('');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('empty');
      }
    });

    it('rejects whitespace-only input', () => {
      const r = decodeJwt('   ');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('empty');
      }
    });

    it('rejects a token with fewer than 3 parts', () => {
      const r = decodeJwt('abc.def');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('malformed');
      }
    });

    it('reports a header decode failure', () => {
      const r = decodeJwt('not-base64.eyJzdWIiOiJ4In0.sig');
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('header');
      }
    });

    it('reports a payload decode failure', () => {
      const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
      const r = decodeJwt(`${header}.not-base64.sig`);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('payload');
      }
    });

    it('rejects a payload that is an array instead of an object', () => {
      const header = base64url(JSON.stringify({ alg: 'none', typ: 'JWT' }));
      const arrayPayload = base64url(JSON.stringify([1, 2, 3]));
      const r = decodeJwt(`${header}.${arrayPayload}.sig`);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('payload');
      }
    });

    it('rejects a payload that is a primitive instead of an object', () => {
      const header = base64url(JSON.stringify({ alg: 'none', typ: 'JWT' }));
      const numPayload = base64url('42');
      const r = decodeJwt(`${header}.${numPayload}.sig`);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('payload');
      }
    });

    it('rejects a header that is a primitive instead of an object', () => {
      const numHeader = base64url('42');
      const payload = base64url(JSON.stringify({ sub: 'x' }));
      const r = decodeJwt(`${numHeader}.${payload}.sig`);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe('header');
      }
    });

    it('handles non-numeric exp gracefully', () => {
      const token = makeJwt({ alg: 'none', typ: 'JWT' }, { exp: 'tomorrow' });
      const r = decodeJwt(token);
      if (r.ok) {
        expect(r.value.expiresAt).toBeNull();
        expect(r.value.isExpired).toBe(false);
      }
    });
  });

  describe('unicode', () => {
    it('preserves unicode payload values', () => {
      const token = makeJwt({ alg: 'none', typ: 'JWT' }, { name: 'Áña 中文 🎉' });
      const r = decodeJwt(token);
      if (r.ok) {
        const payload = r.value.payload as { name: string };
        expect(payload.name).toBe('Áña 中文 🎉');
      }
    });
  });
});

function base64url(input: string): string {
  return Buffer.from(input, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function makeJwt(header: object, payload: object): string {
  return `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}.signature`;
}
