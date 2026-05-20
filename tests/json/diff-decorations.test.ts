import { describe, expect, it } from 'vitest';

import { computeDiffDecorations, EMPTY_DIFF_DECORATIONS } from '../../src/json/diff-decorations';

import type { DiffChange } from '../../src/json/diff';

const LEFT = '{\n  "version": "0.1.0",\n  "old": true\n}';
const RIGHT = '{\n  "version": "0.2.0",\n  "fresh": true\n}';
const NO_CHANGES: DiffChange[] = [];

describe('computeDiffDecorations · mode=off', () => {
  it('returns empty regardless of inputs', () => {
    const changes: DiffChange[] = [
      { kind: 'modified', path: '/version', before: '0.1.0', after: '0.2.0' },
    ];
    const out = computeDiffDecorations(LEFT, RIGHT, changes, 'off');
    expect(out).toEqual(EMPTY_DIFF_DECORATIONS);
  });
});

describe('computeDiffDecorations · mode=line (default)', () => {
  it('returns empty when both sides match', () => {
    const out = computeDiffDecorations(LEFT, LEFT, NO_CHANGES, 'line');
    expect(out).toEqual(EMPTY_DIFF_DECORATIONS);
  });

  it('marks the differing line as modified on both sides', () => {
    const out = computeDiffDecorations(LEFT, RIGHT, NO_CHANGES, 'line');
    // Lines 2 ("version") and 3 ("old"/"fresh") both differ — two modified pairs.
    const leftLines = out.left.map((d) => d.startLine).sort();
    const rightLines = out.right.map((d) => d.startLine).sort();
    expect(leftLines).toEqual([2, 3]);
    expect(rightLines).toEqual([2, 3]);
    expect(out.left.every((d) => d.variant === 'modified')).toBe(true);
  });

  it('uses removed/added variants for unpaired lines', () => {
    const out = computeDiffDecorations('a\nb\nc', 'a\nc', NO_CHANGES, 'line');
    expect(out.left).toHaveLength(1);
    expect(out.left[0]?.variant).toBe('removed');
    expect(out.right).toHaveLength(0);
  });

  it('ignores the semantic changes array entirely', () => {
    // Even with no changes recorded, raw text differences are still highlighted.
    const out = computeDiffDecorations(LEFT, RIGHT, NO_CHANGES, 'line');
    expect(out.left.length).toBeGreaterThan(0);
  });
});

describe('computeDiffDecorations · mode=semantic', () => {
  it('returns empty when there are no changes', () => {
    const out = computeDiffDecorations(LEFT, LEFT, NO_CHANGES, 'semantic');
    expect(out).toEqual(EMPTY_DIFF_DECORATIONS);
  });

  it('marks modified paths on both sides', () => {
    const changes: DiffChange[] = [
      { kind: 'modified', path: '/version', before: '0.1.0', after: '0.2.0' },
    ];
    const out = computeDiffDecorations(LEFT, RIGHT, changes, 'semantic');
    expect(out.left.map((d) => d.startLine)).toEqual([2]);
    expect(out.right.map((d) => d.startLine)).toEqual([2]);
    expect(out.left[0]?.variant).toBe('modified');
    expect(out.right[0]?.variant).toBe('modified');
  });

  it('marks removed-only paths on the left side', () => {
    const changes: DiffChange[] = [{ kind: 'removed', path: '/old', before: true }];
    const out = computeDiffDecorations(LEFT, RIGHT, changes, 'semantic');
    expect(out.left).toHaveLength(1);
    expect(out.right).toHaveLength(0);
    expect(out.left[0]?.variant).toBe('removed');
  });

  it('marks added-only paths on the right side', () => {
    const changes: DiffChange[] = [{ kind: 'added', path: '/fresh', after: true }];
    const out = computeDiffDecorations(LEFT, RIGHT, changes, 'semantic');
    expect(out.left).toHaveLength(0);
    expect(out.right).toHaveLength(1);
    expect(out.right[0]?.variant).toBe('added');
  });

  it('silently skips paths the locator cannot resolve', () => {
    const changes: DiffChange[] = [
      { kind: 'modified', path: '/does/not/exist', before: 1, after: 2 },
    ];
    const out = computeDiffDecorations(LEFT, RIGHT, changes, 'semantic');
    expect(out.left).toHaveLength(0);
    expect(out.right).toHaveLength(0);
  });

  it('does not throw on unparseable input', () => {
    const changes: DiffChange[] = [{ kind: 'added', path: '/x', after: 1 }];
    expect(() => computeDiffDecorations('{bad}', RIGHT, changes, 'semantic')).not.toThrow();
  });

  it('maps a root-level modification (path "/") to the empty pointer', () => {
    const changes: DiffChange[] = [{ kind: 'modified', path: '/', before: 1, after: 2 }];
    const out = computeDiffDecorations('1', '2', changes, 'semantic');
    expect(out.left).toHaveLength(1);
    expect(out.right).toHaveLength(1);
  });
});
