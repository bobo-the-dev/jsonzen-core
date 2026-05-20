import { describe, expect, it } from 'vitest';

import { deleteAtPath, getAtPath, moveArrayItem, setAtPath } from '../../src/json/mutate';

describe('setAtPath', () => {
  it('replaces root when path is empty', () => {
    expect(setAtPath({ a: 1 }, [], 42)).toBe(42);
  });

  it('replaces a deep value and clones along the path', () => {
    const root = { a: { b: [1, 2, { c: 'old' }] } };
    const out = setAtPath(root, ['a', 'b', 2, 'c'], 'new') as typeof root;
    expect(out.a.b[2]).toEqual({ c: 'new' });
    // immutability — original untouched
    expect(root.a.b[2]).toEqual({ c: 'old' });
  });

  it('returns same reference when the path is unreachable', () => {
    const root = { a: 1 };
    expect(setAtPath(root, ['missing', 'x'], 5)).toBe(root);
  });

  it('rejects an array index when current is an object', () => {
    const root = { a: 1 };
    expect(setAtPath(root, [0], 5)).toBe(root);
  });

  it('returns the original value unchanged when path traverses through a scalar', () => {
    const root = { a: 5 };
    // 'a' exists but is a number — walking into it via ['a', 'b'] is
    // unreachable, so the deep value comes back equal to the original.
    const out = setAtPath(root, ['a', 'b'], 99) as typeof root;
    expect(out.a).toBe(5);
  });

  it('returns same reference when an array path segment is a string', () => {
    const root = [1, 2, 3];
    expect(setAtPath(root, ['x'], 99)).toBe(root);
  });

  it('leaves the array contents intact when an out-of-range array index is requested', () => {
    const root = { items: [1, 2, 3] };
    const out = setAtPath(root, ['items', 10], 99) as typeof root;
    expect(out.items).toEqual([1, 2, 3]);
  });
});

describe('deleteAtPath', () => {
  it('drops an object key', () => {
    const out = deleteAtPath({ a: 1, b: 2 }, ['b']);
    expect(out).toEqual({ a: 1 });
  });

  it('splices an array index', () => {
    const out = deleteAtPath([10, 20, 30], [1]);
    expect(out).toEqual([10, 30]);
  });

  it('returns same reference for an unreachable path', () => {
    const root = { a: 1 };
    expect(deleteAtPath(root, ['missing'])).toBe(root);
  });

  it('returns undefined when path is empty', () => {
    expect(deleteAtPath({ a: 1 }, [])).toBeUndefined();
  });

  it('deletes a deeply nested array element while cloning the parent chain', () => {
    const root = { items: [[10, 20, 30]] };
    const out = deleteAtPath(root, ['items', 0, 1]) as { items: number[][] };
    expect(out.items[0]).toEqual([10, 30]);
    // original untouched
    expect(root.items[0]).toEqual([10, 20, 30]);
  });

  it('deletes a deeply nested object key while cloning the parent chain', () => {
    const root = { a: { b: { c: 1, d: 2 } } };
    const out = deleteAtPath(root, ['a', 'b', 'd']) as typeof root;
    expect(out.a.b).toEqual({ c: 1 });
    expect(root.a.b).toEqual({ c: 1, d: 2 });
  });

  it('leaves the scalar value alone when a delete path traverses through it', () => {
    const root = { a: 5 };
    const out = deleteAtPath(root, ['a', 'b']) as typeof root;
    expect(out.a).toBe(5);
  });

  it('returns same reference when an array delete path uses a string segment', () => {
    const root = [1, 2, 3];
    expect(deleteAtPath(root, ['x'])).toBe(root);
  });

  it('returns same reference when an out-of-range array index is requested', () => {
    const root = [1, 2, 3];
    expect(deleteAtPath(root, [99])).toBe(root);
  });

  it('returns same reference when an array delete path uses a negative index', () => {
    const root = [1, 2, 3];
    expect(deleteAtPath(root, [-1])).toBe(root);
  });

  it('returns same reference when delete on a missing object key', () => {
    const root = { a: 1 };
    expect(deleteAtPath(root, ['missing', 'x'])).toBe(root);
  });

  it('returns input unchanged when an array-index segment is given for an object cursor', () => {
    const root = { a: { b: 1 } };
    // Deleting via `a` (string) then `0` (number) — second segment is the
    // wrong kind for an object, so the delete returns the parent unchanged.
    const out = deleteAtPath(root, ['a', 0]) as typeof root;
    expect(out.a).toEqual({ b: 1 });
  });
});

describe('moveArrayItem', () => {
  it('shifts an item down', () => {
    expect(moveArrayItem([10, 20, 30], [0], 1)).toEqual([20, 10, 30]);
  });

  it('shifts an item up', () => {
    expect(moveArrayItem([10, 20, 30], [2], -1)).toEqual([10, 30, 20]);
  });

  it('no-ops when target is out of range', () => {
    const root = [1, 2, 3];
    expect(moveArrayItem(root, [0], -1)).toBe(root);
    expect(moveArrayItem(root, [2], 1)).toBe(root);
  });

  it('works on a nested array', () => {
    const root = { items: ['a', 'b', 'c'] };
    const out = moveArrayItem(root, ['items', 0], 2) as typeof root;
    expect(out.items).toEqual(['b', 'c', 'a']);
  });

  it('rejects when last segment is not a number', () => {
    const root = { a: 1 };
    expect(moveArrayItem(root, ['a'], 1)).toBe(root);
  });

  it('returns same reference when path is empty', () => {
    const root = [1, 2, 3];
    expect(moveArrayItem(root, [], 1)).toBe(root);
  });

  it('returns same reference when the parent at path is not an array', () => {
    const root = { a: { b: 1 } };
    // Last segment is a number, but `a` is an object — not an array.
    expect(moveArrayItem(root, ['a', 0], 1)).toBe(root);
  });
});

describe('getAtPath', () => {
  it('returns the value at a path', () => {
    expect(getAtPath({ a: { b: [1, 2, 3] } }, ['a', 'b', 1])).toBe(2);
  });

  it('returns undefined for an unreachable path', () => {
    expect(getAtPath({ a: 1 }, ['missing'])).toBeUndefined();
    expect(getAtPath({ a: 1 }, ['a', 'b'])).toBeUndefined();
  });
});
