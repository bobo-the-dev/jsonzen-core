import { MAX_JSON_BYTES } from '../limits';
import { type Result, err, ok } from '../types/result';

/** Error returned by `parseJson` and downstream parsers. */
export type ParseError = {
  message: string;
  line: number;
  column: number;
  /** Set when the parser refused to run because the input exceeded a hard cap. */
  kind?: 'too-large';
};

const BOM = '﻿';

/** Options for `parseJson`. */
export type ParseJsonOptions = {
  /** Override the byte cap. Defaults to `MAX_JSON_BYTES`. */
  maxBytes?: number;
};

/**
 * Parse a JSON document with byte-cap and BOM tolerance.
 *
 * @param input - The JSON text to parse.
 * @param options - Optional byte-cap override.
 * @returns A Result whose ok value is the parsed JSON value, or a ParseError with line/column info (and an optional `too-large` kind) on failure.
 * @example
 * const r = parseJson('{"port":8080}');
 * if (r.ok) {
 *   console.log(r.value);
 * }
 */
export function parseJson(
  input: string,
  options: ParseJsonOptions = {},
): Result<unknown, ParseError> {
  if (input.trim().length === 0) {
    return err({ message: 'Input is empty', line: 1, column: 1 });
  }
  const tooLarge = checkSizeCap(input, options.maxBytes ?? MAX_JSON_BYTES);
  if (tooLarge !== null) {
    return err(tooLarge);
  }
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  try {
    return ok(JSON.parse(text) as unknown);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Invalid JSON';
    return err(extractError(message, text));
  }
}

function checkSizeCap(input: string, cap: number): ParseError | null {
  if (input.length <= cap) {
    return null;
  }
  const bytes = new TextEncoder().encode(input).length;
  if (bytes <= cap) {
    return null;
  }
  return {
    message: `Input is ${(bytes / 1024 / 1024).toFixed(1)} MB. Parser cap is ${(cap / 1024 / 1024).toFixed(0)} MB — trim the input.`,
    line: 1,
    column: 1,
    kind: 'too-large',
  };
}

function extractError(rawMessage: string, input: string): ParseError {
  const message = cleanMessage(rawMessage);
  const fromLineCol = matchLineColumn(rawMessage, /\(line (\d+) column (\d+)\)/);
  if (fromLineCol) {
    return { message, ...fromLineCol };
  }
  const fromPos = matchPosition(rawMessage, input);
  if (fromPos) {
    return { message, ...fromPos };
  }
  const fromFirefox = matchLineColumn(rawMessage, /line (\d+) column (\d+)/);
  if (fromFirefox) {
    return { message, ...fromFirefox };
  }
  return { message, line: 1, column: 1 };
}

function matchLineColumn(
  rawMessage: string,
  pattern: RegExp,
): { line: number; column: number } | null {
  const match = pattern.exec(rawMessage);
  const line = match?.[1];
  const col = match?.[2];
  if (line === undefined || col === undefined) {
    return null;
  }
  return { line: Number(line), column: Number(col) };
}

function matchPosition(rawMessage: string, input: string): { line: number; column: number } | null {
  const match = /at position (\d+)/.exec(rawMessage);
  const pos = match?.[1];
  if (pos === undefined) {
    return null;
  }
  return positionToLineCol(input, Number(pos));
}

function positionToLineCol(input: string, position: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const limit = Math.min(position, input.length);
  for (let i = 0; i < limit; i++) {
    if (input.charAt(i) === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

function cleanMessage(raw: string): string {
  return raw
    .replace(/\s+at position \d+/, '')
    .replace(/\s+\(line \d+ column \d+\)/, '')
    .replace(/\s+at line \d+ column \d+( of the JSON data)?/, '')
    .trim();
}

/**
 * Internal seam exposed for unit tests. Production code should use `parseJson`.
 */
export const _internals = { extractError, positionToLineCol, cleanMessage } as const;
