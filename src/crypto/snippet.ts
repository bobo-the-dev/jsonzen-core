import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { bytesToUtf8, concatBytes, utf8ToBytes } from './encoding';

import type { MasterKey } from './master-key';

/**
 * Two-layer envelope for snippet payloads:
 *
 *   1. A fresh 32-byte data key is generated per snippet.
 *   2. The cleartext payload is encrypted with `data_key` + a random 24-byte
 *      nonce → produces `ciphertext`.
 *   3. The data key is then wrapped with the master key + a random 24-byte
 *      nonce → produces `wrapped_key`.
 *
 * Why a per-snippet data key instead of encrypting with the master key
 * directly: it lets us rotate the master key (e.g. passphrase change) by
 * re-wrapping only the data keys — the (much larger) ciphertexts stay put.
 */

const KEY_BYTES = 32;
const NONCE_BYTES = 24;

/** Two-layer authenticated envelope produced by `encryptSnippet`. */
export type EncryptedSnippet = {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  /** Layout: 24-byte nonce || ciphertext-of-data-key under master key. */
  wrappedKey: Uint8Array;
};

/**
 * Encrypt a UTF-8 plaintext payload under a per-snippet data key, then wrap that data key with the master key.
 *
 * @param masterKey - The account's master key.
 * @param plaintext - Snippet text to encrypt.
 * @returns An envelope containing the ciphertext, nonce, and wrapped data key.
 * @example
 * const envelope = encryptSnippet(masterKey, '{"hello":"world"}');
 */
export function encryptSnippet(masterKey: MasterKey, plaintext: string): EncryptedSnippet {
  const dataKey = randomBytes(KEY_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const ciphertext = xchacha20poly1305(dataKey, nonce).encrypt(utf8ToBytes(plaintext));

  const wrapNonce = randomBytes(NONCE_BYTES);
  const wrappedRaw = xchacha20poly1305(masterKey, wrapNonce).encrypt(dataKey);
  const wrappedKey = concatBytes(wrapNonce, wrappedRaw);

  return { ciphertext, nonce, wrappedKey };
}

/**
 * Decrypt an envelope produced by `encryptSnippet`.
 *
 * @param masterKey - The account's master key.
 * @param envelope - Envelope to decrypt.
 * @returns The original UTF-8 plaintext.
 * @throws SnippetCryptoError When the envelope is tampered with or the master key is wrong.
 * @example
 * const plaintext = decryptSnippet(masterKey, envelope);
 */
export function decryptSnippet(masterKey: MasterKey, envelope: EncryptedSnippet): string {
  if (envelope.wrappedKey.length <= NONCE_BYTES) {
    throw new SnippetCryptoError('Wrapped key is too short.');
  }
  const wrapNonce = envelope.wrappedKey.slice(0, NONCE_BYTES);
  const wrappedRaw = envelope.wrappedKey.slice(NONCE_BYTES);
  let dataKey: Uint8Array;
  try {
    dataKey = xchacha20poly1305(masterKey, wrapNonce).decrypt(wrappedRaw);
  } catch (e) {
    throw new SnippetCryptoError(
      e instanceof Error ? `Unable to unwrap data key: ${e.message}` : 'Unable to unwrap data key.',
    );
  }
  let plaintext: Uint8Array;
  try {
    plaintext = xchacha20poly1305(dataKey, envelope.nonce).decrypt(envelope.ciphertext);
  } catch (e) {
    throw new SnippetCryptoError(
      e instanceof Error ? `Unable to decrypt payload: ${e.message}` : 'Unable to decrypt payload.',
    );
  }
  return bytesToUtf8(plaintext);
}

/** Thrown by `decryptSnippet` when the envelope is malformed, tampered, or the wrong key is used. */
export class SnippetCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnippetCryptoError';
  }
}

export { KEY_BYTES, NONCE_BYTES };
