import { describe, expect, it } from 'vitest';
import { FALLBACK_INSIGHT, INSIGHT_OPTIONS } from '../../src/data/insights';
import { applyInsightStack, rollInsightChoices } from '../../src/systems/insight';
import { createRng } from '../../src/systems/rng';

describe('顿悟三选一', () => {
  it('抽出 3 个互不相同的选项', () => {
    const rng = createRng(1);
    for (let i = 0; i < 50; i++) {
      const picked = rollInsightChoices(INSIGHT_OPTIONS, {}, rng, 3, FALLBACK_INSIGHT);
      expect(picked).toHaveLength(3);
      expect(new Set(picked.map((o) => o.id)).size).toBe(3);
    }
  });

  it('已升满的选项不再出现', () => {
    const stacks = { sword_up: 7, sharp: 5 };
    const rng = createRng(2);
    for (let i = 0; i < 50; i++) {
      const ids = rollInsightChoices(INSIGHT_OPTIONS, stacks, rng, 3, FALLBACK_INSIGHT).map((o) => o.id);
      expect(ids).not.toContain('sword_up');
      expect(ids).not.toContain('sharp');
    }
  });

  it('可选项不足 3 个时只返回剩余项', () => {
    const stacks = Object.fromEntries(INSIGHT_OPTIONS.map((o) => [o.id, o.maxStacks]));
    stacks.swift = 0;
    const picked = rollInsightChoices(INSIGHT_OPTIONS, stacks, createRng(3), 3, FALLBACK_INSIGHT);
    expect(picked.map((o) => o.id)).toEqual(['swift']);
  });

  it('全部升满时返回兜底选项', () => {
    const stacks = Object.fromEntries(INSIGHT_OPTIONS.map((o) => [o.id, o.maxStacks]));
    expect(rollInsightChoices(INSIGHT_OPTIONS, stacks, createRng(4), 3, FALLBACK_INSIGHT)).toEqual([FALLBACK_INSIGHT]);
  });

  it('选择后层数 +1，且不修改原记录', () => {
    const before = { sharp: 1 };
    const after = applyInsightStack(before, 'sharp');
    expect(after.sharp).toBe(2);
    expect(before.sharp).toBe(1);
  });
});
