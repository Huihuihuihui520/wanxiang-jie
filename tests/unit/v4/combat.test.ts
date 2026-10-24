import { describe, expect, it } from 'vitest';
import { learnTechnique, chooseSecond, createBuild, pickAttribute, setRealm } from '../../../src/systems/v4/build';
import { attackBase, resolveHitV4 } from '../../../src/systems/v4/damage';
import {
  applyPoison, clearPoison, createPoison, detonatePoison, poisonSourceCount, tickPoison, type PoisonParamsV4,
} from '../../../src/systems/v4/poison';
import {
  clearTargetGates, consumeBudget, createBudget, createTargetGates, passCooldown, passTargetGate,
} from '../../../src/systems/v4/rateLimit';
import { computeStatsV4 } from '../../../src/systems/v4/stats';
import * as F from './fixtures';

const BASE = { maxHp: 100, moveSpeed: 260, critChance: 0, critMultiplier: 2 };
const CAPS = { damageReduction: 0.6, critChance: 1 };
const CAT = { techniques: F.CATALOG_V4.techniques, treasures: F.CATALOG_V4.treasures, attributes: F.CATALOG_V4.attributes };

describe('v4 属性', () => {
  it('主修全额、副修按系数；体修副修带反震；法宝增幅只记在本系', () => {
    const b = chooseSecond(setRealm(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), 'zhuji'), 'body', F.TR_BODY_FAN.id);
    const s = computeStatsV4(BASE, b, CAT, CAPS);
    expect(s.directDamagePct).toBe(0.2);
    expect(s.maxHp).toBe(125);
    expect(s.counters.map((c) => c.id)).toEqual(['sub_body']);
    expect(s.schoolAmp).toEqual({ sword: 0.1, body: 0.1, poison: 0 });
    expect(s.subPoison).toBeNull();
  });

  it('减伤按乘法合并且封顶 60%；属性卡按次数叠加', () => {
    let b = createBuild('body', F.BODY_CORE.id, F.TR_BODY_FAN.id);
    b = { ...b, techniques: [...b.techniques, { id: F.SWORD_PASSIVE.id, level: 1 }, { id: 'sword_passive_copy', level: 1 }] };
    const cat = { ...CAT, techniques: { ...CAT.techniques, sword_passive_copy: { ...F.SWORD_PASSIVE, id: 'sword_passive_copy' } } };
    b = pickAttribute(pickAttribute(b, 'attr'), 'attr');
    const s = computeStatsV4(BASE, b, cat, CAPS);
    // 0.03（体修炼气）、0.5、0.5 合并后 1 - 0.97 × 0.25 = 0.7575，封顶 0.6
    expect(s.damageReduction).toBe(0.6);
    expect(s.maxHp).toBe(100 + 20 + 20 + 10);
  });
});

describe('v4 伤害', () => {
  const stats = computeStatsV4(BASE, createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), CAT, CAPS);

  it('直接伤害：本系法宝增幅 × 主修直接增幅；其他流派不吃主修直接增幅', () => {
    const rng = () => 0.99;
    expect(resolveHitV4({ base: 100, school: 'sword', source: 'direct', main: 'sword', armorBroken: false }, stats, rng).damage).toBeCloseTo(121);
    expect(resolveHitV4({ base: 100, school: 'body', source: 'direct', main: 'sword', armorBroken: false }, stats, rng).damage).toBeCloseTo(100);
  });

  it('暴击只对直接伤害生效；破甲对所有伤害生效', () => {
    const always = () => 0;
    const crit = resolveHitV4({ base: 10, school: 'body', source: 'direct', main: 'sword', armorBroken: false }, { ...stats, critChance: 1 }, always);
    expect(crit.crit).toBe(true);
    const counter = resolveHitV4({ base: 10, school: 'body', source: 'counter', main: 'sword', armorBroken: true }, { ...stats, critChance: 1 }, always);
    expect(counter).toEqual({ damage: 12.5, crit: false });
  });

  it('气血系数：功法自身 + 体系被动，只对体系功法加被动部分', () => {
    const s = { ...stats, maxHp: 200, bodyHpDamagePct: 0.05 };
    expect(attackBase(10, 'body', 0.1, s)).toBeCloseTo(40);
    expect(attackBase(10, 'sword', 0, s)).toBe(10);
  });
});

describe('v4 毒层', () => {
  const P: PoisonParamsV4 = { maxStacks: 20, durationMs: 4000, dpsPerStack: 2 };

  it('上限 20 层；叠毒刷新持续时间；记录来源', () => {
    const s = createPoison();
    applyPoison(s, 15, 0, P);
    applyPoison(s, 15, 3, P, 1000);
    expect(s).toEqual({ stacks: 20, ms: 5000, sources: 0b1001 });
    expect(poisonSourceCount(s)).toBe(2);
  });

  it('按时间结算，到期清空来源', () => {
    const s = createPoison();
    applyPoison(s, 5, 1, P);
    expect(tickPoison(s, 1000, P)).toBe(10);
    expect(tickPoison(s, 5000, P)).toBe(30);
    expect(s).toEqual({ stacks: 0, ms: 0, sources: 0 });
  });

  it('引爆消耗所结算的层数，不超过现有层数', () => {
    const s = createPoison();
    applyPoison(s, 10, 0, P);
    expect(detonatePoison(s, 8, 2, P)).toBe(32);
    expect(s.stacks).toBe(2);
    expect(detonatePoison(s, 8, 2, P)).toBe(8);
    expect(s.sources).toBe(0);
    clearPoison(s);
  });

  it('来源编号超出范围时报错', () => {
    expect(() => applyPoison(createPoison(), 1, 8, P)).toThrow();
  });
});

describe('v4 限频', () => {
  it('按目标间隔：同一目标同一效果受间隔限制，不同目标互不影响；回收后清空', () => {
    const g = createTargetGates();
    expect(passTargetGate(g, 1, 'sub_poison', 0, 1000)).toBe(true);
    expect(passTargetGate(g, 1, 'sub_poison', 500, 1000)).toBe(false);
    expect(passTargetGate(g, 2, 'sub_poison', 500, 1000)).toBe(true);
    expect(passTargetGate(g, 1, 'sub_poison', 1000, 1000)).toBe(true);
    clearTargetGates(g, 1);
    expect(passTargetGate(g, 1, 'sub_poison', 1100, 1000)).toBe(true);
  });

  it('全场每秒预算', () => {
    const b = createBudget();
    expect([0, 1, 2].map((t) => consumeBudget(b, t, 2))).toEqual([true, true, false]);
    expect(consumeBudget(b, 1000, 2)).toBe(true);
  });

  it('全局间隔', () => {
    const cd = { readyAtMs: 0 };
    expect([0, 500, 600].map((t) => passCooldown(cd, t, 600))).toEqual([true, false, true]);
  });
});

describe('v4 学习功法后的属性', () => {
  it('被动功法计入属性', () => {
    const b = learnTechnique(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), F.SWORD_PASSIVE, F.CATALOG_V4);
    expect(computeStatsV4(BASE, b, CAT, CAPS).maxHp).toBe(110);
  });
});
