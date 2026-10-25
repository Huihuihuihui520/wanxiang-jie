import { describe, expect, it } from 'vitest';
import { STAT_CAPS } from '../../src/data/player';
import { resolveHitV4 } from '../../src/systems/damage';
import { addBuff, applyBuffs, createBuffs, pruneBuffs } from '../../src/systems/timedBuffs';
import type { PlayerStatsV4 } from '../../src/systems/stats';

// 限时属性与暴击覆盖（为本命神通、金丹分支提供的接口）

const base = { moveSpeed: 200, damageReduction: 0.5, critChance: 0, critMultiplier: 1.5, schoolAmp: { sword: 0, body: 0, poison: 0 },
  directDamagePct: 0, poisonDpsPct: 0, levelDamageMul: 1 } as unknown as PlayerStatsV4;

describe('限时属性', () => {
  it('移速按加法叠加；减伤与常驻减伤按乘法合并，并受 60% 上限约束', () => {
    const s = createBuffs();
    addBuff(s, { id: 'a', durationMs: 1000, moveSpeedPct: 0.2 }, 0);
    addBuff(s, { id: 'b', durationMs: 1000, moveSpeedPct: 0.1, damageReductionPct: 0.5 }, 0);
    const out = applyBuffs(base, s, STAT_CAPS);
    expect(out.moveSpeed).toBeCloseTo(260);
    expect(out.damageReduction).toBe(STAT_CAPS.damageReduction);
    expect(applyBuffs({ ...base, damageReduction: 0.2 }, s, STAT_CAPS).damageReduction).toBeCloseTo(0.6);
    expect(applyBuffs({ ...base, damageReduction: 0 }, s, { damageReduction: 0.9 }).damageReduction).toBeCloseTo(0.5);
  });

  it('同一 id 再次施加只刷新持续时间；到期后移除，并报告有变化', () => {
    const s = createBuffs();
    addBuff(s, { id: 'a', durationMs: 1000, moveSpeedPct: 0.2 }, 0);
    addBuff(s, { id: 'a', durationMs: 1000, moveSpeedPct: 0.2 }, 500);
    expect(applyBuffs(base, s, STAT_CAPS).moveSpeed).toBeCloseTo(240);
    expect(pruneBuffs(s, 1400)).toBe(false);
    expect(pruneBuffs(s, 1500)).toBe(true);
    expect(applyBuffs(base, s, STAT_CAPS)).toBe(base);
  });
});

describe('暴击覆盖', () => {
  const hit = (source: 'direct' | 'poison', forceCrit: boolean) =>
    resolveHitV4({ base: 10, school: 'sword', source, main: 'sword', armorBroken: false, forceCrit }, base, () => 0.99);

  it('forceCrit 让直接伤害必定暴击；对毒伤无效', () => {
    expect(hit('direct', true)).toEqual({ damage: 15, crit: true });
    expect(hit('direct', false).crit).toBe(false);
    expect(hit('poison', true).crit).toBe(false);
  });
});
