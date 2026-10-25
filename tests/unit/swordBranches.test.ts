import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import { BRANCH_PARAMS } from '../../src/data/branches';
import { createBuild } from '../../src/systems/build';
import { offeredBranches } from '../../src/systems/branchRules';
import { passCooldown } from '../../src/systems/rateLimit';
import { admitVolleyHit } from '../../src/systems/swordAux';
import { appendSwordEntity, chargeSwordSouls, parallelOffsets, soloSwordTarget, swordBounceCount,
  swordReturnReady, swordSoulCount, swordVolleyPlan } from '../../src/systems/swordBranches';

describe('剑修分支护栏', () => {
  it('专精五项、非专精四项，仅专精出现剑意相随', () => {
    const build = { ...createBuild('sword', 'taibai_sword_art', 'qingfeng_sword'), realm: 'jindan' as const };
    expect(offeredBranches(build).map(b => b.id)).toEqual(['sword_chain', 'sword_execute', 'sword_shadow', 'sword_volley']);
    expect(offeredBranches({ ...build, second: 'specialist' }).map(b => b.id))
      .toEqual(['sword_chain', 'sword_execute', 'sword_shadow', 'sword_volley', 'sword_follow']);
  });
  it('弹射最多四次；元婴往返只允许单个精英首领，250ms边界与两次命中上限', () => {
    expect(swordBounceCount(6)).toBe(4); expect(swordBounceCount(-1)).toBe(0);
    expect(soloSwordTarget(1, 'boss', 1)).toBe(true); expect(soloSwordTarget(1, 'elite', 1)).toBe(true);
    expect(soloSwordTarget(2, 'boss', 1)).toBe(false); expect(soloSwordTarget(1, 'normal', 1)).toBe(false);
    expect(soloSwordTarget(1, 'boss', 2)).toBe(false);
    expect(swordReturnReady(1000, 1249)).toBe(false); expect(swordReturnReady(1000, 1250)).toBe(true);
  });
  it('剑墙并排、每第三波天河剑幕，包含分光后仍最多九道', () => {
    expect(swordVolleyPlan(6, 3, false)).toEqual({ count: 6, curtain: false });
    expect(swordVolleyPlan(6, 2, true)).toEqual({ count: 6, curtain: false });
    expect(swordVolleyPlan(6, 3, true)).toEqual({ count: 9, curtain: true });
    expect(swordVolleyPlan(100, 3, true).count).toBe(9);
    expect(parallelOffsets(4, 18)).toEqual([-27, -9, 9, 27]);
  });
  it('多弹丸、弹射、归宗共用一份每目标每波两次预算', () => {
    const budget = { limit: LIMITS.maxSwordVolleyHits, hits: new Map<number, number>() };
    expect(admitVolleyHit(budget, 1)).toBe(true); expect(admitVolleyHit(budget, 1)).toBe(true);
    expect(admitVolleyHit(budget, 1)).toBe(false); expect(admitVolleyHit(budget, 2)).toBe(true);
  });
  for (const [name, cap] of [['剑影', LIMITS.maxSwordShadows], ['裂隙', LIMITS.maxSwordRifts]] as const) {
    it(`${name}最多五个，超额替换最旧，不修改原集合`, () => {
      let entries: number[] = [];
      const removed: number[] = [];
      for (let i = 0; i < 12; i++) {
        const previous = [...entries];
        const next = appendSwordEntity(entries, i, cap);
        expect(entries).toEqual(previous);
        entries = next.entries; if (next.removed !== undefined) removed.push(next.removed);
        expect(entries.length).toBeLessThanOrEqual(5);
      }
      expect(entries).toEqual([7, 8, 9, 10, 11]); expect(removed).toEqual([0, 1, 2, 3, 4, 5, 6]);
    });
  }
  it('剑魄三柄/五柄，命中计数只保留一个八次/六次阈值，不积累补发债务', () => {
    expect(swordSoulCount(false)).toBe(3); expect(swordSoulCount(true)).toBe(5); expect(swordSoulCount(true, 100)).toBe(5);
    let normal = 0, nascent = 0;
    for (let i = 0; i < 100; i++) { normal = chargeSwordSouls(normal, false); nascent = chargeSwordSouls(nascent, true); }
    expect(normal).toBe(8); expect(nascent).toBe(6);
  });
  for (const [name, ms] of [['十字剑芒', BRANCH_PARAMS.sword_execute_nascent.intervalMs], ['剑魄贯穿', BRANCH_PARAMS.sword_follow.intervalMs]] as const) {
    it(`${name}全局间隔不被多目标绕过`, () => {
      const cd = { readyAtMs: 0 };
      expect(passCooldown(cd, 1000, ms)).toBe(true);
      expect(passCooldown(cd, 1000 + (name === '十字剑芒' ? 299 : 799), ms)).toBe(false);
      expect(passCooldown(cd, 1000 + (name === '十字剑芒' ? 300 : 800), ms)).toBe(true);
    });
  }
});
