import { type Result, err, ok } from '../types/result';

import { parseJson, type ParseError } from './parse';

/**
 * Structural deep-equality check between two JSON documents.
 *
 * Complements `diff`: `diff` enumerates every change, this answers
 * "are these equivalent?" with a yes/no and (on no) the FIRST point
 * of divergence as a JSON Pointer + a short human-readable reason.
 * Use cases differ — diff is for code-review style output, equality
 * is for "my prod response matches my golden fixture, right?".
 *
 * Key order does not affect equality (objects are compared as
 * unordered key sets). Array order does (arrays are sequences).
 */
/** Outcome of `jsonDeepEqual`. On inequality, includes a reason and a JSON Pointer to the first divergence. */
export type EqualityResult =
  | { equal: true }
  | { equal: false; reason: string; firstDifferencePath: string };

/** Side of the comparison the error originated on. */
export type EqualSide = 'left' | 'right';

/** Error returned when one of the inputs to `jsonDeepEqual` could not be parsed. */
export type EqualInputError = {
  side: EqualSide;
  parse: ParseError;
};

/**
 * Structural deep-equality check between two JSON documents.
 *
 * @param leftText - JSON text on the left side.
 * @param rightText - JSON text on the right side.
 * @returns A Result whose ok value is an EqualityResult (with `equal: true` or `equal: false` plus a divergence reason), or an EqualInputError when either side cannot be parsed.
 * @example
 * const r = jsonDeepEqual('{"a":1}', '{"a":1}');
 * if (r.ok && r.value.equal) {
 *   console.log('match');
 * }
 */
export function jsonDeepEqual(
  leftText: string,
  rightText: string,
): Result<EqualityResult, EqualInputError> {
  const left = parseJson(leftText);
  if (!left.ok) {
    return err({ side: 'left', parse: left.error });
  }
  const right = parseJson(rightText);
  if (!right.ok) {
    return err({ side: 'right', parse: right.error });
  }
  return ok(compare(left.value, right.value, ''));
}

function compare(a: unknown, b: unknown, path: string): EqualityResult {
  if (a === b) {
    return { equal: true };
  }
  const trivial = checkTrivialMismatches(a, b, path);
  if (trivial !== null) {
    return trivial;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return compareArrays(a, b, path);
  }
  if (typeof a === 'object') {
    return compareObjects(a as Record<string, unknown>, b as Record<string, unknown>, path);
  }
  return notEqual(
    `primitives differ at ${displayPath(path)}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`,
    path,
  );
}

function checkTrivialMismatches(a: unknown, b: unknown, path: string): EqualityResult | null {
  if (a === null || b === null) {
    return notEqual(`one side is null at ${displayPath(path)}`, path);
  }
  const typeA = typeof a;
  const typeB = typeof b;
  if (typeA !== typeB) {
    return notEqual(`type mismatch at ${displayPath(path)}: ${typeA} vs ${typeB}`, path);
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return notEqual(`array vs non-array at ${displayPath(path)}`, path);
  }
  return null;
}

function compareArrays(a: unknown[], b: unknown[], path: string): EqualityResult {
  if (a.length !== b.length) {
    return notEqual(
      `array length mismatch at ${displayPath(path)}: ${String(a.length)} vs ${String(b.length)}`,
      `${path}/length`,
    );
  }
  for (let i = 0; i < a.length; i++) {
    const result = compare(a[i], b[i], `${path}/${String(i)}`);
    if (!result.equal) {
      return result;
    }
  }
  return { equal: true };
}

function compareObjects(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  path: string,
): EqualityResult {
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) {
    return notEqual(
      `object key-count mismatch at ${displayPath(path)}: ${String(keysA.length)} vs ${String(keysB.length)}`,
      path,
    );
  }
  for (let i = 0; i < keysA.length; i++) {
    if (keysA[i] !== keysB[i]) {
      const missing = keysA[i];
      return notEqual(
        `key '${String(missing)}' missing on one side at ${displayPath(path)}`,
        `${path}/${escapePointer(String(missing))}`,
      );
    }
  }
  for (const key of keysA) {
    const result = compare(a[key], b[key], `${path}/${escapePointer(key)}`);
    if (!result.equal) {
      return result;
    }
  }
  return { equal: true };
}

function notEqual(reason: string, path: string): EqualityResult {
  return { equal: false, reason, firstDifferencePath: path === '' ? '/' : path };
}

function displayPath(path: string): string {
  return path === '' ? '(root)' : path;
}

// RFC 6901 §3 — '~' → '~0', '/' → '~1'.
function escapePointer(segment: string): string {
  return segment.replace(/~/g, '~0').replace(/\//g, '~1');
}
