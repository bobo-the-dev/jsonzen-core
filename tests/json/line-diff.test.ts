import { describe, expect, it } from 'vitest';

import { diffLines } from '../../src/json/line-diff';

describe('diffLines', () => {
  it('returns no entries for identical text', () => {
    expect(diffLines('a\nb\nc', 'a\nb\nc')).toEqual([]);
  });

  it('marks an inserted line as added on the right', () => {
    const out = diffLines('a\nc', 'a\nb\nc');
    expect(out).toEqual([{ side: 'right', line: 2, variant: 'added' }]);
  });

  it('marks a deleted line as removed on the left', () => {
    const out = diffLines('a\nb\nc', 'a\nc');
    expect(out).toEqual([{ side: 'left', line: 2, variant: 'removed' }]);
  });

  it('fuses a remove+add pair into modified on both sides', () => {
    const out = diffLines('a\nB\nc', 'a\nb\nc');
    expect(out).toEqual([
      { side: 'left', line: 2, variant: 'modified' },
      { side: 'right', line: 2, variant: 'modified' },
    ]);
  });

  it('handles multi-line modifications', () => {
    const out = diffLines('a\nX\nY\nz', 'a\nP\nQ\nz');
    expect(out).toEqual([
      { side: 'left', line: 2, variant: 'modified' },
      { side: 'right', line: 2, variant: 'modified' },
      { side: 'left', line: 3, variant: 'modified' },
      { side: 'right', line: 3, variant: 'modified' },
    ]);
  });

  it('mixes adds and removes when alignment differs', () => {
    const out = diffLines('a\nb\nc', 'a\nx\ny\nc');
    // The 'b' is removed, 'x' and 'y' are added.
    expect(out).toContainEqual({ side: 'left', line: 2, variant: 'modified' });
    expect(out).toContainEqual({ side: 'right', line: 2, variant: 'modified' });
    expect(out).toContainEqual({ side: 'right', line: 3, variant: 'added' });
  });

  it('handles fully disjoint inputs (every line changes)', () => {
    const out = diffLines('a\nb', 'x\ny');
    const variants = new Set(out.map((e) => e.variant));
    expect(variants).toEqual(new Set(['modified']));
    expect(out).toHaveLength(4);
  });

  it('handles empty inputs gracefully', () => {
    expect(diffLines('', '')).toEqual([]);
  });

  it('handles a right side that is empty (all left lines removed)', () => {
    // An empty string splits to [''] (one blank line), so the first left line
    // pairs as `modified` with the blank, and the rest are pure removals.
    const out = diffLines('one\ntwo\nthree', '');
    const leftEntries = out.filter((e) => e.side === 'left');
    const removed = leftEntries.filter((e) => e.variant === 'removed');
    expect(removed.length).toBeGreaterThanOrEqual(2);
  });

  it('handles trailing-only matches on the right (leading removes on the left)', () => {
    // The LCS matches only the last line ('foo'); the two leading blank lines on
    // the left are tail-emitted as removes after the main loop exits.
    const out = diffLines('\n\nfoo', 'foo');
    expect(out.filter((e) => e.side === 'left' && e.variant === 'removed').length).toBe(2);
  });

  it('handles a left side that is empty (all right lines added)', () => {
    const out = diffLines('', 'one\ntwo\nthree');
    const rightEntries = out.filter((e) => e.side === 'right');
    const added = rightEntries.filter((e) => e.variant === 'added');
    expect(added.length).toBeGreaterThanOrEqual(2);
  });
});
