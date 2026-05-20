import { type Result, err, ok } from '../types/result';

/** Error returned by `decodeJwt`. */
export type JwtDecodeError = {
  kind: 'empty' | 'malformed' | 'header' | 'payload';
  message: string;
};

/** Decoded representation of a JWT, with timestamp claims projected to `Date`. */
export type DecodedJwt = {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  /** Raw base64url signature segment. The signature is not verified. */
  signature: string;
  issuedAt: Date | null;
  expiresAt: Date | null;
  notBefore: Date | null;
  isExpired: boolean;
};

const JWT_PARTS = 3;
const MS_PER_SECOND = 1000;
const BEARER_PREFIX = /^bearer\s+/i;

/** Options for `decodeJwt`. */
export type DecodeJwtOptions = {
  /** Strip a leading `Bearer ` prefix before decoding. Defaults to `true`. */
  stripBearer?: boolean;
};

/**
 * Decode a JWT into its header and payload claims. The signature is not verified.
 *
 * @param input - The JWT compact-serialised string, with or without a `Bearer ` prefix.
 * @param options - Whether to strip the `Bearer ` prefix.
 * @returns A Result whose ok value is the decoded JWT (including `Date`-projected timestamp claims and an `isExpired` flag), or a JwtDecodeError when the token is empty, malformed, or contains non-JSON segments.
 * @example
 * const r = decodeJwt('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature');
 * if (r.ok) {
 *   console.log(r.value.payload);
 * }
 */
export function decodeJwt(
  input: string,
  options: DecodeJwtOptions = {},
): Result<DecodedJwt, JwtDecodeError> {
  const splitResult = splitToken(input, options.stripBearer ?? true);
  if (!splitResult.ok) {
    return err(splitResult.error);
  }
  const [headerPart, payloadPart, signature] = splitResult.value;
  const header = decodeSegment(headerPart);
  if (!header.ok) {
    return err({ kind: 'header', message: header.error });
  }
  const payload = decodeSegment(payloadPart);
  if (!payload.ok) {
    return err({ kind: 'payload', message: payload.error });
  }
  return ok({
    header: header.value,
    payload: payload.value,
    signature,
    issuedAt: dateFromClaim(payload.value, 'iat'),
    expiresAt: dateFromClaim(payload.value, 'exp'),
    notBefore: dateFromClaim(payload.value, 'nbf'),
    isExpired: computeExpired(payload.value.exp),
  });
}

function splitToken(
  input: string,
  stripBearer: boolean,
): Result<[string, string, string], JwtDecodeError> {
  const trimmed = stripBearer ? input.trim().replace(BEARER_PREFIX, '') : input.trim();
  if (trimmed.length === 0) {
    return err({ kind: 'empty', message: 'No token provided' });
  }
  const parts = trimmed.split('.');
  if (parts.length !== JWT_PARTS) {
    return err({
      kind: 'malformed',
      message: `Expected 3 parts separated by '.', got ${String(parts.length)}.`,
    });
  }
  const [h, p, s] = parts;
  if (h === undefined || p === undefined || s === undefined) {
    return err({ kind: 'malformed', message: 'Missing token segment.' });
  }
  return ok([h, p, s]);
}

function decodeSegment(segment: string): Result<Record<string, unknown>, string> {
  let json: string;
  try {
    json = base64UrlDecode(segment);
  } catch {
    return err('Could not base64url-decode the segment.');
  }
  try {
    const parsed: unknown = JSON.parse(json);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return err('Segment is not a JSON object.');
    }
    return ok(parsed as Record<string, unknown>);
  } catch {
    return err('Segment is not valid JSON.');
  }
}

const BASE64_BLOCK = 4;

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (BASE64_BLOCK - (padded.length % BASE64_BLOCK)) % BASE64_BLOCK;
  const base64 = padded + '='.repeat(padLen);
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function dateFromClaim(payload: Record<string, unknown>, key: string): Date | null {
  const v = payload[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    return null;
  }
  return new Date(v * MS_PER_SECOND);
}

function computeExpired(expValue: unknown): boolean {
  if (typeof expValue !== 'number' || !Number.isFinite(expValue)) {
    return false;
  }
  // RFC 7519 §4.1.4 — `exp` is exclusive: the token is expired the
  // instant `now >= exp`, not strictly after.
  return expValue * MS_PER_SECOND <= Date.now();
}
