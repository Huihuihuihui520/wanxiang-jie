import { describe, expect, it } from 'vitest';
import { computeStats } from '../../src/systems/playerStats';
import type { Loadout } from '../../src/systems/loadout';
import type { TechniqueDef } from '../../src/data/techniques/types';

const base = { maxHp: 100, moveSpeed: 200, pickupRadius: 100, critChance: 0.05, critMultiplier: 1.5 };
const caps = { cooldownReduction: 0.5, damageReduction: 0.6, critChance: 1 };
const techniques: Record<string, TechniqueDef> = {
  dmg: { id: 'dmg', name: '', school: 'general', desc: '', perLevel: { damagePct: 0.1, critChance: 0.05 } },
  cd: { id: 'cd', name: '', school: 'general', desc: '', perLevel: { cooldownPct: 0.2 } },
  tank: { id: 'tank', name: '', school: 'body', desc: '', perLevel: { maxHp: 20, damageReductionPct: 0.3, contactDps: 5 } },
  hpdmg: { id: 'hpdmg', name: '', school: 'body', desc: '', perLevel: { hpToDamagePct: 0.04, maxHp: 50 } },
};

function withTechniques(list: { id: string; level: number }[]): Loadout {
  return { artifacts: [], techniques: list, artifactSlots: 4, techniqueSlots: 4 };
}

describe('主角属性', () => {
  it('无功法时为初始属性', () => {
    const s = computeStats(base, withTechniques([]), techniques, caps);
    expect(s.maxHp).toBe(100);
    expect(s.damageMul).toBe(1);
    expect(s.cooldownMul).toBe(1);
    expect(s.critChance).toBeCloseTo(0.05);
    expect(s.damageTakenMul).toBe(1);
    expect(s.contactDps).toBe(0);
  });

  it('功法属性按层数线性叠加', () => {
    const s = computeStats(base, withTechniques([{ id: 'dmg', level: 3 }]), techniques, caps);
    expect(s.damageMul).toBeCloseTo(1.3);
    expect(s.critChance).toBeCloseTo(0.2);
  });

  it('冷却缩短与减伤有上限', () => {
    const s = computeStats(base, withTechniques([{ id: 'cd', level: 5 }, { id: 'tank', level: 5 }]), techniques, caps);
    expect(s.cooldownMul).toBeCloseTo(0.5);
    expect(s.damageTakenMul).toBeCloseTo(0.4);
    expect(s.maxHp).toBe(200);
    expect(s.contactDps).toBe(25);
  });

  it('未知功法 id 被忽略', () => {
    const s = computeStats(base, withTechniques([{ id: 'missing', level: 3 }]), techniques, caps);
    expect(s.damageMul).toBe(1);
  });

  it('气血转攻击：每 100 点气血上限按层数提高伤害', () => {
    // 2 层：气血上限 100 + 100 = 200，伤害 +0.08 × 2 = +16%
    const s = computeStats(base, withTechniques([{ id: 'hpdmg', level: 2 }]), techniques, caps);
    expect(s.maxHp).toBe(200);
    expect(s.damageMul).toBeCloseTo(1.16);
  });

  it('槽外 extra 与功法一起参与属性计算，保留配装和默认调用结果', () => {
    const loadout = withTechniques([{ id: 'hpdmg', level: 1 }]);
    const extra = [{ id: 'tank', level: 2 }, { id: 'missing', level: 1 }];
    const s = computeStats(base, loadout, techniques, caps, extra);
    expect(s.maxHp).toBe(190);
    expect(s.damageMul).toBeCloseTo(1.076);
    expect(s.contactDps).toBe(10);
    expect(s.damageTakenMul).toBeCloseTo(0.4);
    expect(loadout.techniques).toEqual([{ id: 'hpdmg', level: 1 }]);
    expect(extra).toHaveLength(2);
    expect(computeStats(base, loadout, techniques, caps).maxHp).toBe(150);
  });
});


it('移动冷却按层数加成，分裂比例有基础三成，无功法时为零', async () => {
  const { TECHNIQUES } = await import('../../src/data/techniques');
  const empty = computeStats(base, withTechniques([]), TECHNIQUES, caps);
  expect(empty.movingCooldownPct).toBe(0); expect(empty.splitDamagePct).toBe(0);
  for (const level of [1, 3, 5]) {
    const stats = computeStats(base, withTechniques([{ id: 'yujian_art', level }, { id: 'fenguang_art', level }]), TECHNIQUES, caps);
    expect(stats.movingCooldownPct).toBeCloseTo(0.08 * level);
    expect(stats.splitDamagePct).toBeCloseTo(0.3 + 0.1 * level);
    expect(stats.cooldownMul).toBe(1);
  }
  const body = computeStats(base, withTechniques([{ id: 'jiuzhuan_body_art', level: 5 }]), TECHNIQUES, caps);
  expect(body.maxHp).toBe(100); expect(body.damageTakenMul).toBeCloseTo(0.75);
});

it('丹药槽外属性重复叠加，穿透/首领伤害与先天词条同时生效', async () => {
  const { pillTechniques } = await import('../../src/systems/furnace');
  const defs = { ...techniques, ...pillTechniques() };
  const loadout = withTechniques([]);
  const extra = [{ id: 'taibai_pill', level: 2 }, { id: 'pozhang_pill', level: 2 },
    { id: 'xuanhuang_pill', level: 2 }, { id: 'peiyuan_pill', level: 2 }, { id: 'tank', level: 1 }];
  const stats = computeStats(base, loadout, defs, caps, extra);
  expect(stats.extraPierce).toBe(2); expect(stats.extraProjectiles).toBe(2);
  expect(stats.bossDamagePct).toBeCloseTo(0.8); expect(stats.maxHp).toBe(200);
  expect(stats.damageMul).toBeCloseTo(1.3); expect(stats.damageTakenMul).toBeCloseTo(0.5);
  expect(loadout.techniques).toEqual([]); expect(loadout.techniqueSlots).toBe(4);
  const plain = computeStats(base, loadout, defs, caps);
  expect(plain.extraPierce).toBe(0); expect(plain.bossDamagePct).toBe(0);
});
