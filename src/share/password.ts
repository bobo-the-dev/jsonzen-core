import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { argon2id } from '@noble/hashes/argon2.js';
import { randomBytes } from '@noble/hashes/utils.js';

import { base64UrlToBytes, bytesToBase64Url, bytesToUtf8, utf8ToBytes } from '../crypto/encoding';
import { type Result, err, ok } from '../types/result';

/**
 * Password-protected URL-fragment shares.
 *
 * Server stores NOTHING. The whole envelope (salt + nonce + ciphertext) is
 * encoded into the URL fragment, so the link itself is the only thing
 * needed to decrypt — with the right password. Brute-force is bounded by
 * Argon2id's tunable cost, not by us.
 */

const SALT_BYTES = 16;
const NONCE_BYTES = 24;
const KEY_BYTES = 32;
// Argon2id "interactive" tier — same as the snippet vault. Recipients pay
// ~500ms on a modern laptop to unlock.

const ARGON2 = { m: 64 * 1024, t: 3, p: 1, dkLen: KEY_BYTES } as const;

/**
 * Password length policy. Short on purpose: the URL fragment is already a
 * high-entropy secret; the password is a soft second factor like a 4–6 digit
 * passcode on a phone.
 */
export const PASSWORD_MIN_LENGTH = 4;
/** Maximum length accepted by `encodePasswordShare`. */
export const PASSWORD_MAX_LENGTH = 8;

/** Bumped if envelope layout changes. */
export const PASSWORD_SHARE_VERSION = 1;

/** Wire shape of a password-protected share payload. */
export type PasswordShareEnvelope = {
  v: typeof PASSWORD_SHARE_VERSION;
  /** base64url(salt) */
  s: string;
  /** base64url(nonce) */
  n: string;
  /** base64url(ciphertext) */
  c: string;
};

/** Error returned by `encodePasswordShare` and `decodePasswordShare`. */
export type PasswordShareError = {
  kind:
    | 'empty-password'
    | 'password-too-short'
    | 'password-too-long'
    | 'empty-payload'
    | 'invalid-envelope'
    | 'wrong-password';
  message: string;
};

/**
 * Encrypt a payload under a short password and return a URL-safe share blob.
 *
 * @param payload - Plaintext to encrypt (typically a JSON document).
 * @param password - Caller-supplied password, length between `PASSWORD_MIN_LENGTH` and `PASSWORD_MAX_LENGTH`.
 * @returns A Result whose ok value is the encoded envelope, or a PasswordShareError when the password or payload fails its length checks.
 * @example
 * const r = encodePasswordShare('{"a":1}', '1234');
 */
export function encodePasswordShare(
  payload: string,
  password: string,
): Result<string, PasswordShareError> {
  if (password.length === 0) {
    return err({ kind: 'empty-password', message: 'Password must be non-empty.' });
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return err({
      kind: 'password-too-short',
      message: `Password must be at least ${String(PASSWORD_MIN_LENGTH)} characters.`,
    });
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return err({
      kind: 'password-too-long',
      message: `Password must be at most ${String(PASSWORD_MAX_LENGTH)} characters.`,
    });
  }
  if (payload.length === 0) {
    return err({ kind: 'empty-payload', message: 'Cannot share an empty payload.' });
  }
  const salt = randomBytes(SALT_BYTES);
  const nonce = randomBytes(NONCE_BYTES);
  const key = argon2id(utf8ToBytes(password), salt, ARGON2);
  const ciphertext = xchacha20poly1305(key, nonce).encrypt(utf8ToBytes(payload));
  const envelope: PasswordShareEnvelope = {
    v: PASSWORD_SHARE_VERSION,
    s: bytesToBase64Url(salt),
    n: bytesToBase64Url(nonce),
    c: bytesToBase64Url(ciphertext),
  };
  return ok(bytesToBase64Url(utf8ToBytes(JSON.stringify(envelope))));
}

/**
 * Decrypt a payload produced by `encodePasswordShare` using the same password.
 *
 * @param encoded - The encoded envelope.
 * @param password - The password that produced the envelope.
 * @returns A Result whose ok value is the decrypted plaintext, or a PasswordShareError when the envelope is malformed or the password is wrong.
 * @example
 * const r = decodePasswordShare(blob, '1234');
 */
export function decodePasswordShare(
  encoded: string,
  password: string,
): Result<string, PasswordShareError> {
  if (password.length === 0) {
    return err({ kind: 'empty-password', message: 'Password must be non-empty.' });
  }
  const envelope = parseEnvelope(encoded);
  if (!envelope.ok) {
    return envelope;
  }
  const { s, n, c } = envelope.value;
  let salt: Uint8Array;
  let nonce: Uint8Array;
  let ciphertext: Uint8Array;
  try {
    salt = base64UrlToBytes(s);
    nonce = base64UrlToBytes(n);
    ciphertext = base64UrlToBytes(c);
  } catch {
    return err({ kind: 'invalid-envelope', message: 'Share envelope is corrupt.' });
  }
  if (salt.length !== SALT_BYTES || nonce.length !== NONCE_BYTES) {
    return err({ kind: 'invalid-envelope', message: 'Share envelope has wrong field sizes.' });
  }
  const key = argon2id(utf8ToBytes(password), salt, ARGON2);
  try {
    const plain = xchacha20poly1305(key, nonce).decrypt(ciphertext);
    return ok(bytesToUtf8(plain));
  } catch {
    return err({ kind: 'wrong-password', message: 'Wrong password — could not decrypt.' });
  }
}

function parseEnvelope(encoded: string): Result<PasswordShareEnvelope, PasswordShareError> {
  let json: string;
  try {
    json = bytesToUtf8(base64UrlToBytes(encoded));
  } catch {
    return err({ kind: 'invalid-envelope', message: 'Share payload is not URL-safe base64.' });
  }
  try {
    const parsed = JSON.parse(json) as Partial<PasswordShareEnvelope>;
    if (
      parsed.v === PASSWORD_SHARE_VERSION &&
      typeof parsed.s === 'string' &&
      typeof parsed.n === 'string' &&
      typeof parsed.c === 'string'
    ) {
      return ok({ v: parsed.v, s: parsed.s, n: parsed.n, c: parsed.c });
    }
    return err({ kind: 'invalid-envelope', message: 'Share envelope is the wrong shape.' });
  } catch {
    return err({ kind: 'invalid-envelope', message: 'Share envelope JSON is malformed.' });
  }
}

export {
  SALT_BYTES as PASSWORD_SHARE_SALT_BYTES,
  NONCE_BYTES as PASSWORD_SHARE_NONCE_BYTES,
  KEY_BYTES as PASSWORD_SHARE_KEY_BYTES,
};
