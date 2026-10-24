import { describe, expect, it } from 'vitest';
import { BUMIE_BODY, JINZHONG_SHIELD, LIEDI_GALE, ZHENYU_AWE } from '../../src/data/techniques/body';
import { TECHNIQUES_V4 } from '../../src/data/techniques';
import { PLAYER_BASE, STAT_CAPS } from '../../src/data/player';
import { TREASURES_BY_ID } from '../../src/data/treasures';
import { SPIRITS_BY_ID } from '../../src/data/spirits';
import { ATTRIBUTE_CARDS } from '../../src/data/run';
import { effectiveAttack } from '../../src/systems/attackParams';
import { auraDebuff, conditionalRegen, shieldBroken, stepShieldTimer, waveStep } from '../../src/systems/bodyAux';
import { createBuild } from '../../src/systems/build';
import { applyDebuff, contactMultiplier, createDebuffs, speedMultiplier } from '../../src/systems/debuffs';
import { onSegment } from '../../src/systems/geometry';
import { addShield, createRecoveryBudget, grantRecovery } from '../../src/systems/recovery';
import { computeStatsV4 } from '../../src/systems/stats';

describe('体修辅助功法目录', () => {
  it('四部功法进入正式总表，金钟罩与不灭战躯五层数值符合目录', () => {
    for (const def of [JINZHONG_SHIELD, LIEDI_GALE, BUMIE_BODY, ZHENYU_AWE]) {
      expect(TECHNIQUES_V4[def.id]).toBe(def);
      expect(def.school).toBe('body'); expect(def.role).toBe('aux'); expect(def.levels).toHaveLength(5);
    }
    expect(JINZHONG_SHIELD.tags).toEqual(['shield', 'passive']);
    expect(JINZHONG_SHIELD.levels.map((l) => l.stats?.damageReductionPct)).toEqual([0.08, 0.11, 0.14, 0.17, 0.2]);
    expect(JINZHONG_SHIELD.levels.map((l) => l.timedShield?.amount)).toEqual([15, 22, 30, 40, 55]);
    expect(JINZHONG_SHIELD.levels.map((l) => l.timedShield?.intervalMs)).toEqual([7000, 6500, 6000, 5500, 5000]);
    expect(JINZHONG_SHIELD.levels.map((l) => l.timedShield?.breakDamage)).toEqual([20, 30, 42, 56, 75]);
    for (const l of JINZHONG_SHIELD.levels) expect(l.timedShield).toMatchObject({ breakRadius: 120, maxTargets: 30 });
    expect(BUMIE_BODY.levels.map((l) => l.stats?.maxHp)).toEqual([25, 50, 80, 115, 160]);
    expect(BUMIE_BODY.levels.map((l) => l.stats?.regenPerSec)).toEqual([1, 1.5, 2.2, 3, 4]);
    for (const l of BUMIE_BODY.levels) expect(l.lowHpRegen).toEqual({ threshold: 0.4, multiplier: 2 });
  });

  it('裂地沿途、炸裂、冷却、宽度、射程与三道上限符合目录', () => {
    expect(LIEDI_GALE.tags).toEqual(['missile']);
    expect(LIEDI_GALE.source).toBe('direct');
    for (const [i, l] of LIEDI_GALE.levels.entries()) {
      expect(l.attack).toMatchObject({ kind: 'projectile', damage: [11, 16, 22, 30, 40][i],
        cooldownMs: [3000, 2800, 2600, 2400, 2200][i], range: 260, count: 1,
        wave: { width: 70, burstDamage: [15, 22, 30, 40, 55][i], burstRadius: 75, maxActive: 3 } });
    }
  });

  it('镇狱纯控制光环、五层减益与首领减速倍率符合 Issue 指定', () => {
    expect(ZHENYU_AWE.tags).toEqual(['aura']);
    for (const [i, l] of ZHENYU_AWE.levels.entries()) {
      expect(l.attack).toMatchObject({ kind: 'aura', damage: 0, radius: 160, bossSlowMul: 0.5, maxTargets: 30 });
      expect(l.debuff).toMatchObject({ slowPct: [0.12, 0.16, 0.2, 0.24, 0.28][i],
        contactCutPct: [0.08, 0.11, 0.14, 0.17, 0.2][i], vulnPct: [0.08, 0.12, 0.16, 0.2, 0.25][i] });
    }
  });
});

describe('金钟罩', () => {
  it('首次就绪，精确刷新间隔，长帧只申请一次，不能无限补发', () => {
    expect(stepShieldTimer(0, 16, 7000)).toEqual({ refresh: true, remainingMs: 7000 });
    expect(stepShieldTimer(7000, 6999, 7000)).toEqual({ refresh: false, remainingMs: 1 });
    expect(stepShieldTimer(1, 1, 7000)).toEqual({ refresh: true, remainingMs: 7000 });
    expect(stepShieldTimer(1, 1000000, 7000)).toEqual({ refresh: true, remainingMs: 7000 });
    expect(shieldBroken(15, 0)).toBe(true);
    expect(shieldBroken(15, 1)).toBe(false);
    expect(shieldBroken(0, 0)).toBe(false);
  });

  it('减伤按乘法合并并封顶，护盾与其他来源共用气血25%上限', () => {
    const b = createBuild('body', 'bengshan_fist', 'iron_gauntlet');
    const stats = computeStatsV4(PLAYER_BASE, { ...b, techniques: [{ id: 'jinzhong_shield', level: 1 }] },
      { techniques: TECHNIQUES_V4, treasures: TREASURES_BY_ID, attributes: ATTRIBUTE_CARDS }, STAT_CAPS);
    expect(stats.damageReduction).toBeCloseTo(1 - 0.97 * 0.92);
    const extra = { ...JINZHONG_SHIELD, id: 'extra', levels: [{ stats: { damageReductionPct: 0.99 } }] };
    const capped = computeStatsV4(PLAYER_BASE, { ...b, techniques: [{ id: 'jinzhong_shield', level: 5 }, { id: 'extra', level: 1 }] },
      { techniques: { ...TECHNIQUES_V4, extra }, treasures: TREASURES_BY_ID, attributes: ATTRIBUTE_CARDS }, STAT_CAPS);
    expect(capped.damageReduction).toBe(0.6);
    expect(addShield(25, 55, 120)).toBe(30);
  });
});

describe('不灭战躯', () => {
  it('仅低于40%时翻倍自身回复，恰好40%和死亡均不获得额外回复', () => {
    expect(conditionalRegen(5, 4, 39.999, 100, 0.4, 2)).toBe(9);
    expect(conditionalRegen(5, 4, 40, 100, 0.4, 2)).toBe(5);
    expect(conditionalRegen(5, 4, 0, 100, 0.4, 2)).toBe(5);
    const budget = createRecoveryBudget();
    expect(grantRecovery(budget, conditionalRegen(5, 4, 1, 100, 0.4, 2), 1000, 100)).toBe(4);
    expect(grantRecovery(budget, 10, 1000, 100)).toBe(0);
  });
});

describe('镇狱威压', () => {
  it('首领只减半减速；同类减益取最大值且仍走全局上限', () => {
    const d = ZHENYU_AWE.levels[4].debuff!;
    expect(auraDebuff(d, 'normal', 0.5)).toBe(d);
    const boss = auraDebuff(d, 'boss', 0.5);
    expect(boss).toMatchObject({ slowPct: 0.14, contactCutPct: 0.2, vulnPct: 0.25 });
    expect(d.slowPct).toBe(0.28);
    const state = createDebuffs();
    applyDebuff(state, boss, 'boss');
    expect(speedMultiplier(state, 'boss')).toBeCloseTo(0.86);
    applyDebuff(state, { slowPct: 0.9, slowMs: 1000, contactCutPct: 0.9, contactCutMs: 1000 }, 'boss');
    applyDebuff(state, boss, 'boss');
    expect(speedMultiplier(state, 'boss')).toBeCloseTo(0.7);
    expect(contactMultiplier(state)).toBe(0.5);
  });
});

describe('裂地罡风', () => {
  it('长帧精确停在260像素尽头，连续扫掠线段覆盖宽70且无穿透漏判', () => {
    expect(waveStep(250, 260, 180, 10)).toEqual({ distance: 10, ended: true });
    expect(waveStep(0, 260, 180, 0.5)).toEqual({ distance: 90, ended: false });
    expect(onSegment(0, 0, 260, 0, 35, 150, 35, 0)).toBe(true);
    expect(onSegment(0, 0, 260, 0, 35, 150, 35.01, 0)).toBe(false);
    expect(onSegment(0, 0, 260, 0, 35, 150, 53, 18)).toBe(true);
  });

  it('分光同时降低沿途与炸裂伤害，保留三道硬上限与连珠最终命中数', () => {
    const split = Object.values(SPIRITS_BY_ID).find((s) => s.rule.kind === 'split')!;
    const result = effectiveAttack(LIEDI_GALE, 1, { nascent: false, spirits: [split, SPIRITS_BY_ID.lianzhu] })!;
    expect(result.params).toMatchObject({ kind: 'projectile', count: 3, damage: 11 * 0.75,
      pierce: 0, wave: { burstDamage: 15 * 0.75, maxActive: 3 } });
    expect(result.extras.bounces).toBe(2);
  });
});
