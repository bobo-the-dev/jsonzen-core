import { type Result, err, ok } from '../types/result';

import { parseJson, type ParseError } from './parse';

/**
 * Flatten / unflatten JSON between a nested structure and a flat
 * dot-path key map.
 *
 *   { a: { b: { c: 1 } } }   ⟺   { 'a.b.c': 1 }
 *   { a: [10, 20] }          ⟺   { 'a[0]': 10, 'a[1]': 20 }   (bracket mode)
 *   { a: [10, 20] }          ⟺   { 'a.0': 10,  'a.1': 20  }   (index mode)
 *
 * Common uses: env-var bag generation (FOO_BAR=baz), CSV column mapping,
 * Excel-style pivots, flat configuration files.
 */
/** How `flattenJson` renders array indices in the output keys. */
export type FlattenArrayMode = 'bracket' | 'index';

/** Options for `flattenJson` and `unflattenJson`. */
export type FlattenOptions = {
  /** Path separator between nested keys. Default `.`. */
  separator?: string;
  /** How to render arrays in keys. Default `bracket`. */
  arrayMode?: FlattenArrayMode;
  /** Stop flattening past this depth. Default `Infinity`. */
  maxDepth?: number;
  /** Pretty-print indent for the output JSON. Default `2`. */
  prettyIndent?: number;
};

/** Error returned by `unflattenJson` when two flat keys disagree about the same prefix. */
export type UnflattenError = {
  kind: 'conflicting-paths';
  message: string;
  path: string;
};

const DEFAULT_OPTIONS = {
  separator: '.',
  arrayMode: 'bracket' as FlattenArrayMode,
  maxDepth: Number.POSITIVE_INFINITY,
  prettyIndent: 2,
};

/**
 * Flatten a nested JSON document into a single-level map of dot-path keys to scalar values.
 *
 * @param jsonText - JSON source.
 * @param options - Separator, array-mode, depth, and indent overrides.
 * @returns A Result whose ok value is the pretty-printed flat JSON, or a ParseError when the input is invalid JSON.
 * @example
 * const r = flattenJson('{"a":{"b":1}}');
 */
export function flattenJson(
  jsonText: string,
  options: FlattenOptions = {},
): Result<string, ParseError> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err(parsed.error);
  }
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const out: Record<string, unknown> = {};
  flattenInto(out, parsed.value, '', 0, opts);
  return ok(JSON.stringify(out, null, opts.prettyIndent));
}

function flattenInto(
  out: Record<string, unknown>,
  value: unknown,
  prefix: string,
  depth: number,
  opts: typeof DEFAULT_OPTIONS,
): void {
  if (depth >= opts.maxDepth || value === null || typeof value !== 'object') {
    out[prefix === '' ? '' : prefix] = value;
    return;
  }
  if (Array.isArray(value)) {
    flattenArray(out, value, prefix, depth, opts);
    return;
  }
  flattenObject(out, value as Record<string, unknown>, prefix, depth, opts);
}

function flattenArray(
  out: Record<string, unknown>,
  value: readonly unknown[],
  prefix: string,
  depth: number,
  opts: typeof DEFAULT_OPTIONS,
): void {
  if (value.length === 0) {
    out[prefix === '' ? '[]' : prefix] = [];
    return;
  }
  value.forEach((item, i) => {
    const key = arrayIndexKey(prefix, i, opts);
    flattenInto(out, item, key, depth + 1, opts);
  });
}

function arrayIndexKey(prefix: string, i: number, opts: typeof DEFAULT_OPTIONS): string {
  if (opts.arrayMode === 'bracket') {
    return `${prefix}[${String(i)}]`;
  }
  return joinDot(prefix, String(i), opts);
}

function flattenObject(
  out: Record<string, unknown>,
  obj: Record<string, unknown>,
  prefix: string,
  depth: number,
  opts: typeof DEFAULT_OPTIONS,
): void {
  const keys = Object.keys(obj);
  if (keys.length === 0) {
    out[prefix === '' ? '{}' : prefix] = {};
    return;
  }
  for (const key of keys) {
    flattenInto(out, obj[key], joinDot(prefix, key, opts), depth + 1, opts);
  }
}

function joinDot(prefix: string, key: string, opts: typeof DEFAULT_OPTIONS): string {
  return prefix === '' ? key : `${prefix}${opts.separator}${key}`;
}

// ---------- Unflatten ----------

/**
 * Reverse of `flattenJson`: expand a flat dot-path map back into a nested JSON document.
 *
 * @param jsonText - JSON source whose value is an object of flat path strings.
 * @param options - Must match the options used to flatten (separator and array mode).
 * @returns A Result whose ok value is the pretty-printed nested JSON, or a ParseError / UnflattenError when the input is malformed or contains conflicting paths.
 * @example
 * const r = unflattenJson('{"a.b":1}');
 */
export function unflattenJson(
  jsonText: string,
  options: FlattenOptions = {},
): Result<string, ParseError | UnflattenError> {
  const parsed = parseJson(jsonText);
  if (!parsed.ok) {
    return err(parsed.error);
  }
  if (!isPlainObjectValue(parsed.value)) {
    return err({
      kind: 'conflicting-paths',
      message: 'Unflatten input must be a JSON object whose keys are flat paths.',
      path: '',
    });
  }
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const built = buildNested(parsed.value, opts);
  if (!built.ok) {
    return err(built.error);
  }
  return ok(JSON.stringify(built.value, null, opts.prettyIndent));
}

function isPlainObjectValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function buildNested(
  flat: Record<string, unknown>,
  opts: typeof DEFAULT_OPTIONS,
): Result<Record<string, unknown> | unknown[], UnflattenError> {
  const out: Record<string, unknown> | unknown[] = {};
  for (const fullKey of Object.keys(flat).sort()) {
    const result = setPath(out, fullKey, flat[fullKey], opts);
    if (!result.ok) {
      return err(result.error);
    }
  }
  return ok(out);
}

type PathSegment = { key: string; isArrayIndex: boolean };

function parsePath(fullKey: string, opts: typeof DEFAULT_OPTIONS): PathSegment[] {
  if (fullKey === '') {
    return [];
  }
  const segments: PathSegment[] = [];
  for (const part of fullKey.split(opts.separator)) {
    appendPartSegments(segments, part, opts);
  }
  return segments;
}

function appendPartSegments(
  segments: PathSegment[],
  part: string,
  opts: typeof DEFAULT_OPTIONS,
): void {
  const bracketMatch = /^([^[]*)((?:\[\d+\])*)$/.exec(part);
  if (bracketMatch === null) {
    segments.push({ key: part, isArrayIndex: false });
    return;
  }
  const [, head, brackets] = bracketMatch;
  if (typeof head === 'string' && head.length > 0) {
    segments.push({ key: head, isArrayIndex: opts.arrayMode === 'index' && /^\d+$/.test(head) });
  }
  appendBracketSegments(segments, brackets);
}

function appendBracketSegments(segments: PathSegment[], brackets: string | undefined): void {
  if (typeof brackets !== 'string' || brackets.length === 0) {
    return;
  }
  const indexParts = brackets.match(/\d+/g);
  if (indexParts === null) {
    return;
  }
  for (const idx of indexParts) {
    segments.push({ key: idx, isArrayIndex: true });
  }
}

function setPath(
  root: Record<string, unknown> | unknown[],
  fullKey: string,
  value: unknown,
  opts: typeof DEFAULT_OPTIONS,
): Result<void, UnflattenError> {
  const segments = parsePath(fullKey, opts);
  if (segments.length === 0) {
    return err({ kind: 'conflicting-paths', message: 'Empty path in input.', path: fullKey });
  }
  let cursor: unknown = root;
  for (let i = 0; i < segments.length; i++) {
    const step = advanceCursor(cursor, segments, i, value, fullKey);
    if (!step.ok) {
      return err(step.error);
    }
    cursor = step.value;
  }
  return ok(undefined);
}

function advanceCursor(
  cursor: unknown,
  segments: PathSegment[],
  i: number,
  value: unknown,
  fullKey: string,
): Result<unknown, UnflattenError> {
  const segment = segments[i];
  if (segment === undefined) {
    return ok(cursor);
  }
  if (typeof cursor !== 'object' || cursor === null) {
    return err({
      kind: 'conflicting-paths',
      message: `Path '${fullKey}' conflicts with a scalar at an earlier prefix.`,
      path: fullKey,
    });
  }
  if (i === segments.length - 1) {
    assign(cursor, segment.key, segment.isArrayIndex, value);
    return ok(cursor);
  }
  const nextIsArray = segments[i + 1]?.isArrayIndex ?? false;
  const child = ensureChild(cursor, segment.key, segment.isArrayIndex, nextIsArray);
  if (child === null) {
    return err({
      kind: 'conflicting-paths',
      message: `Path '${fullKey}' conflicts with an earlier prefix at '${segment.key}'.`,
      path: fullKey,
    });
  }
  return ok(child);
}

function assign(cursor: object, key: string, isArrayIdx: boolean, value: unknown): void {
  if (isArrayIdx && Array.isArray(cursor)) {
    cursor[Number(key)] = value;
  } else {
    (cursor as Record<string, unknown>)[key] = value;
  }
}

function ensureChild(
  cursor: object,
  key: string,
  isArrayIdx: boolean,
  nextIsArray: boolean,
): object | null {
  const container = cursor as Record<string, unknown> | unknown[];
  const existing = readChild(container, key, isArrayIdx);
  const reused = reuseExisting(existing, nextIsArray);
  if (reused !== undefined) {
    return reused;
  }
  const fresh: object = nextIsArray ? [] : {};
  writeChild(container, key, isArrayIdx, fresh);
  return fresh;
}

function readChild(
  container: Record<string, unknown> | unknown[],
  key: string,
  isArrayIdx: boolean,
): unknown {
  if (isArrayIdx && Array.isArray(container)) {
    return container[Number(key)];
  }
  return (container as Record<string, unknown>)[key];
}

function reuseExisting(existing: unknown, nextIsArray: boolean): object | null | undefined {
  if (existing === undefined || existing === null) {
    return undefined;
  }
  if (typeof existing !== 'object') {
    return null;
  }
  return Array.isArray(existing) === nextIsArray ? existing : null;
}

function writeChild(
  container: Record<string, unknown> | unknown[],
  key: string,
  isArrayIdx: boolean,
  value: object,
): void {
  if (isArrayIdx && Array.isArray(container)) {
    container[Number(key)] = value;
    return;
  }
  (container as Record<string, unknown>)[key] = value;
}
