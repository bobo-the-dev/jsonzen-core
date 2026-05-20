import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { base32GroupsToBytes, bytesToBase32Groups, concatBytes } from './encoding';

import type { MasterKey } from './master-key';

/**
 * Recovery flow: we generate a random 32-byte key shown to the user as a
 * human-friendly base32 string ("ABCD-EFGH-…"). The user is told to print or
 * write it down. We use it once at issue time to wrap the master key; the
 * wrapped blob is stored server-side. If the user later forgets the
 * passphrase, they enter the recovery key, we unwrap the master key, and
 * walk them through setting a new passphrase.
 *
 * The recovery key itself is never sent to the server. The server only sees
 * the wrapped master-key blob.
 */

const RECOVERY_KEY_BYTES = 32;
const NONCE_BYTES = 24;

/** Master key encrypted under a recovery key. Persist `blob` server-side. */
export type WrappedMasterKey = {
  /** Layout: 24-byte nonce || ciphertext-of-master-key under recovery key. */
  blob: Uint8Array;
};

/** Recovery key in both raw and display forms. */
export type RecoveryKey = {
  /** Raw 32-byte key. Hold in memory only. */
  bytes: Uint8Array;
  /** Display form (groups of 4 base32 chars, hyphen-separated). */
  display: string;
};

/**
 * Generate a fresh 32-byte recovery key and its base32 display form.
 *
 * @returns The raw bytes plus a hyphen-grouped base32 string suitable for printing.
 * @example
 * const rk = generateRecoveryKey();
 * console.log(rk.display);
 */
export function generateRecoveryKey(): RecoveryKey {
  const bytes = randomBytes(RECOVERY_KEY_BYTES);
  return { bytes, display: bytesToBase32Groups(bytes) };
}

/**
 * Parse a recovery key from its grouped base32 display form back into raw bytes.
 *
 * @param display - User-typed display string; whitespace, hyphens, and common transcription typos are tolerated.
 * @returns The first 32 bytes of the decoded buffer.
 * @throws RecoveryError When the decoded buffer is shorter than 32 bytes.
 */
export function parseRecoveryKey(display: string): Uint8Array {
  const bytes = base32GroupsToBytes(display);
  if (bytes.length < RECOVERY_KEY_BYTES) {
    throw new RecoveryError('Recovery key is too short.');
  }
  return bytes.slice(0, RECOVERY_KEY_BYTES);
}

/**
 * Encrypt a master key under a recovery key so it can be restored later.
 *
 * @param masterKey - The master key to wrap.
 * @param recoveryKey - 32-byte key returned from `generateRecoveryKey`.
 * @returns A wrapped blob safe to persist server-side.
 * @throws RecoveryError When the recovery key is not exactly 32 bytes.
 * @example
 * const wrapped = wrapMasterKey(masterKey, recoveryKey.bytes);
 */
export function wrapMasterKey(masterKey: MasterKey, recoveryKey: Uint8Array): WrappedMasterKey {
  if (recoveryKey.length !== RECOVERY_KEY_BYTES) {
    throw new RecoveryError(`Recovery key must be exactly ${String(RECOVERY_KEY_BYTES)} bytes.`);
  }
  const nonce = randomBytes(NONCE_BYTES);
  const ciphertext = xchacha20poly1305(recoveryKey, nonce).encrypt(masterKey);
  return { blob: concatBytes(nonce, ciphertext) };
}

/**
 * Decrypt a wrapped master key using the recovery key that produced it.
 *
 * @param wrapped - Blob returned by `wrapMasterKey`.
 * @param recoveryKey - The 32-byte recovery key.
 * @returns The original master-key bytes.
 * @throws RecoveryError When the blob is too short or authentication fails (wrong recovery key or tampered ciphertext).
 * @example
 * const masterKey = unwrapMasterKey(wrapped, parseRecoveryKey(display));
 */
export function unwrapMasterKey(wrapped: WrappedMasterKey, recoveryKey: Uint8Array): Uint8Array {
  if (wrapped.blob.length <= NONCE_BYTES) {
    throw new RecoveryError('Wrapped master key is too short.');
  }
  const nonce = wrapped.blob.slice(0, NONCE_BYTES);
  const ciphertext = wrapped.blob.slice(NONCE_BYTES);
  try {
    return xchacha20poly1305(recoveryKey, nonce).decrypt(ciphertext);
  } catch (e) {
    throw new RecoveryError(
      e instanceof Error
        ? `Recovery key did not unwrap: ${e.message}`
        : 'Recovery key did not unwrap.',
    );
  }
}

/** Thrown by the recovery helpers when inputs are malformed or authentication fails. */
export class RecoveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecoveryError';
  }
}

export { RECOVERY_KEY_BYTES };
