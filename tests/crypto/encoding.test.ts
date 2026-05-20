import { describe, expect, it } from 'vitest';

import {
  base32GroupsToBytes,
  base64UrlToBytes,
  bytesToBase32Groups,
  bytesToBase64Url,
  bytesToUtf8,
  CryptoEncodingError,
  concatBytes,
  utf8ToBytes,
} from '../../src/crypto/encoding';

describe('base64url', () => {
  it('round-trips arbitrary bytes', () => {
    for (let n = 0; n < 16; n++) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256);
      const enc = bytesToBase64Url(bytes);
      expect(/^[A-Za-z0-9_-]*$/.test(enc)).toBe(true);
      const back = base64UrlToBytes(enc);
      expect(Array.from(back)).toEqual(Array.from(bytes));
    }
  });

  it('rejects strings with non-url-safe characters', () => {
    expect(() => base64UrlToBytes('not base64!')).toThrow(CryptoEncodingError);
  });
});

describe('utf8 / bytes', () => {
  it('round-trips a unicode string', () => {
    const text = 'héllo 🌍 — JSON';
    expect(bytesToUtf8(utf8ToBytes(text))).toBe(text);
  });
});

describe('concatBytes', () => {
  it('concatenates without mutating inputs', () => {
    const a = Uint8Array.of(1, 2, 3);
    const b = Uint8Array.of(4, 5);
    const out = concatBytes(a, b);
    expect(Array.from(out)).toEqual([1, 2, 3, 4, 5]);
    expect(Array.from(a)).toEqual([1, 2, 3]);
    expect(Array.from(b)).toEqual([4, 5]);
  });
});

describe('base32 groups', () => {
  it('round-trips 32 bytes through grouped base32', () => {
    const bytes = Uint8Array.from({ length: 32 }, (_, i) => (i * 71) & 0xff);
    const display = bytesToBase32Groups(bytes);
    expect(display).toMatch(/^[A-Z2-7]+(-[A-Z2-7]+)+$/);
    const back = base32GroupsToBytes(display);
    expect(Array.from(back.slice(0, 32))).toEqual(Array.from(bytes));
  });

  it('tolerates whitespace, lowercase, and common transcription typos', () => {
    const bytes = Uint8Array.of(0xde, 0xad, 0xbe, 0xef);
    const original = bytesToBase32Groups(bytes);
    const mangled = original.toLowerCase().replace(/-/g, ' ').replace(/o/gi, '0');
    expect(Array.from(base32GroupsToBytes(mangled).slice(0, 4))).toEqual([0xde, 0xad, 0xbe, 0xef]);
  });

  it('rejects characters not in the base32 alphabet', () => {
    expect(() => base32GroupsToBytes('AAAA-!!!!')).toThrow(CryptoEncodingError);
  });
});
