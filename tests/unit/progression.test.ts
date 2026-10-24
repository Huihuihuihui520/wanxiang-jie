import { describe, expect, it } from 'vitest';
import { MERIDIANS } from '../../src/data/meridians';
import { REALM_PROGRESS } from '../../src/data/realmProgress';
import { REALMS } from '../../src/data/realms';

describe('境界修炼消耗表 (REALM_PROGRESS)', () => {
  it('每个 realm 都能在 REALMS 中找到，且不重复', () => {
    const validIds = new Set(REALMS.map((r) => r.id));
    const progressRealms = REALM_PROGRESS.map((p) => p.realm);
    expect(progressRealms.every((id) => validIds.has(id))).toBe(true);
    expect(new Set(progressRealms).size).toBe(progressRealms.length);
  });

  it('每个境界的 stageCosts 全部为正整数，且后一项不小于前一项', () => {
    for (const p of REALM_PROGRESS) {
      for (let i = 0; i < p.stageCosts.length; i++) {
        const cost = p.stageCosts[i];
        expect(Number.isInteger(cost) && cost > 0).toBe(true);
        if (i > 0) {
          expect(cost).toBeGreaterThanOrEqual(p.stageCosts[i - 1]);
        }
      }
    }
  });

  it('最后一项的 breakthroughCost 为 null；其余项为正整数', () => {
    expect(REALM_PROGRESS.length).toBeGreaterThan(0);
    for (let i = 0; i < REALM_PROGRESS.length; i++) {
      const cost = REALM_PROGRESS[i].breakthroughCost;
      if (i === REALM_PROGRESS.length - 1) {
        expect(cost).toBeNull();
      } else {
        expect(typeof cost === 'number' && Number.isInteger(cost) && cost > 0).toBe(true);
      }
    }
  });
});

describe('大道经脉图 (MERIDIANS)', () => {
  it('MERIDIANS 的 id 不重复', () => {
    const ids = MERIDIANS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每条经脉的 costs 非空、全部为正整数、严格递增', () => {
    for (const m of MERIDIANS) {
      expect(m.costs.length).toBeGreaterThan(0);
      for (let i = 0; i < m.costs.length; i++) {
        const cost = m.costs[i];
        expect(Number.isInteger(cost) && cost > 0).toBe(true);
        if (i > 0) {
          expect(cost).toBeGreaterThan(m.costs[i - 1]);
        }
      }
    }
  });

  it('每条经脉至少提供一项属性或 rerollsPerLevel', () => {
    for (const m of MERIDIANS) {
      const hasStat = Object.keys(m.perLevel).length > 0;
      const hasReroll = typeof m.rerollsPerLevel === 'number' && m.rerollsPerLevel > 0;
      expect(hasStat || hasReroll).toBe(true);
    }
  });
});
