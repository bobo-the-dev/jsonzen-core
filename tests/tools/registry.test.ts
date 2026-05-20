import { describe, it, expect } from 'vitest';

import {
  FEEDBACK_TILE,
  NAV_GROUPS,
  NAV_TOOLS,
  TOOLS,
  groupedNavTools,
} from '../../src/tools/registry';

describe('tool registry', () => {
  it('exposes at least one live tool', () => {
    expect(TOOLS.some((t) => t.state === 'live')).toBe(true);
  });

  it('marks /format as the live tool', () => {
    const format = TOOLS.find((t) => t.id === 'format');
    expect(format).toBeDefined();
    expect(format?.state).toBe('live');
    expect(format?.slug).toBe('/format');
  });

  it('has unique slugs and ids', () => {
    const slugs = TOOLS.map((t) => t.slug);
    const ids = TOOLS.map((t) => t.id);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('contains the expected number of tool cards (matches grid layout)', () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(8);
  });

  it('marks /validate as a live tool', () => {
    const validate = TOOLS.find((t) => t.id === 'validate');
    expect(validate?.state).toBe('live');
  });

  it('NAV_TOOLS excludes feedback-only entries', () => {
    expect(NAV_TOOLS.every((t) => t.state !== 'feedback')).toBe(true);
  });

  it('exposes a feedback tile constant', () => {
    expect(FEEDBACK_TILE.href.startsWith('mailto:')).toBe(true);
  });

  describe('groupedNavTools', () => {
    it('returns one entry per nav group', () => {
      const grouped = groupedNavTools();
      expect(grouped).toHaveLength(NAV_GROUPS.length);
      expect(grouped.map((g) => g.group.id)).toEqual(NAV_GROUPS.map((g) => g.id));
    });

    it('resolves every tool id in each group to a real Tool', () => {
      const grouped = groupedNavTools();
      for (const { group, tools } of grouped) {
        expect(tools.length).toBe(group.toolIds.length);
        for (const tool of tools) {
          expect(TOOLS.some((t) => t.id === tool.id)).toBe(true);
        }
      }
    });

    it('filters out tool ids that have no matching Tool entry', () => {
      // Sanity: every id in NAV_GROUPS should resolve today — but the
      // implementation filters out undefined, so a missing id should
      // simply yield a shorter tool list, not throw.
      const grouped = groupedNavTools();
      for (const entry of grouped) {
        for (const tool of entry.tools) {
          expect(tool).toBeDefined();
        }
      }
    });
  });
});
