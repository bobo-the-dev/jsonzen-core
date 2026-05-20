import { describe, expect, it } from 'vitest';

import { SnippetCryptoError, decryptSnippet, encryptSnippet } from '../../src/crypto/snippet';

import type { MasterKey } from '../../src/crypto/master-key';

// Synthetic 32-byte master keys. The Argon2id KDF is exercised separately in
// master-key.test.ts; bypassing it here keeps the suite fast.
function keyOf(seed: number): MasterKey {
  return Uint8Array.from({ length: 32 }, (_, i) => (seed + i * 7) & 0xff) as MasterKey;
}

describe('snippet crypto', () => {
  it('round-trips a unicode payload', () => {
    const key = keyOf(1);
    const envelope = encryptSnippet(key, '{"emoji": "🌍", "lang": "ไทย"}');
    expect(decryptSnippet(key, envelope)).toBe('{"emoji": "🌍", "lang": "ไทย"}');
  });

  it('produces a fresh nonce + wrapped key per call (non-deterministic)', () => {
    const key = keyOf(1);
    const a = encryptSnippet(key, 'hello');
    const b = encryptSnippet(key, 'hello');
    expect(Array.from(a.nonce)).not.toEqual(Array.from(b.nonce));
    expect(Array.from(a.wrappedKey)).not.toEqual(Array.from(b.wrappedKey));
  });

  it('refuses to decrypt with a different master key', () => {
    const k1 = keyOf(1);
    const k2 = keyOf(2);
    const envelope = encryptSnippet(k1, 'secret');
    expect(() => decryptSnippet(k2, envelope)).toThrow(SnippetCryptoError);
  });

  it('refuses to decrypt a tampered ciphertext', () => {
    const key = keyOf(1);
    const envelope = encryptSnippet(key, 'secret');
    envelope.ciphertext[0] = (envelope.ciphertext[0] ?? 0) ^ 0x01;
    expect(() => decryptSnippet(key, envelope)).toThrow(SnippetCryptoError);
  });

  it('rejects a too-short wrapped key', () => {
    const key = keyOf(1);
    const envelope = encryptSnippet(key, 'secret');
    envelope.wrappedKey = envelope.wrappedKey.slice(0, 8);
    expect(() => decryptSnippet(key, envelope)).toThrow(SnippetCryptoError);
  });
});
