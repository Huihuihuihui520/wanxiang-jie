import { describe, expect, it } from 'vitest';
import { effectiveAttack } from '../../../src/systems/v4/attackParams';
import * as F from './fixtures';

describe('v4 攻击参数', () => {
  it('辅助功法没有攻击参数', () => {
    expect(effectiveAttack(F.SWORD_PASSIVE, 1, { nascent: false, spirits: [] })).toBeNull();
  });

  it('斩首：核心冷却翻倍、伤害 ×2.5，斩杀线随元婴提高；只作用于核心功法', () => {
    const core = effectiveAttack(F.SWORD_CORE, 1, { branch: 'sword_execute', nascent: false, spirits: [] })!;
    expect(core.params.kind === 'projectile' && core.params.damage).toBe(25);
    expect(core.params.kind === 'projectile' && core.params.cooldownMs).toBe(2000);
    expect(core.extras.executePct).toBe(0.15);
    expect(effectiveAttack(F.SWORD_CORE, 1, { branch: 'sword_execute', nascent: true, spirits: [] })!.extras.executePct).toBe(0.25);
    const aux = effectiveAttack(F.SWORD_AUX1, 1, { branch: 'sword_execute', nascent: false, spirits: [] })!;
    expect(aux.params.kind === 'projectile' && aux.params.damage).toBe(10);
  });

  it('连锁分支与连珠器灵的弹射次数相加', () => {
    const r = effectiveAttack(F.SWORD_CORE, 1, { branch: 'sword_chain', nascent: false, spirits: [F.SP_BOUNCE] })!;
    expect(r.extras.bounces).toBe(3);
    expect(r.extras.bounceDamageMul).toBe(0.7);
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
});
