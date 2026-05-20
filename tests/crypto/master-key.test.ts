import { describe, expect, it } from 'vitest';

import {
  KEY_LENGTH,
  MasterKeyError,
  SALT_LENGTH,
  buildVerifier,
  deriveMasterKey,
  generateSalt,
  verifyMasterKey,
} from '../../src/crypto/master-key';

describe('master key derivation', () => {
  it('generates a salt of the documented length', () => {
    expect(generateSalt().length).toBe(SALT_LENGTH);
  });

  it('derives a 32-byte key', () => {
    const salt = generateSalt();
    const key = deriveMasterKey('correct horse battery staple', salt);
    expect(key.length).toBe(KEY_LENGTH);
  });

  it('returns the same key for the same passphrase + salt', () => {
    const salt = generateSalt();
    const a = deriveMasterKey('passphrase', salt);
    const b = deriveMasterKey('passphrase', salt);
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('returns a different key when the salt changes', () => {
    const a = deriveMasterKey('passphrase', generateSalt());
    const b = deriveMasterKey('passphrase', generateSalt());
    expect(Array.from(a)).not.toEqual(Array.from(b));
  });

  it('rejects an empty passphrase', () => {
    expect(() => deriveMasterKey('', generateSalt())).toThrow(MasterKeyError);
  });

  it('rejects a wrong-length salt', () => {
    expect(() => deriveMasterKey('p', new Uint8Array(8))).toThrow(MasterKeyError);
  });
});

describe('vault verifier', () => {
  it('accepts the original key', () => {
    const salt = generateSalt();
    const key = deriveMasterKey('passphrase', salt);
    const verifier = buildVerifier(key);
    expect(verifyMasterKey(key, verifier)).toBe(true);
  });

  it('rejects a key derived from a different passphrase', () => {
    const salt = generateSalt();
    const right = deriveMasterKey('passphrase', salt);
    const wrong = deriveMasterKey('whatever', salt);
    const verifier = buildVerifier(right);
    expect(verifyMasterKey(wrong, verifier)).toBe(false);
  });

  it('rejects a tampered verifier blob', () => {
    const key = deriveMasterKey('passphrase', generateSalt());
    const verifier = buildVerifier(key);
    verifier[verifier.length - 1] ^= 0x01;
    expect(verifyMasterKey(key, verifier)).toBe(false);
  });

  it('rejects an absurdly short verifier (less than the nonce)', () => {
    const key = deriveMasterKey('passphrase', generateSalt());
    expect(verifyMasterKey(key, new Uint8Array(8))).toBe(false);
  });

  it('two verifiers from the same key are not bytewise equal (random nonce)', () => {
    const key = deriveMasterKey('passphrase', generateSalt());
    const a = buildVerifier(key);
    const b = buildVerifier(key);
    expect(Array.from(a)).not.toEqual(Array.from(b));
  });
});
