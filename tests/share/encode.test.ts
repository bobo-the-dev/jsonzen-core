import { describe, it, expect } from 'vitest';

import {
  decodeShare,
  decodeShareAuto,
  encodeShare,
  encodeShareEnvelope,
  MAX_SHARE_INPUT_BYTES,
} from '../../src/share/encode';

describe('encodeShare', () => {
  it('round-trips ASCII JSON', () => {
    const enc = encodeShare('{"a":1,"b":[2,3]}');
    expect(enc.ok).toBe(true);
    if (enc.ok) {
      const dec = decodeShare(enc.value);
      expect(dec).toEqual({ ok: true, value: '{"a":1,"b":[2,3]}' });
    }
  });

  it('round-trips unicode', () => {
    const enc = encodeShare('{"name":"Áña 中文 🎉"}');
    if (enc.ok) {
      const dec = decodeShare(enc.value);
      expect(dec).toEqual({ ok: true, value: '{"name":"Áña 中文 🎉"}' });
    }
  });

  it('produces URL-safe characters only (no +, /, =)', () => {
    const enc = encodeShare('{"a":1}');
    if (enc.ok) {
      expect(enc.value).not.toMatch(/[+/=]/);
    }
  });

  it('rejects empty payloads', () => {
    expect(encodeShare('').ok).toBe(false);
  });

  it('rejects payloads larger than MAX_SHARE_INPUT_BYTES', () => {
    const big = 'a'.repeat(MAX_SHARE_INPUT_BYTES + 1);
    const r = encodeShare(big);
    expect(r.ok).toBe(false);
  });
});

describe('decodeShare', () => {
  it('rejects non-base64url input', () => {
    const r = decodeShare('!!!not-base64!!!');
    expect(r.ok).toBe(false);
  });

  it('rejects empty', () => {
    expect(decodeShare('').ok).toBe(false);
  });

  it('rejects malformed UTF-8 with a fatal decoder (bug #6 regression)', () => {
    // 0xC0 0x80 is the overlong NUL encoding — invalid UTF-8 per the
    // standard. A lenient TextDecoder would substitute U+FFFD and return
    // a "valid" string. The fix uses `{ fatal: true }` so this errors.
    const malformedBytes = new Uint8Array([0xc0, 0x80]);
    // Construct the URL-safe base64 by hand to skip importing the helper.
    const b64 = Buffer.from(malformedBytes).toString('base64');
    const url = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const r = decodeShare(url);
    expect(r.ok).toBe(false);
  });

  it('rejects a truncated multi-byte sequence (bug #6 regression)', () => {
    // 0xF0 starts a 4-byte UTF-8 sequence; providing only the first byte
    // is malformed input that a fatal decoder must reject.
    const truncated = new Uint8Array([0xf0]);
    const b64 = Buffer.from(truncated).toString('base64');
    const url = b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const r = decodeShare(url);
    expect(r.ok).toBe(false);
  });
});

describe('encodeShareEnvelope + decodeShareAuto', () => {
  it('round-trips an input + config payload as a v2 envelope', () => {
    const enc = encodeShareEnvelope({ i: '{"a":1}', c: { indent: 4 } });
    expect(enc.ok).toBe(true);
    if (enc.ok) {
      const dec = decodeShareAuto(enc.value);
      if (dec.ok && dec.value.kind === 'envelope') {
        expect(dec.value.input).toBe('{"a":1}');
        const cfg = dec.value.config as { indent?: number };
        expect(cfg.indent).toBe(4);
      }
    }
  });

  it('decodes a raw v1 share string as kind="raw"', () => {
    const enc = encodeShare('{"a":1}');
    if (enc.ok) {
      const dec = decodeShareAuto(enc.value);
      if (dec.ok) {
        expect(dec.value.kind).toBe('raw');
        expect(dec.value.input).toBe('{"a":1}');
      }
    }
  });

  it('decodes a v1 share string whose body is not JSON as kind="raw"', () => {
    // A raw, non-JSON payload (e.g. shared plain text). The auto-decoder
    // must fall back to `raw` when JSON.parse throws on the decoded body.
    const enc = encodeShare('hello world (not json)');
    expect(enc.ok).toBe(true);
    if (enc.ok) {
      const dec = decodeShareAuto(enc.value);
      expect(dec.ok).toBe(true);
      if (dec.ok) {
        expect(dec.value.kind).toBe('raw');
        expect(dec.value.input).toBe('hello world (not json)');
      }
    }
  });

  it('propagates a decode error from decodeShareAuto when the payload is invalid', () => {
    const dec = decodeShareAuto('!!!not-base64!!!');
    expect(dec.ok).toBe(false);
  });

  it('propagates an empty share error from decodeShareAuto', () => {
    const dec = decodeShareAuto('');
    expect(dec.ok).toBe(false);
  });

  it('rejects encodeShareEnvelope with an empty input', () => {
    const enc = encodeShareEnvelope({ i: '' });
    expect(enc.ok).toBe(false);
    if (!enc.ok) {
      expect(enc.error.kind).toBe('empty');
    }
  });

  it('omits config when undefined', () => {
    const enc = encodeShareEnvelope({ i: 'x' });
    if (enc.ok) {
      const dec = decodeShareAuto(enc.value);
      if (dec.ok && dec.value.kind === 'envelope') {
        expect(dec.value.config).toBeUndefined();
      }
    }
  });

  describe('plan-aware maxBytes option', () => {
    it('rejects with kind="too-large" when payload exceeds the override cap', () => {
      const big = 'x'.repeat(2000);
      const enc = encodeShare(big, { maxBytes: 1000 });
      expect(enc.ok).toBe(false);
      if (!enc.ok) {
        expect(enc.error.kind).toBe('too-large');
        expect(enc.error.bytes).toBe(2000);
        expect(enc.error.cap).toBe(1000);
      }
    });

    it('accepts payloads under the override cap that would exceed the default', () => {
      // Default is 32 KB; pass a 64 KB string but a 128 KB cap.
      const big = 'x'.repeat(64 * 1024);
      const enc = encodeShare(big, { maxBytes: 128 * 1024 });
      expect(enc.ok).toBe(true);
    });

    it('falls back to MAX_SHARE_INPUT_BYTES when no maxBytes is given', () => {
      const big = 'x'.repeat(MAX_SHARE_INPUT_BYTES + 1);
      const enc = encodeShare(big);
      expect(enc.ok).toBe(false);
      if (!enc.ok) {
        expect(enc.error.kind).toBe('too-large');
        expect(enc.error.cap).toBe(MAX_SHARE_INPUT_BYTES);
      }
    });

    it('encodeShareEnvelope honours maxBytes too', () => {
      const big = 'x'.repeat(2000);
      const enc = encodeShareEnvelope({ i: big }, { maxBytes: 500 });
      expect(enc.ok).toBe(false);
      if (!enc.ok) {
        expect(enc.error.kind).toBe('too-large');
      }
    });

    it('returns kind="empty" for an empty payload', () => {
      const enc = encodeShare('');
      expect(enc.ok).toBe(false);
      if (!enc.ok) {
        expect(enc.error.kind).toBe('empty');
      }
    });
  });
});
