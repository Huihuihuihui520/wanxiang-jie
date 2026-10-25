import { describe, expect, it } from 'vitest';
import { BAIDU_GUARD, DUANCHANG_CURSE, FUGU_POISON_SWAMP, FUSHI_PLAGUE, JINCAN_GU, TECHNIQUES_V4 } from '../../src/data/techniques';
import { ATTRIBUTE_CARDS } from '../../src/data/run';
import { TREASURES_BY_ID } from '../../src/data/treasures';
import { SPIRITS_BY_ID } from '../../src/data/spirits';
import { PLAYER_BASE, STAT_CAPS } from '../../src/data/player';
import { createBuild } from '../../src/systems/build';
import { effectiveAttack } from '../../src/systems/attackParams';
import { applyDebuff, createDebuffs, damageTakenMultiplier, poisonDamageMultiplier, resetDebuffs, tickDebuffs } from '../../src/systems/debuffs';
import { applyPoison, createPoison, POISON_V4, resetPoisonState } from '../../src/systems/poison';
import { guTarget, guTicks, nextPlagueDepth, plagueSpreadStacks, poisonBurstBase, poisonDamageOverTime, poisonGuardBonuses } from '../../src/systems/poisonAux';
import { computeStatsV4 } from '../../src/systems/stats';
import { consumeBudget, createBudget } from '../../src/systems/rateLimit';

describe('毒修功法目录', () => {
  it('四部新功法进入正式总表，五层咒术、蛊虫参数与目录一致', () => {
    for (const def of [DUANCHANG_CURSE, JINCAN_GU, FUSHI_PLAGUE, BAIDU_GUARD]) {
      expect(TECHNIQUES_V4[def.id]).toBe(def);
      expect(def.levels).toHaveLength(5); expect(def.school).toBe('poison'); expect(def.role).toBe('aux');
    }
    expect(DUANCHANG_CURSE.tags).toEqual(['area']);
    expect(DUANCHANG_CURSE.source).toBe('trigger');
    for (const [i, l] of DUANCHANG_CURSE.levels.entries()) {
      expect(l.attack).toMatchObject({ kind: 'pulse', damage: 0, cooldownMs: [3000, 2800, 2600, 2400, 2200][i], radius: [180, 195, 210, 225, 250][i] });
      expect(l.poisonBurst).toEqual({ multiplier: [1, 1.2, 1.4, 1.65, 2][i], threshold: 10, bonusMul: 1.5, maxTargets: 50 });
      expect(l.poison).toBeUndefined(); expect(l.debuff).toBeUndefined();
    }
    for (const [i, l] of JINCAN_GU.levels.entries()) {
      expect(l.attack).toMatchObject({ kind: 'projectile', damage: [10, 15, 21, 28, 38][i], cooldownMs: [3500, 3300, 3100, 2900, 2700][i],
        count: [1, 1, 2, 2, 3][i], gu: { attachedMs: 3000, biteIntervalMs: 500, burstDamage: [30, 45, 60, 80, 110][i],
          burstRadius: 65, maxActive: 3, maxAttached: 2 } });
      expect(l.poison).toEqual({ stacks: 2 });
    }
  });

  it('尸爆、传染、毒水及百毒五层参数与目录及用户确认一致', () => {
    for (const [i, l] of FUSHI_PLAGUE.levels.entries()) {
      expect(l.plague).toEqual({ damage: [8, 12, 17, 23, 32][i], perStack: [1.5, 2, 2.5, 3, 4][i],
        spreadRatio: [0.5, 0.5, 0.6, 0.75, 1][i], radius: 80, waterRadius: 55, waterLifetimeMs: 2000, waterTickMs: 500, maxWater: 20 });
      expect(l.poison?.stacks).toBe(1);
    }
    for (const [i, l] of BAIDU_GUARD.levels.entries()) expect(l.poisonGuard).toEqual({ radius: 180, maxCount: 15,
      reductionPerEnemy: [0.012, 0.015, 0.018, 0.021, 0.025][i], maxSpeedPct: [0.10, 0.12, 0.15, 0.18, 0.22][i],
      heal: [1, 1.5, 2, 2.5, 3][i], healThreshold: 10, healIntervalMs: 1000 });
    expect(FUGU_POISON_SWAMP.levels.map((l) => l.debuff?.poisonVulnPct)).toEqual([0.12, 0.18, 0.24, 0.32, 0.4]);
    for (const l of FUGU_POISON_SWAMP.levels) expect(l.attack).toMatchObject({ kind: 'zone', maxActive: 3, maxTargets: 35 });
  });
});

describe('断肠蚀心咒', () => {
  it('只结算已有每秒毒伤；九层无额外奖励，十层起1.5倍，毒层快照完全不变', () => {
    const state = { stacks: 9, ms: 1000, sources: 3 }, before = { ...state };
    expect(poisonBurstBase(state, 2, DUANCHANG_CURSE.levels[0].poisonBurst!)).toBe(18);
    expect(state).toEqual(before);
    state.stacks = 10;
    expect(poisonBurstBase(state, 2, DUANCHANG_CURSE.levels[0].poisonBurst!)).toBe(30);
    state.stacks = 20;
    expect(poisonBurstBase(state, 4.6, DUANCHANG_CURSE.levels[4].poisonBurst!)).toBeCloseTo(276);
    expect(state).toEqual({ stacks: 20, ms: 1000, sources: 3 });
  });

  it('未染毒或毒已结束时为零；阵图转换保留额外结算机制并只乘一次30%倍率', () => {
    expect(poisonBurstBase(createPoison(), 2, DUANCHANG_CURSE.levels[0].poisonBurst!)).toBe(0);
    expect(poisonBurstBase({ stacks: 10, ms: 0, sources: 1 }, 2, DUANCHANG_CURSE.levels[0].poisonBurst!)).toBe(0);
    const result = effectiveAttack(DUANCHANG_CURSE, 1, { nascent: false, spirits: [SPIRITS_BY_ID.zhentu] })!;
    expect(result.params.kind).toBe('zone'); expect(result.extras.poisonBurstMul).toBe(0.3);
  });
});

describe('毒伤易伤', () => {
  it('同类取最大，等强延时，弱效果不叠加，不增幅直接伤害；到期与复用重置', () => {
    const state = createDebuffs();
    applyDebuff(state, { poisonVulnPct: 0.4, poisonVulnMs: 500 }, 'normal');
    applyDebuff(state, { poisonVulnPct: 0.12, poisonVulnMs: 2000 }, 'normal');
    expect(poisonDamageMultiplier(state)).toBe(1.4);
    expect(damageTakenMultiplier(state)).toBe(1);
    expect(state.poisonVulnMs).toBe(500);
    applyDebuff(state, { poisonVulnPct: 0.4, poisonVulnMs: 1000 }, 'normal');
    expect(state.poisonVulnMs).toBe(1000);
    tickDebuffs(state, 1000); expect(poisonDamageMultiplier(state)).toBe(1);
    resetDebuffs(state); expect(state.poisonVulnPct).toBe(0);
  });

  it('长帧按到期边界精确积分，毒结束后不再计伤，输入不变', () => {
    const state = createDebuffs();
    applyDebuff(state, { vulnPct: 0.2, vulnMs: 250, poisonVulnPct: 0.4, poisonVulnMs: 500 }, 'normal');
    const poison = { stacks: 20, ms: 4000, sources: 1 };
    expect(poisonDamageOverTime(poison, 1000, 2, state)).toBeCloseTo(50.8);
    expect(poisonDamageOverTime({ ...poison, ms: 200 }, 1000, 2, state)).toBeCloseTo(13.44);
    expect(poison.ms).toBe(4000); expect(state.poisonVulnMs).toBe(500);
  });
});

describe('尸爆与传染', () => {
  it('只允许深度1、2；其他触发伤害不能开启或延长尸爆链', () => {
    expect(nextPlagueDepth(false, null, 2)).toBe(1);
    expect(nextPlagueDepth(true, 1, 2)).toBe(2);
    expect(nextPlagueDepth(true, 2, 2)).toBeNull();
    expect(nextPlagueDepth(true, null, 2)).toBeNull();
    expect(plagueSpreadStacks(5, 0.5)).toBe(2); expect(plagueSpreadStacks(1, 0.5)).toBe(0);
    expect(plagueSpreadStacks(20, 1)).toBe(20);
  });

  it('传染保留有界谱系，普通功法重新上毒开始独立来源；仍不超过20层', () => {
    const state = createPoison();
    applyPoison(state, 20, 1, POISON_V4, 0, 1);
    applyPoison(state, 10, 1, POISON_V4, 0, 2);
    expect(state.stacks).toBe(20); expect(state.plagueDepth).toBe(1);
    applyPoison(state, 1, 2, POISON_V4);
    expect(state.plagueDepth).toBeUndefined();
    resetPoisonState(state); expect(state).toEqual(createPoison());
  });

  it('多个传染消费者共用40次预算，尸爆共用10次预算，到一秒边界再恢复', () => {
    const spread = createBudget(), corpse = createBudget();
    for (let i = 0; i < 40; i++) expect(consumeBudget(spread, 1000, 40)).toBe(true);
    expect(consumeBudget(spread, 1999, 40)).toBe(false);
    expect(consumeBudget(spread, 2000, 40)).toBe(true);
    for (let i = 0; i < 10; i++) expect(consumeBudget(corpse, 1000, 10)).toBe(true);
    expect(consumeBudget(corpse, 1999, 10)).toBe(false);
    expect(consumeBudget(corpse, 2000, 10)).toBe(true);
  });
});

describe('百毒护体', () => {
  it('人数最多15名，移速按人数/15增长；重新计算不会在上一帧结果上堆叠', () => {
    const p = BAIDU_GUARD.levels[4].poisonGuard!;
    expect(poisonGuardBonuses(p, 99)).toEqual({ reduction: 0.375, speedPct: 0.22 });
    expect(poisonGuardBonuses(p, 3)).toEqual({ reduction: 0.07500000000000001, speedPct: 0.044000000000000004 });
    const b = createBuild('poison', 'wanzhang_poison_art', 'qingmu_gourd');
    const build = { ...b, techniques: [{ id: 'baidu_guard', level: 5 }, { id: 'jinzhong_shield', level: 5 }] };
    const cat = { techniques: TECHNIQUES_V4, treasures: TREASURES_BY_ID, attributes: ATTRIBUTE_CARDS };
    const stats = () => computeStatsV4(PLAYER_BASE, build, cat, STAT_CAPS, 1, 15);
    expect(stats().damageReduction).toBeCloseTo(0.5);
    expect(stats().moveSpeed).toBeCloseTo(260 * 1.22);
    expect(stats()).toEqual(stats());
    expect(computeStatsV4(PLAYER_BASE, build, cat, STAT_CAPS, 1, 0).moveSpeed).toBe(260);
    const extra = { ...BAIDU_GUARD, id: 'extra_guard', levels: [{ stats: { damageReductionPct: 0.99 } }] };
    expect(computeStatsV4(PLAYER_BASE, { ...build, techniques: [...build.techniques, { id: extra.id, level: 1 }] },
      { ...cat, techniques: { ...cat.techniques, extra_guard: extra } }, STAT_CAPS, 1, 15).damageReduction).toBe(0.6);
  });
});

describe('金蚕蛊影', () => {
  const candidates = [
    { id: 1, generation: 1, x: 20, y: 0, rank: 'normal' as const, stacks: 20, attached: 0 },
    { id: 2, generation: 1, x: 100, y: 0, rank: 'elite' as const, stacks: 2, attached: 0 },
    { id: 3, generation: 1, x: 200, y: 0, rank: 'boss' as const, stacks: 8, attached: 2 },
  ];
  it('优先强敌中毒层最高的，附着已满的目标排除；没有强敌时再选普通敌人', () => {
    expect(guTarget(candidates, 0, 0, 600, 2)?.id).toBe(2);
    expect(guTarget(candidates, 0, 0, 30, 2)?.id).toBe(1);
    expect(guTarget(candidates.map((e) => ({ ...e, attached: 2 })), 0, 0, 600, 2)).toBeNull();
    expect(guTarget([{ ...candidates[1], x: 600 }], 0, 0, 600, 2)?.id).toBe(2);
  });

  it('三秒六跳、首次半秒、超大dt仍只有六跳，输入的附着年龄不突变', () => {
    expect(guTicks(0, 499, 3000, 500)).toEqual({ ageMs: 499, ticks: 0, ended: false });
    expect(guTicks(499, 1, 3000, 500)).toEqual({ ageMs: 500, ticks: 1, ended: false });
    expect(guTicks(0, 100000, 3000, 500)).toEqual({ ageMs: 3000, ticks: 6, ended: true });
    expect(guTicks(2500, 500, 3000, 500)).toEqual({ ageMs: 3000, ticks: 1, ended: true });
  });

  it('分光同时缩放噬咬与爆开伤害，但保留三只与每目标两只的硬上限', () => {
    const split = Object.values(SPIRITS_BY_ID).find((s) => s.rule.kind === 'split')!;
    const result = effectiveAttack(JINCAN_GU, 5, { nascent: false, spirits: [split] })!;
    expect(result.params).toMatchObject({ kind: 'projectile', count: 5, damage: 38 * 0.75,
      gu: { burstDamage: 110 * 0.75, maxActive: 3, maxAttached: 2 } });
  });
});
