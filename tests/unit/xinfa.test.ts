import { describe, expect, it } from 'vitest';
import { calcShieldCannonBonus, resolveAnnihilationPair, resolveIncomingDamage, resolveWaveHeal } from '../../src/systems/combat';
import { applyArmorBreak, applyBurn, applySeed, applyWallStun, createEnemyStatus, stepEnemyStatus, tickEarthPoise } from '../../src/systems/enemyStatus';
import { computePlayerStats, createPillCounts } from '../../src/systems/stats';
import { computeXinfaModifiers } from '../../src/systems/xinfa';

describe('v2.0 32 本心法机制、五行状态机、B02 灵盾化炮与 60% 治疗软上限', () => {
  it('虚室生白 P05、截盾化威 P26 与 P17 互斥、P29 移速+80%上限正常', () => {
    const modsLowEquip = computeXinfaModifiers({ P05: 1 }, 2, 3, 1);
    expect(modsLowEquip.emptySlotProjBonus).toBe(0);

    const modsEmpty = computeXinfaModifiers({ P05: 1 }, 3, 2, 1);
    expect(modsEmpty.emptySlotProjBonus).toBe(2);
    expect(modsEmpty.emptySlotIntervalMs).toBe(200);

    const mutex = computeXinfaModifiers({ P17: 1, P26: 1 }, 3, 2, 1, false, false, false, 40);
    expect(mutex.shieldZeroed).toBe(true);
    expect(mutex.shieldCannonOn).toBe(false);
    expect(mutex.waveConvertedShieldDmgBonus).toBeCloseTo(0.6);

    const pills = createPillCounts();
    pills.agility = 10;
    const stats = computePlayerStats(pills, computeXinfaModifiers({ P29: 2 }, 3, 2, 1, false, false, true, 0));
    expect(stats.moveSpeed).toBeCloseTo(235 * 1.8);
    expect(stats.shieldCap).toBe(50);
  });

  it('五行异常状态机：金裂甲限5层、木3籽爆破、火燃烧、A06 3击破韧与1500ms撞壁免疫', () => {
    const s = createEnemyStatus();
    for (let i = 0; i < 8; i++) applyArmorBreak(s, 1, 4000);
    expect(s.armorBreakStacks).toBe(5);

    expect(applySeed(s)).toBe(false);
    expect(applySeed(s)).toBe(false);
    expect(applySeed(s)).toBe(true);

    applyBurn(s, 2, 1600);
    const tick = stepEnemyStatus(s, 1000);
    expect(tick.burnTickCount).toBe(2);

    expect(tickEarthPoise(s)).toBe(false);
    expect(tickEarthPoise(s)).toBe(false);
    expect(tickEarthPoise(s)).toBe(true);

    expect(applyWallStun(s, 500, 1500)).toBe(true);
    expect(applyWallStun(s, 500, 1500)).toBe(false);
  });

  it('单波治疗 60% 软上限衰减为 25%，B02 灵盾化炮均摊多发投射物，护盾破碎返回 shieldBroken', () => {
    const first = resolveWaveHeal(50, 100, 60, 0, 0.6);
    expect(first.healed).toBe(50);
    expect(first.overflowCredit).toBe(5);

    const capped = resolveWaveHeal(80, 100, 20, 60, 0.6);
    expect(capped.healed).toBe(5);

    const cannon = calcShieldCannonBonus(30, 5);
    expect(cannon.spent).toBe(6);
    expect(cannon.perProjFlatDmg).toBe(Math.round((6 * 3.5) / 5));

    const broken = resolveIncomingDamage(100, 10, 18);
    expect(broken.shieldBroken).toBe(true);
    expect(broken.shield).toBe(0);
    expect(broken.hp).toBe(92);

    expect(resolveAnnihilationPair('water', 'fire')).toBe('water_fire');
    expect(resolveAnnihilationPair('earth', 'water')).toBe('earth_water');
  });
});
