import { type Result, err, ok } from '../types/result';

import { parseJson } from './parse';

import type { DiffConfig } from '../config/types';

/** Kind of structural change reported by `diffJson`. */
export type DiffChangeKind = 'added' | 'removed' | 'modified';

/** A single change in a `DiffResult.changes` list. */
export type DiffChange = {
  kind: DiffChangeKind;
  /** JSON Pointer to the changed location. `/` denotes the document root. */
  path: string;
  /** Value on the left side, when the kind is `removed` or `modified`. */
  before?: unknown;
  /** Value on the right side, when the kind is `added` or `modified`. */
  after?: unknown;
};

/** Top-level result of `diffJson`. */
export type DiffResult = {
  identical: boolean;
  changes: DiffChange[];
};

/** Error returned when one of the inputs to `diffJson` could not be parsed. */
export type DiffInputError = {
  side: 'left' | 'right';
  message: string;
  line?: number;
  column?: number;
};

const DEFAULT_CONFIG: DiffConfig = {
  arrayMatching: 'position',
  coerceTypes: false,
  ignoreCase: false,
  ignoreWhitespace: false,
  depthLimit: Number.POSITIVE_INFINITY,
  inlineHighlight: 'line',
};

type Equals = (a: unknown, b: unknown) => boolean;

type Ctx = { config: DiffConfig; equals: Equals; out: DiffChange[] };
type Frame = { path: string; depth: number };

const ROOT: Frame = { path: '', depth: 0 };

/**
 * Compute a structural diff between two JSON documents.
 *
 * @param leftText - JSON text on the left side.
 * @param rightText - JSON text on the right side.
 * @param config - Array-matching, coercion, and depth options.
 * @returns A Result whose ok value lists the changes (and an `identical` flag), or a DiffInputError when one side cannot be parsed.
 * @example
 * const r = diffJson('{"a":1}', '{"a":2}');
 * if (r.ok) {
 *   console.log(r.value.changes);
 * }
 */
export function diffJson(
  leftText: string,
  rightText: string,
  config: DiffConfig = DEFAULT_CONFIG,
): Result<DiffResult, DiffInputError> {
  const left = parseJson(leftText);
  if (!left.ok) {
    return err({
      side: 'left',
      message: left.error.message,
      line: left.error.line,
      column: left.error.column,
    });
  }
  const right = parseJson(rightText);
  if (!right.ok) {
    return err({
      side: 'right',
      message: right.error.message,
      line: right.error.line,
      column: right.error.column,
    });
  }
  const ctx: Ctx = { config, equals: makeEquals(config), out: [] };
  walk(ctx, left.value, right.value, ROOT);
  return ok({ changes: ctx.out, identical: ctx.out.length === 0 });
}

function walk(ctx: Ctx, left: unknown, right: unknown, frame: Frame): void {
  if (frame.depth >= ctx.config.depthLimit) {
    pushIfDifferent(ctx, left, right, frame);
    return;
  }
  if (ctx.equals(left, right)) {
    return;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    walkArrays(ctx, left, right, frame);
    return;
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    walkObjects(ctx, left, right, frame);
    return;
  }
  pushModified(ctx, left, right, frame);
}

function pushIfDifferent(ctx: Ctx, left: unknown, right: unknown, frame: Frame): void {
  if (!ctx.equals(left, right)) {
    pushModified(ctx, left, right, frame);
  }
}

function pushModified(ctx: Ctx, left: unknown, right: unknown, frame: Frame): void {
  ctx.out.push({ kind: 'modified', path: frame.path || '/', before: left, after: right });
}

function walkArrays(ctx: Ctx, left: unknown[], right: unknown[], frame: Frame): void {
  if (ctx.config.arrayMatching === 'value') {
    walkArraysByValue(ctx, left, right, frame.path);
    return;
  }
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i++) {
    const childPath = `${frame.path}/${String(i)}`;
    if (i >= left.length) {
      ctx.out.push({ kind: 'added', path: childPath, after: right[i] });
    } else if (i >= right.length) {
      ctx.out.push({ kind: 'removed', path: childPath, before: left[i] });
    } else {
      walk(ctx, left[i], right[i], { path: childPath, depth: frame.depth + 1 });
    }
  }
}

function walkArraysByValue(ctx: Ctx, left: unknown[], right: unknown[], path: string): void {
  const matchedRight = new Set<number>();
  for (let i = 0; i < left.length; i++) {
    const found = right.findIndex((rv, j) => !matchedRight.has(j) && ctx.equals(left[i], rv));
    if (found === -1) {
      ctx.out.push({ kind: 'removed', path: `${path}/${String(i)}`, before: left[i] });
    } else {
      matchedRight.add(found);
    }
  }
  for (let j = 0; j < right.length; j++) {
    if (!matchedRight.has(j)) {
      ctx.out.push({ kind: 'added', path: `${path}/${String(j)}`, after: right[j] });
    }
  }
}

function walkObjects(
  ctx: Ctx,
  left: Record<string, unknown>,
  right: Record<string, unknown>,
  frame: Frame,
): void {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    const childPath = `${frame.path}/${escapeJsonPointer(key)}`;
    const inLeft = Object.hasOwn(left, key);
    const inRight = Object.hasOwn(right, key);
    if (!inLeft) {
      ctx.out.push({ kind: 'added', path: childPath, after: right[key] });
    } else if (!inRight) {
      ctx.out.push({ kind: 'removed', path: childPath, before: left[key] });
    } else {
      walk(ctx, left[key], right[key], {
        path: childPath,
        depth: frame.depth + 1,
      });
    }
  }
}

function escapeJsonPointer(key: string): string {
  return key.replace(/~/g, '~0').replace(/\//g, '~1');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function makeEquals(config: DiffConfig): Equals {
  function eq(a: unknown, b: unknown): boolean {
    if (a === b) {
      return true;
    }
    if (typeof a === 'string' && typeof b === 'string') {
      return stringEquals(a, b, config);
    }
    return structuralEquals(a, b, config, eq);
  }
  return eq;
}

function structuralEquals(a: unknown, b: unknown, config: DiffConfig, eq: Equals): boolean {
  if (config.coerceTypes && bothScalar(a, b)) {
    return String(a) === String(b);
  }
  if (typeof a !== typeof b) {
    return false;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return arrayEquals(a, b, eq);
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    return objectEquals(a, b, eq);
  }
  return false;
}

function stringEquals(a: string, b: string, config: DiffConfig): boolean {
  let ax = a;
  let bx = b;
  if (config.ignoreWhitespace) {
    ax = ax.replace(/\s+/g, ' ').trim();
    bx = bx.replace(/\s+/g, ' ').trim();
  }
  if (config.ignoreCase) {
    ax = ax.toLowerCase();
    bx = bx.toLowerCase();
  }
  return ax === bx;
}

function bothScalar(a: unknown, b: unknown): boolean {
  return (
    (typeof a === 'string' || typeof a === 'number' || typeof a === 'boolean' || a === null) &&
    (typeof b === 'string' || typeof b === 'number' || typeof b === 'boolean' || b === null)
  );
}

function arrayEquals(a: unknown[], b: unknown[], eq: Equals): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((v, i) => eq(v, b[i]));
}

function objectEquals(a: Record<string, unknown>, b: Record<string, unknown>, eq: Equals): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  return aKeys.every((k) => Object.hasOwn(b, k) && eq(a[k], b[k]));
}
