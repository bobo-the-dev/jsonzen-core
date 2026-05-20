/**
 * Pure mutation helpers. Every function returns a new value; input is
 * treated as frozen. Paths use the same `PathSegment` shape as the query
 * path-builder: strings for object keys, numbers for array indices.
 */

import type { PathSegment } from '../query/path-builder';

/**
 * Return a clone of `root` with the value at `path` replaced by `next`.
 * Returns the same reference if the path is unreachable (a missing key
 * or out-of-range index) — callers can detect a no-op by reference
 * comparison.
 */
export function setAtPath(root: unknown, path: readonly PathSegment[], next: unknown): unknown {
  if (path.length === 0) {
    return next;
  }
  return walkSet(root, path, 0, next);
}

function walkSet(
  current: unknown,
  path: readonly PathSegment[],
  index: number,
  next: unknown,
): unknown {
  if (index === path.length) {
    return next;
  }
  const seg = path[index];
  if (seg === undefined) {
    return current;
  }
  if (Array.isArray(current)) {
    return setInArray(current, seg, path, index, next);
  }
  if (isPlainObject(current)) {
    return setInObject(current, seg, path, index, next);
  }
  return current;
}

function setInArray(
  current: readonly unknown[],
  seg: PathSegment,
  path: readonly PathSegment[],
  index: number,
  next: unknown,
): unknown {
  if (typeof seg !== 'number' || seg < 0 || seg >= current.length) {
    return current;
  }
  const clone: unknown[] = current.slice();
  clone[seg] = walkSet(current[seg], path, index + 1, next);
  return clone;
}

function setInObject(
  current: Record<string, unknown>,
  seg: PathSegment,
  path: readonly PathSegment[],
  index: number,
  next: unknown,
): unknown {
  if (typeof seg !== 'string' || !Object.prototype.hasOwnProperty.call(current, seg)) {
    return current;
  }
  const clone: Record<string, unknown> = { ...current };
  clone[seg] = walkSet(current[seg], path, index + 1, next);
  return clone;
}

/**
 * Remove the entry at `path`. For object paths, deletes the key. For
 * array paths, splices out the index. Returns same reference if the
 * path is unreachable.
 */
export function deleteAtPath(root: unknown, path: readonly PathSegment[]): unknown {
  if (path.length === 0) {
    return undefined;
  }
  return walkDelete(root, path, 0);
}

function walkDelete(current: unknown, path: readonly PathSegment[], index: number): unknown {
  const seg = path[index];
  if (seg === undefined) {
    return current;
  }
  const isLeaf = index === path.length - 1;
  if (Array.isArray(current)) {
    return deleteFromArray(current, seg, path, index, isLeaf);
  }
  if (isPlainObject(current)) {
    return deleteFromObject(current, seg, path, index, isLeaf);
  }
  return current;
}

function deleteFromArray(
  current: readonly unknown[],
  seg: PathSegment,
  path: readonly PathSegment[],
  index: number,
  isLeaf: boolean,
): unknown {
  if (typeof seg !== 'number' || seg < 0 || seg >= current.length) {
    return current;
  }
  const clone: unknown[] = current.slice();
  if (isLeaf) {
    clone.splice(seg, 1);
    return clone;
  }
  clone[seg] = walkDelete(current[seg], path, index + 1);
  return clone;
}

function deleteFromObject(
  current: Record<string, unknown>,
  seg: PathSegment,
  path: readonly PathSegment[],
  index: number,
  isLeaf: boolean,
): unknown {
  if (typeof seg !== 'string' || !Object.prototype.hasOwnProperty.call(current, seg)) {
    return current;
  }
  if (isLeaf) {
    const { [seg]: _drop, ...rest } = current;
    void _drop;
    return rest;
  }
  return { ...current, [seg]: walkDelete(current[seg], path, index + 1) };
}

/**
 * Move an array item at `path` by `delta` positions (positive = down).
 * `path` must point at an array element. Returns same reference if the
 * move is a no-op (out of range or path unreachable).
 */
export function moveArrayItem(root: unknown, path: readonly PathSegment[], delta: number): unknown {
  if (path.length === 0) {
    return root;
  }
  const last = path[path.length - 1];
  if (typeof last !== 'number') {
    return root;
  }
  const parentPath = path.slice(0, -1);
  const parent = getAtPath(root, parentPath);
  if (!Array.isArray(parent)) {
    return root;
  }
  const from = last;
  const to = from + delta;
  if (to < 0 || to >= parent.length || to === from) {
    return root;
  }
  const next: unknown[] = parent.slice();
  const item = next[from];
  next.splice(from, 1);
  next.splice(to, 0, item);
  return setAtPath(root, parentPath, next);
}

/**
 * Read the value at `path`, or undefined if unreachable. Treats arrays
 * and plain objects only — opaque non-JSON types return undefined.
 */
export function getAtPath(root: unknown, path: readonly PathSegment[]): unknown {
  let current: unknown = root;
  for (const seg of path) {
    if (Array.isArray(current) && typeof seg === 'number') {
      current = current[seg];
      continue;
    }
    if (isPlainObject(current) && typeof seg === 'string') {
      current = current[seg];
      continue;
    }
    return undefined;
  }
  return current;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
