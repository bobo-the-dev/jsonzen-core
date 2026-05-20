import { describe, expect, it } from 'vitest';

import {
  RECOVERY_KEY_BYTES,
  RecoveryError,
  generateRecoveryKey,
  parseRecoveryKey,
  unwrapMasterKey,
  wrapMasterKey,
} from '../../src/crypto/recovery';

import type { MasterKey } from '../../src/crypto/master-key';

// Synthetic 32-byte master key — Argon2id is exercised in master-key.test.ts.
function syntheticMaster(seed: number): MasterKey {
  return Uint8Array.from({ length: 32 }, (_, i) => (seed + i * 11) & 0xff) as MasterKey;
}

describe('recovery key', () => {
  it('generates a 32-byte key with grouped display form', () => {
    const rk = generateRecoveryKey();
    expect(rk.bytes.length).toBe(RECOVERY_KEY_BYTES);
    expect(rk.display).toMatch(/^[A-Z2-7]+(-[A-Z2-7]+)+$/);
  });

  it('round-trips through display + parse', () => {
    const rk = generateRecoveryKey();
    expect(Array.from(parseRecoveryKey(rk.display))).toEqual(Array.from(rk.bytes));
  });

  it('wraps a master key and unwraps it with the same recovery key', () => {
    const master = syntheticMaster(1);
    const rk = generateRecoveryKey();
    const wrapped = wrapMasterKey(master, rk.bytes);
    const recovered = unwrapMasterKey(wrapped, rk.bytes);
    expect(Array.from(recovered)).toEqual(Array.from(master));
  });

  it('refuses to unwrap with the wrong recovery key', () => {
    const master = syntheticMaster(1);
    const right = generateRecoveryKey();
    const wrong = generateRecoveryKey();
    const wrapped = wrapMasterKey(master, right.bytes);
    expect(() => unwrapMasterKey(wrapped, wrong.bytes)).toThrow(RecoveryError);
  });

  it('rejects a malformed recovery key length', () => {
    const master = syntheticMaster(1);
    expect(() => wrapMasterKey(master, new Uint8Array(8))).toThrow(RecoveryError);
  });

  it('rejects a recovery-key display string that decodes to too few bytes', () => {
    // 8 base32 chars = 5 bytes, far short of the 32-byte requirement.
    expect(() => parseRecoveryKey('AAAA-AAAA')).toThrow(RecoveryError);
  });

  it('rejects a truncated wrapped blob', () => {
    const master = syntheticMaster(1);
    const rk = generateRecoveryKey();
    const wrapped = wrapMasterKey(master, rk.bytes);
    wrapped.blob = wrapped.blob.slice(0, 8);
    expect(() => unwrapMasterKey(wrapped, rk.bytes)).toThrow(RecoveryError);
  });
});
