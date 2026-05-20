/**
 * LCS-based line-by-line diff over raw text. Used to drive Monaco line
 * decorations on the Diff tool. Unlike the JSON-pointer-based semantic diff in
 * `diff.ts`, this looks only at line strings — so it works on any text, not
 * just JSON, and produces output that aligns with what a developer expects
 * from a git-style side-by-side view.
 *
 * Output is one entry per *changed* line, in 1-based line numbers, with a
 * `variant`:
 *   - `removed`  — present on the left, absent on the right
 *   - `added`    — present on the right, absent on the left
 *   - `modified` — a removed/added pair aligned at the same LCS offset
 */

/** One changed line in the output of `diffLines`. */
export type LineDiffEntry = {
  side: 'left' | 'right';
  /** 1-based line number on the respective side. */
  line: number;
  variant: 'added' | 'removed' | 'modified';
};

/**
 * Compute a line-by-line diff between two blocks of text using an LCS traceback.
 *
 * @param leftText - Original text.
 * @param rightText - Updated text.
 * @returns One entry per changed line, tagged with the side it belongs to.
 */
export function diffLines(leftText: string, rightText: string): LineDiffEntry[] {
  const left = leftText.split('\n');
  const right = rightText.split('\n');
  const ops = lcsOps(left, right);
  return collapseToVariants(ops);
}

type Op = { kind: 'equal' | 'remove' | 'add'; leftLine?: number; rightLine?: number };

type Cursor = { i: number; j: number };

function lcsOps(a: readonly string[], b: readonly string[]): Op[] {
  const lcs = buildLcsTable(a, b);
  const ops: Op[] = [];
  const cursor: Cursor = { i: a.length, j: b.length };
  const ctx = { ops, cursor, a, b, lcs };
  while (cursor.i > 0 && cursor.j > 0) {
    stepTraceback(ctx);
  }
  while (cursor.i > 0) {
    ops.push({ kind: 'remove', leftLine: cursor.i });
    cursor.i--;
  }
  while (cursor.j > 0) {
    ops.push({ kind: 'add', rightLine: cursor.j });
    cursor.j--;
  }
  return ops.reverse();
}

type TracebackCtx = {
  ops: Op[];
  cursor: Cursor;
  a: readonly string[];
  b: readonly string[];
  lcs: LcsTable;
};

function stepTraceback(ctx: TracebackCtx): void {
  const { ops, cursor, a, b, lcs } = ctx;
  const { i, j } = cursor;
  if (a[i - 1] === b[j - 1]) {
    ops.push({ kind: 'equal', leftLine: i, rightLine: j });
    cursor.i = i - 1;
    cursor.j = j - 1;
    return;
  }
  if (lcsAt(lcs, i - 1, j) >= lcsAt(lcs, i, j - 1)) {
    ops.push({ kind: 'remove', leftLine: i });
    cursor.i = i - 1;
  } else {
    ops.push({ kind: 'add', rightLine: j });
    cursor.j = j - 1;
  }
}

/**
 * Standard LCS DP table, stored row-major in a single flat array so accessor
 * checks stay simple. Index (i, j) lives at `i * (n + 1) + j`.
 */
type LcsTable = { width: number; data: Int32Array };

function buildLcsTable(a: readonly string[], b: readonly string[]): LcsTable {
  const m = a.length;
  const n = b.length;
  const width = n + 1;
  const data = new Int32Array((m + 1) * width);
  const at = (i: number, j: number): number => data[i * width + j] ?? 0;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const idx = i * width + j;
      if (a[i - 1] === b[j - 1]) {
        data[idx] = at(i - 1, j - 1) + 1;
      } else {
        data[idx] = Math.max(at(i - 1, j), at(i, j - 1));
      }
    }
  }
  return { width, data };
}

function lcsAt(table: LcsTable, i: number, j: number): number {
  return table.data[i * table.width + j] ?? 0;
}

/**
 * Walk the op stream as a sequence of hunks (runs of non-equal ops between
 * equal markers). Within each hunk, pair the i-th removal with the i-th
 * addition as a `modified` pair on both sides; surplus removals become pure
 * `removed`, surplus additions become pure `added`. This matches the visual
 * intuition of "the same line position changed", regardless of whether the
 * LCS traceback ordered the removes before or after the adds.
 */
function collapseToVariants(ops: readonly Op[]): LineDiffEntry[] {
  const out: LineDiffEntry[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i]?.kind === 'equal') {
      i++;
      continue;
    }
    const hunkEnd = endOfHunk(ops, i);
    const { removes, adds } = collectHunk(ops, i, hunkEnd);
    emitHunk(out, removes, adds);
    i = hunkEnd;
  }
  return out;
}

function endOfHunk(ops: readonly Op[], start: number): number {
  let k = start;
  while (k < ops.length && ops[k]?.kind !== 'equal') {
    k++;
  }
  return k;
}

function collectHunk(
  ops: readonly Op[],
  start: number,
  end: number,
): { removes: number[]; adds: number[] } {
  const removes: number[] = [];
  const adds: number[] = [];
  for (let k = start; k < end; k++) {
    const op = ops[k];
    if (op?.kind === 'remove' && op.leftLine !== undefined) {
      removes.push(op.leftLine);
    } else if (op?.kind === 'add' && op.rightLine !== undefined) {
      adds.push(op.rightLine);
    }
  }
  return { removes, adds };
}

function emitHunk(out: LineDiffEntry[], removes: readonly number[], adds: readonly number[]): void {
  const pairs = Math.min(removes.length, adds.length);
  for (let k = 0; k < pairs; k++) {
    out.push({ side: 'left', line: removes[k] ?? 0, variant: 'modified' });
    out.push({ side: 'right', line: adds[k] ?? 0, variant: 'modified' });
  }
  for (let k = pairs; k < removes.length; k++) {
    out.push({ side: 'left', line: removes[k] ?? 0, variant: 'removed' });
  }
  for (let k = pairs; k < adds.length; k++) {
    out.push({ side: 'right', line: adds[k] ?? 0, variant: 'added' });
  }
}
