import { describe, expect, it } from 'vitest';

import { decodePasswordShare, encodePasswordShare } from '../../src/share/password';

describe('password share envelope', () => {
  it('round-trips a payload with the right password', () => {
    const enc = encodePasswordShare('{"hello":"world"}', 'hunter2');
    expect(enc.ok).toBe(true);
    if (!enc.ok) {
      return;
    }
    const dec = decodePasswordShare(enc.value, 'hunter2');
    expect(dec.ok).toBe(true);
    if (!dec.ok) {
      return;
    }
    expect(dec.value).toBe('{"hello":"world"}');
  });

  it('rejects the wrong password without leaking plaintext', () => {
    const enc = encodePasswordShare('secret', 'right');
    if (!enc.ok) {
      throw new Error('encode failed');
    }
    const dec = decodePasswordShare(enc.value, 'wrong');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('wrong-password');
  });

  it('rejects empty password on encode', () => {
    const enc = encodePasswordShare('x', '');
    expect(enc.ok).toBe(false);
    if (enc.ok) {
      return;
    }
    expect(enc.error.kind).toBe('empty-password');
  });

  it('rejects passwords shorter than 4 chars', () => {
    const enc = encodePasswordShare('x', 'abc');
    expect(enc.ok).toBe(false);
    if (enc.ok) {
      return;
    }
    expect(enc.error.kind).toBe('password-too-short');
  });

  it('rejects passwords longer than 8 chars', () => {
    const enc = encodePasswordShare('x', 'abcdefghi');
    expect(enc.ok).toBe(false);
    if (enc.ok) {
      return;
    }
    expect(enc.error.kind).toBe('password-too-long');
  });

  it('accepts passwords at both bounds (4 and 8)', () => {
    const at4 = encodePasswordShare('payload', 'abcd');
    const at8 = encodePasswordShare('payload', 'abcdefgh');
    expect(at4.ok).toBe(true);
    expect(at8.ok).toBe(true);
  });

  it('rejects empty payload on encode', () => {
    const enc = encodePasswordShare('', 'good');
    expect(enc.ok).toBe(false);
    if (enc.ok) {
      return;
    }
    expect(enc.error.kind).toBe('empty-payload');
  });

  it('rejects empty password on decode', () => {
    const dec = decodePasswordShare('anything', '');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('empty-password');
  });

  it('rejects a garbage envelope', () => {
    const dec = decodePasswordShare('not-base64!!!', 'pw');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('invalid-envelope');
  });

  it('rejects an envelope with the wrong JSON shape', () => {
    // Valid base64url of valid JSON, but not the expected shape.
    const bogus = btoa(JSON.stringify({ hello: 'world' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const dec = decodePasswordShare(bogus, 'pw');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('invalid-envelope');
  });

  it('rejects an envelope whose body is not JSON', () => {
    // Valid base64url decode → "not json text", which fails JSON.parse.
    const bogus = btoa('not json text').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const dec = decodePasswordShare(bogus, 'pw');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('invalid-envelope');
  });

  it('rejects an envelope whose s/n/c fields are not valid base64url', () => {
    // Right envelope shape, but the inner strings have characters that
    // are not URL-safe base64 — base64UrlToBytes should throw and we
    // map that to invalid-envelope.
    const b64 = (s: string): string =>
      btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const fakeEnvelope = {
      v: 1,
      s: '!!!not-valid-base64!!!',
      n: '!!!also-not!!!',
      c: '!!!nope!!!',
    };
    const encoded = b64(JSON.stringify(fakeEnvelope));
    const dec = decodePasswordShare(encoded, 'goodpw');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('invalid-envelope');
  });

  it('rejects an envelope whose salt/nonce have the wrong byte length', () => {
    // Envelope is the right shape with all-string fields, but the
    // base64url-decoded salt and nonce are too short.
    const b64 = (s: string): string =>
      btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const fakeEnvelope = {
      v: 1,
      s: b64('short'),
      n: b64('also-short'),
      c: b64('ciphertext-blob-bytes'),
    };
    const encoded = b64(JSON.stringify(fakeEnvelope));
    const dec = decodePasswordShare(encoded, 'goodpw');
    expect(dec.ok).toBe(false);
    if (dec.ok) {
      return;
    }
    expect(dec.error.kind).toBe('invalid-envelope');
  });

  it('two encodes of the same payload+password are not bytewise equal (random salt + nonce)', () => {
    const a = encodePasswordShare('payload', 'good');
    const b = encodePasswordShare('payload', 'good');
    if (!a.ok || !b.ok) {
      throw new Error('encode failed');
    }
    expect(a.value).not.toBe(b.value);
  });
});
