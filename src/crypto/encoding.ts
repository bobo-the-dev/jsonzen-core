/**
 * Byte ↔ string encoding helpers used across the crypto layer. Everything
 * here is pure — no Node, no Web Crypto, no allocations beyond what the
 * caller passes. Safe to use in both the browser and node tests.
 */

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * Encode a byte array as URL-safe base64 (no padding).
 *
 * @param bytes - Bytes to encode.
 * @returns The URL-safe base64 string.
 */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64 = btoa(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Decode a URL-safe base64 string into bytes.
 *
 * @param input - URL-safe base64 text (with or without padding).
 * @returns The decoded byte array.
 * @throws CryptoEncodingError When the input contains characters outside the URL-safe alphabet.
 */
export function base64UrlToBytes(input: string): Uint8Array {
  const PADDING = 4;
  if (!/^[A-Za-z0-9_-]*$/.test(input)) {
    throw new CryptoEncodingError('Input is not URL-safe base64.');
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (PADDING - (padded.length % PADDING)) % PADDING;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Encode a string as UTF-8 bytes.
 *
 * @param text - String to encode.
 * @returns The UTF-8 byte array.
 */
export function utf8ToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * Decode UTF-8 bytes into a string.
 *
 * @param bytes - UTF-8 byte array.
 * @returns The decoded string.
 */
export function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Concatenates two byte arrays. Returns a new buffer; inputs untouched.
 */
export function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/**
 * RFC 4648 base32 (no padding), grouped into readable 4-char chunks separated
 * by hyphens — used for recovery-key display. Decoding accepts hyphens,
 * spaces, mixed case, and "8"→"B", "0"→"O" common transcription typos.
 */
export function bytesToBase32Groups(bytes: Uint8Array, groupSize = 4): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let raw = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;

    bits += 8;

    while (bits >= 5) {
      bits -= 5;
      /* c8 ignore next 2 -- the `?? ''` is defensive; bitmask is always in alphabet bounds */

      raw += alphabet[(value >>> bits) & 31] ?? '';
    }
  }
  if (bits > 0) {
    /* c8 ignore next 2 -- the `?? ''` is defensive; bitmask is always in alphabet bounds */

    raw += alphabet[(value << (5 - bits)) & 31] ?? '';
  }
  const groups: string[] = [];
  for (let i = 0; i < raw.length; i += groupSize) {
    groups.push(raw.slice(i, i + groupSize));
  }
  return groups.join('-');
}

/**
 * Decode a grouped-base32 string (the inverse of `bytesToBase32Groups`).
 *
 * @param text - Grouped base32 text; whitespace, hyphens, mixed case, and common transcription typos are accepted.
 * @returns The decoded byte array.
 * @throws CryptoEncodingError When the input contains a character that is not in the base32 alphabet after normalisation.
 */
export function base32GroupsToBytes(text: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const normalised = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/0/g, 'O')
    .replace(/1/g, 'I')
    .replace(/8/g, 'B');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of normalised) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) {
      throw new CryptoEncodingError(`Invalid base32 character: ${ch}`);
    }

    value = (value << 5) | idx;

    bits += 5;

    if (bits >= 8) {
      bits -= 8;

      out.push((value >>> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

/** Thrown by the encoding helpers when an input is not in the expected alphabet. */
export class CryptoEncodingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CryptoEncodingError';
  }
}

// Re-exported solely so callers can do a one-line round-trip check in tests.
export { BASE64URL_ALPHABET };
