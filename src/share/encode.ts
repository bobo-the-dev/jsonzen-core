import { type Result, err, ok } from '../types/result';

/**
 * Default share-input ceiling. Callers may override via `encodeShare(input,
 * { maxBytes })`. URLs above ~8 KB risk truncation in chat or email, but
 * most browsers handle up to a few hundred KB.
 */
export const MAX_SHARE_INPUT_BYTES = 32_768;
/** Current share-envelope version. Bumped if the envelope shape changes. */
export const SHARE_VERSION = 2;

/** Error returned by `encodeShare`, `decodeShare`, and friends. */
export type ShareEncodeError = {
  message: string;
  /** Discriminator so callers can distinguish too-large from empty/invalid. */
  kind?: 'empty' | 'too-large';
  /** Filled when kind === 'too-large' so the UI can quote bytes / cap. */
  bytes?: number;
  cap?: number;
};

/** Options for `encodeShare` and `encodeShareEnvelope`. */
export type EncodeShareOptions = {
  /** Override the byte cap for this call. Defaults to MAX_SHARE_INPUT_BYTES. */
  maxBytes?: number;
};

/**
 * Versioned share envelope. `i` is the input string; `c` is the optional tool
 * config that produced the rendered output; `v` lets the decoder distinguish
 * v1 (raw input string) from v2 (`{ i, c }`).
 */
export type ShareEnvelope = {
  v: typeof SHARE_VERSION;
  i: string;
  c?: unknown;
};

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/**
 * Encode a raw string as a URL-safe base64 share payload.
 *
 * @param input - Text to encode (typically a JSON document).
 * @param options - Byte-cap override.
 * @returns A Result whose ok value is the encoded payload, or a ShareEncodeError when the input is empty or exceeds the byte cap.
 * @example
 * const r = encodeShare('{"a":1}');
 */
export function encodeShare(
  input: string,
  options: EncodeShareOptions = {},
): Result<string, ShareEncodeError> {
  if (input.length === 0) {
    return err({ kind: 'empty', message: 'Cannot share an empty payload.' });
  }
  const cap = options.maxBytes ?? MAX_SHARE_INPUT_BYTES;
  const bytes = new TextEncoder().encode(input);
  if (bytes.length > cap) {
    return err({
      kind: 'too-large',
      bytes: bytes.length,
      cap,
      message: `This payload is ${kb(bytes.length)}. The share-link cap on your plan is ${kb(cap)}. Trim the input or upgrade for a larger ceiling.`,
    });
  }
  return ok(toBase64Url(bytes));
}

/**
 * Decode a payload produced by `encodeShare` back into its original string.
 *
 * @param encoded - URL-safe base64 payload.
 * @returns A Result whose ok value is the decoded UTF-8 string, or a ShareEncodeError when the payload is empty or malformed.
 */
export function decodeShare(encoded: string): Result<string, ShareEncodeError> {
  if (encoded.length === 0) {
    return err({ message: 'Empty share payload.' });
  }
  try {
    const bytes = fromBase64Url(encoded);
    // `fatal: true` makes TextDecoder throw on malformed UTF-8 instead of
    // silently substituting U+FFFD. A truncated or tampered share link
    // now surfaces as `Invalid share payload.` rather than rendering a
    // corrupted-looking JSON blob to the recipient.
    return ok(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return err({ message: 'Invalid share payload.' });
  }
}

/**
 * Encode an input string plus an optional tool config as a versioned share payload.
 *
 * @param payload - The envelope contents.
 * @param payload.i - The input string to share.
 * @param payload.c - Optional tool configuration that produced the rendered output.
 * @param options - Byte-cap override.
 * @returns A Result whose ok value is the encoded payload, or a ShareEncodeError when the input is empty or exceeds the byte cap.
 */
export function encodeShareEnvelope(
  payload: {
    i: string;
    c?: unknown;
  },
  options: EncodeShareOptions = {},
): Result<string, ShareEncodeError> {
  if (payload.i.length === 0) {
    return err({ kind: 'empty', message: 'Cannot share an empty payload.' });
  }
  const envelope: ShareEnvelope =
    payload.c === undefined
      ? { v: SHARE_VERSION, i: payload.i }
      : { v: SHARE_VERSION, i: payload.i, c: payload.c };
  return encodeShare(JSON.stringify(envelope), options);
}

/** Outcome of `decodeShareAuto`: either a versioned envelope or a v1 raw payload. */
export type DecodedShare =
  | { kind: 'envelope'; input: string; config: unknown }
  | { kind: 'raw'; input: string };

/**
 * Decode a share payload and auto-detect whether it is a versioned envelope or a raw string.
 *
 * @param encoded - URL-safe base64 payload.
 * @returns A Result whose ok value is a tagged `DecodedShare`, or a ShareEncodeError when the payload cannot be decoded.
 * @example
 * const r = decodeShareAuto(payload);
 * if (r.ok) {
 *   console.log(r.value.input);
 * }
 */
export function decodeShareAuto(encoded: string): Result<DecodedShare, ShareEncodeError> {
  const decoded = decodeShare(encoded);
  if (!decoded.ok) {
    return err(decoded.error);
  }
  const env = tryParseEnvelope(decoded.value);
  if (env) {
    return ok({ kind: 'envelope', input: env.i, config: env.c });
  }
  return ok({ kind: 'raw', input: decoded.value });
}

function tryParseEnvelope(text: string): ShareEnvelope | null {
  try {
    const parsed = JSON.parse(text) as Partial<ShareEnvelope>;
    if (parsed.v === SHARE_VERSION && typeof parsed.i === 'string') {
      const env: ShareEnvelope =
        parsed.c === undefined
          ? { v: SHARE_VERSION, i: parsed.i }
          : { v: SHARE_VERSION, i: parsed.i, c: parsed.c };
      return env;
    }
    return null;
  } catch {
    return null;
  }
}

const BASE64_BLOCK = 4;

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const base64 = encodeBase64(binary);
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new Error('Not URL-safe base64.');
  }
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (BASE64_BLOCK - (padded.length % BASE64_BLOCK)) % BASE64_BLOCK;
  const base64 = padded + '='.repeat(padLen);
  const binary = decodeBase64(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeBase64(binary: string): string {
  return globalThis.btoa(binary);
}

function decodeBase64(base64: string): string {
  return globalThis.atob(base64);
}
