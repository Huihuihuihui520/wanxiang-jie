import { describe, expect, it } from 'vitest';
import { PLAYER_BASE, STAT_CAPS } from '../../src/data/player';
import { ATTRIBUTE_CARDS } from '../../src/data/run';
import { TECHNIQUES_V4 } from '../../src/data/techniques';
import { TREASURES_BY_ID } from '../../src/data/treasures';
import { createBuild } from '../../src/systems/build';
import { applyPoison, createPoison, POISON_V4, tickPoison } from '../../src/systems/poison';
import { computeStatsV4 } from '../../src/systems/stats';
import { boundedBurst, countedProc, highestPoisonTargets, missingHpBonus, scopedVulnerability } from '../../src/systems/treasureInnates';
import { LIMITS } from '../../src/config/limits';

const catalog = { techniques: TECHNIQUES_V4, treasures: TREASURES_BY_ID, attributes: ATTRIBUTE_CARDS };
describe('法宝本命属性', () => {
  for (const [id, ratio, flat, duration] of [
    ['iron_gauntlet', 1, 20, 0], ['pangu_seal', 1.3, 0, 0], ['qingmu_gourd', 1, 0, 1500],
  ] as const) {
    it(`${id}：主副槽均入账，换掉法宝后属性消失`, () => {
      const b = createBuild('sword', 'taibai_sword_art', 'qingfeng_sword');
      const base = computeStatsV4(PLAYER_BASE, b, catalog, STAT_CAPS);
      for (const treasures of [{ main: { id, spirits: [] } }, { main: b.treasures.main, sub: { id, spirits: [] } }]) {
        const stats = computeStatsV4(PLAYER_BASE, { ...b, treasures }, catalog, STAT_CAPS);
        expect(stats.maxHp).toBeCloseTo((base.maxHp + flat) * ratio);
        expect(stats.poisonDurationBonusMs).toBe(duration);
        expect(stats.contactDamageFlatReduction).toBe(id === 'iron_gauntlet' ? 1 : 0);
      }
      expect(computeStatsV4(PLAYER_BASE, b, catalog, STAT_CAPS)).toEqual(base);
    });
  }
});

describe('本命神通边界', () => {
  it('限定来源易伤与已有易伤取最大，不重复相乘', () => {
    expect(scopedVulnerability(120, 0.2, 0.12)).toBeCloseTo(120);
    expect(scopedVulnerability(120, 0.2, 0.25)).toBeCloseTo(125);
    expect(scopedVulnerability(100, 0, 0.12)).toBeCloseTo(112);
  });
  it('表现预算：超额保留最新四条，容量为一或零时仍有硬上限', () => {
    let records: number[] = [];
    for (let i = 0; i < 100; i++) records = boundedBurst(records, i, LIMITS.maxInnateBursts);
    expect(records).toEqual([96, 97, 98, 99]);
    expect(boundedBurst(records, 100, 1)).toEqual([100]);
    expect(boundedBurst(records, 100, 0)).toEqual([]);
  });
  it('战意：每完整损失 10% 提升 6%，最多 36%，满血与低于阈值没有奖励', () => {
    expect(missingHpBonus(100, 100)).toBe(0);
    expect(missingHpBonus(90.001, 100)).toBe(0);
    expect(missingHpBonus(90, 100)).toBeCloseTo(0.06);
    expect(missingHpBonus(40, 100)).toBeCloseTo(0.36);
    expect(missingHpBonus(0, 100)).toBeCloseTo(0.36);
  });
  for (const [threshold, cooldown] of [[12, 1500], [15, 2000]]) {
    it(`计数阈值 ${threshold}，冷却 ${cooldown}ms，冷却中不触发且最多留一轮`, () => {
      let count = 0;
      for (let i = 0; i < threshold - 1; i++) {
        const r = countedProc(count, threshold, 0, 0); count = r.count; expect(r.proc).toBe(false);
      }
      expect(countedProc(count, threshold, 0, 0)).toEqual({ count: 0, proc: true });
      for (let i = 0; i < 100; i++) count = countedProc(count, threshold, cooldown - 1, cooldown).count;
      expect(count).toBe(threshold);
      expect(countedProc(count, threshold, cooldown - 1, cooldown).proc).toBe(false);
      expect(countedProc(count, threshold, cooldown, cooldown)).toEqual({ count: 0, proc: true });
    });
  }
  it('万毒归源：250px 内毒层最高的 10 名，范围外高毒层敌人不挤占名额', () => {
    const enemies = Array.from({ length: 20 }, (_, id) => ({ id, x: id === 19 ? 251 : 250, y: 0, poison: { stacks: id } }));
    expect(highestPoisonTargets(enemies, { x: 0, y: 0 }, 250, 10).map(e => e.id))
      .toEqual([18, 17, 16, 15, 14, 13, 12, 11, 10, 9]);
    expect(enemies[0].id).toBe(0);
  });
  it('冥火引的可选保留参数：持续给毒伤、不消退，撤销后自然到期，默认行为不变', () => {
    const s = createPoison(); applyPoison(s, 5, 1, POISON_V4);
    expect(tickPoison(s, 5000, POISON_V4, true)).toBe(50);
    expect(s).toMatchObject({ stacks: 5, ms: 4000 });
    expect(tickPoison(s, 5000, POISON_V4)).toBe(40);
    expect(s).toEqual({ stacks: 0, ms: 0, sources: 0 });
  });
});
