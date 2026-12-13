import { describe, expect, it } from 'vitest';
import { resolveHeal, resolveIncomingDamage } from '../../src/systems/combat';
import {
  applyBurn,
  applyFreeze,
  applyRoot,
  applySlow,
  applyVuln,
  createEnemyStatus,
  stepEnemyStatus,
} from '../../src/systems/enemyStatus';
import { calcWaveInterest, computeXinfaModifiers } from '../../src/systems/xinfa';

describe('心法加成、护盾回血与敌人异常状态', () => {
  it('正确计算六类心法组合加成、条件禁术与波末生息封顶', () => {
    const mods = computeXinfaModifiers(
      {
        xf_sharp_metal: 2,
        xf_clear_mind: 6,
        xf_blood_burn: 1,
        xf_lone_peak: 1,
        xf_compound_orb: 1,
      },
      3,
      0.8,
    );
    expect(mods.metalClearMul).toBeCloseTo(1.9);
    expect(mods.dodgeChance).toBe(0.5);
    expect(mods.maxHpMul).toBe(0.8);
    expect(mods.globalDamageMul).toBeCloseTo(1.95);
    expect(calcWaveInterest(200, mods)).toBe(25);
  });

  it('护盾优先抵扣伤害并在破盾时上报；溢出治疗可按需转护盾', () => {
    const dmg = resolveIncomingDamage(100, 15, 22, 2, 0, 0.9, 0.1);
    expect(dmg).toEqual({ dodged: false, hp: 95, shield: 0, shieldBroken: true, hpLost: 5 });

    const dodged = resolveIncomingDamage(100, 15, 50, 0, 0, 0.05, 0.1);
    expect(dodged.dodged).toBe(true);
    expect(dodged.hp).toBe(100);

    const heal = resolveHeal(96, 100, 10, 80, 12, true);
    expect(heal).toEqual({ hp: 100, shield: 18, healed: 4, shieldAdded: 8 });
  });

  it('异常状态按周期结算灼烧、减速、定身、冰冻与易伤', () => {
    const s = createEnemyStatus();
    applySlow(s, 0.5, 1000);
    applyBurn(s, 10, 2000);
    applyVuln(s, 1000);
    const t1 = stepEnemyStatus(s, 500);
    expect(t1.burnDamage).toBe(5);
    expect(t1.moveScale).toBe(0.5);
    expect(t1.damageTakenMul).toBe(1.3);

    applyRoot(s, 400);
    applyFreeze(s, 600);
    const t2 = stepEnemyStatus(s, 100);
    expect(t2.isImmobilized).toBe(true);
    expect(t2.moveScale).toBe(0);
  });
});
