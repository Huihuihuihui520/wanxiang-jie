import { describe, expect, it } from 'vitest';
import { effectiveAttack } from '../../src/systems/attackParams';
import * as F from './fixtures';

describe('v4 攻击参数', () => {
  it('辅助功法没有攻击参数', () => {
    expect(effectiveAttack(F.SWORD_PASSIVE, 1, { nascent: false, spirits: [] })).toBeNull();
  });

  it('斩首：核心冷却 +50%，普通敌人斩杀线 25%，不加伤害；只作用于核心功法', () => {
    const core = effectiveAttack(F.SWORD_CORE, 1, { branch: 'sword_execute', nascent: false, spirits: [] })!;
    expect(core.params).toMatchObject({ kind: 'projectile', damage: 10, cooldownMs: 1500 });
    expect(core.extras.executePct).toBe(0.25);
    const aux = effectiveAttack(F.SWORD_AUX1, 1, { branch: 'sword_execute', nascent: false, spirits: [] })!;
    expect(aux.params).toMatchObject({ cooldownMs: 1000 });
    expect(aux.extras.executePct).toBe(0);
  });

  it('连锁分支与连珠器灵的弹射次数相加；连珠把可命中数改为 1，倍率取较低者', () => {
    const r = effectiveAttack(F.SWORD_CORE, 1, { branch: 'sword_chain', nascent: false, spirits: [F.SP_BOUNCE] })!;
    expect(r.extras).toMatchObject({ bounces: 3, bounceDamageMul: 0.75, bounceRange: 180 });
    expect(r.params).toMatchObject({ kind: 'projectile', pierce: 0 });
    const nascent = effectiveAttack(F.SWORD_CORE, 1, { branch: 'sword_chain', nascent: true, spirits: [] })!;
    expect(nascent.extras.bounces).toBe(4);
  });

  it('逆鳞：冷却 +20% 并带受伤重放间隔；归宗：回程伤害倍率', () => {
    const r = effectiveAttack(F.SWORD_CORE, 1, { nascent: false, spirits: [F.SP_COUNTER, F.SP_RETURN] })!;
    expect(r.params).toMatchObject({ cooldownMs: 1200 });
    expect(r.extras).toMatchObject({ counterIntervalMs: 1000, returnDamageMul: 0.6 });
  });

  it('分光作用于挥击：左右各挥一次，单次伤害降低', () => {
    const r = effectiveAttack(F.BODY_AUX1, 1, { nascent: false, spirits: [{ ...F.SP_SPLIT, compat: ['area'] }] })!;
    expect(r.params).toMatchObject({ kind: 'sweep', damage: 10 });
    expect(r.extras.doubleSwing).toBe(true);
  });

  it('周天把飞行物改为环绕，之后的分光作用在环绕上', () => {
    const r = effectiveAttack(F.SWORD_CORE, 1, { nascent: false, spirits: [F.SP_SPLIT, F.SP_ORBIT] })!;
    expect(r.params).toMatchObject({ kind: 'orbit', count: 3, damage: 5, radius: 80 });
    expect(r.tags).toEqual(['orbit']);
  });

  it('阵图把攻击改为持续区域，区域放在最近的敌人处', () => {
    const r = effectiveAttack(F.BODY_AUX1, 1, { nascent: false, spirits: [F.SP_ZONE] })!;
    expect(r.params).toMatchObject({ kind: 'zone', damage: 10, cooldownMs: 1000, radius: 60, placement: 'nearestEnemy' });
  });

  it('不兼容的器灵不生效', () => {
    const r = effectiveAttack(F.BODY_AUX1, 1, { nascent: false, spirits: [F.SP_SPLIT, F.SP_BOUNCE] })!;
    expect(r.params).toMatchObject({ kind: 'sweep', damage: 20 });
    expect(r.extras.bounces).toBe(0);
  });

  it('巨阙扩大范围并延长冷却', () => {
    const r = effectiveAttack(F.BODY_AUX1, 1, { nascent: false, spirits: [F.SP_ENLARGE] })!;
    expect(r.params).toMatchObject({ kind: 'sweep', range: 200, cooldownMs: 1500 });
  });

  it('联动功法（重钧破阵剑）：改变剑修飞行物射程、判定宽度并复制 wave 对象，设置 extraHpDamagePct', () => {
    const waveAttack = {
      kind: 'projectile' as const,
      damage: 10,
      cooldownMs: 1000,
      count: 1,
      pierce: 0,
      speed: 300,
      range: 200,
      spreadRad: 0,
      wave: { width: 40, burstDamage: 20, burstRadius: 50, maxActive: 3 },
    };
    const waveProj = {
      ...F.SWORD_CORE,
      levels: [{ attack: waveAttack }],
    };
    const r = effectiveAttack(waveProj, 1, {
      nascent: false,
      spirits: [],
      link: { chongjun: { rangeMul: 0.7, widthMul: 2, hpRatio: 0.06 } },
    })!;
    expect(r.params).toMatchObject({ range: 140, hitRadius: 20, scaleY: 2 });
    expect(r.extras.extraHpDamagePct).toBe(0.06);
    expect('wave' in r.params && (r.params as { wave?: { width: number } }).wave?.width).toBe(80);
    // 验证原功法数据的 wave 未被就地修改
    expect(waveAttack.wave.width).toBe(40);
  });

  it('联动功法（重钧破阵剑）：主要形态把飞行物转成环绕或阵图后不生效', () => {
    const link = { chongjun: { rangeMul: 0.7, widthMul: 2, hpRatio: 0.06 } };
    for (const form of [F.SP_ORBIT, F.SP_ZONE]) {
      const r = effectiveAttack(F.SWORD_CORE, 1, { nascent: false, spirits: [form], link })!;
      expect(r.params.kind).not.toBe('projectile');
      expect(r.extras.extraHpDamagePct).toBe(0);
    }
  });
});
