import { diffLines, type LineDiffEntry } from './line-diff';
import { locateJsonPointers, type EditorDecoration, type PointerLocations } from './locate';

import type { DiffChange } from './diff';

/** Editor decorations for both sides of a diff view. */
export type DiffDecorations = {
  left: readonly EditorDecoration[];
  right: readonly EditorDecoration[];
};

/** A diff-decoration pair with no entries, returned when highlighting is disabled. */
export const EMPTY_DIFF_DECORATIONS: DiffDecorations = { left: [], right: [] };

/** Selects which kind of editor highlighting `computeDiffDecorations` emits. */
export type InlineHighlightMode = 'line' | 'semantic' | 'off';

/**
 * Translate diff results into Monaco line decorations for each side.
 *   - `line`: LCS-based per-line diff over raw text (git-style).
 *   - `semantic`: per-JSON-pointer highlights from the structural diff.
 *   - `off`: no editor decorations.
 */
export function computeDiffDecorations(
  leftText: string,
  rightText: string,
  changes: readonly DiffChange[],
  mode: InlineHighlightMode = 'line',
): DiffDecorations {
  if (mode === 'off') {
    return EMPTY_DIFF_DECORATIONS;
  }
  if (mode === 'semantic') {
    return semanticDecorations(leftText, rightText, changes);
  }
  return lineDecorations(leftText, rightText);
}

function lineDecorations(leftText: string, rightText: string): DiffDecorations {
  const entries = diffLines(leftText, rightText);
  const left: EditorDecoration[] = [];
  const right: EditorDecoration[] = [];
  for (const entry of entries) {
    const dec = wholeLineDecoration(entry);
    if (entry.side === 'left') {
      left.push(dec);
    } else {
      right.push(dec);
    }
  }
  return { left, right };
}

function wholeLineDecoration(entry: LineDiffEntry): EditorDecoration {
  return {
    startLine: entry.line,
    startColumn: 1,
    endLine: entry.line,
    endColumn: 1,
    variant: entry.variant,
  };
}

function semanticDecorations(
  leftText: string,
  rightText: string,
  changes: readonly DiffChange[],
): DiffDecorations {
  const leftMap = safeLocate(leftText);
  const rightMap = safeLocate(rightText);
  const left: EditorDecoration[] = [];
  const right: EditorDecoration[] = [];
  for (const change of changes) {
    const variant = variantFor(change.kind);
    if (change.kind !== 'added') {
      pushDecoration(left, leftMap, change.path, variant);
    }
    if (change.kind !== 'removed') {
      pushDecoration(right, rightMap, change.path, variant);
    }
  }
  return { left, right };
}

function pushDecoration(
  out: EditorDecoration[],
  map: PointerLocations,
  path: string,
  variant: EditorDecoration['variant'],
): void {
  const pointer = path === '/' ? '' : path;
  const pos = map.get(pointer);
  if (!pos) {
    return;
  }
  out.push({
    startLine: pos.startLine,
    startColumn: pos.startColumn,
    endLine: pos.endLine,
    endColumn: pos.endColumn,
    variant,
  });
}

function variantFor(kind: DiffChange['kind']): EditorDecoration['variant'] {
  if (kind === 'added') {
    return 'added';
  }
  if (kind === 'removed') {
    return 'removed';
  }
  return 'modified';
}

function safeLocate(text: string): PointerLocations {
  try {
    return locateJsonPointers(text);
  } catch {
    return new Map();
  }
}
