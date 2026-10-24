import { describe, expect, it } from 'vitest';
import { chooseSecond, createBuild, setRealm } from '../../src/systems/build';
import {
  applyDebuff, contactMultiplier, createDebuffs, damageTakenMultiplier, speedMultiplier, tickDebuffs,
} from '../../src/systems/debuffs';
import { densestPoint, onSegment, segmentDistanceSq } from '../../src/systems/geometry';
import { absorbDamage, addShield, createRecoveryBudget, grantRecovery } from '../../src/systems/recovery';
import { computeStatsV4 } from '../../src/systems/stats';
import { findBounceTarget } from '../../src/systems/targeting';
import { advanceTrail } from '../../src/systems/trail';
import * as F from './fixtures';

// S3a 新机制：敌人减益、回复上限与护盾、毒径、线段判定、弹射索敌、路线生存属性

describe('敌人减益（design.md 7.4 节）', () => {
  it('同类减速取最大值，不相加；按敌人等级封顶', () => {
    const s = createDebuffs();
    applyDebuff(s, { slowPct: 0.35, slowMs: 1000 }, 'normal');
    applyDebuff(s, { slowPct: 0.5, slowMs: 500 }, 'normal');
    applyDebuff(s, { slowPct: 0.2, slowMs: 3000 }, 'normal');
    expect(speedMultiplier(s, 'normal')).toBeCloseTo(0.5);
    applyDebuff(s, { slowPct: 0.9, slowMs: 1000 }, 'normal');
    expect(speedMultiplier(s, 'normal')).toBeCloseTo(0.4);
    expect(speedMultiplier(s, 'elite')).toBeCloseTo(0.55);
    expect(speedMultiplier(s, 'boss')).toBeCloseTo(0.7);
  });

  it('定身只对普通敌人生效；精英、首领改为 30% 减速', () => {
    const normal = createDebuffs();
    applyDebuff(normal, { rootMs: 400 }, 'normal');
    expect(speedMultiplier(normal, 'normal')).toBe(0);
    tickDebuffs(normal, 400);
    expect(speedMultiplier(normal, 'normal')).toBe(1);
    const boss = createDebuffs();
    applyDebuff(boss, { rootMs: 400 }, 'boss');
    expect(speedMultiplier(boss, 'boss')).toBeCloseTo(0.7);
  });

  it('易伤与接触伤害降低；接触伤害降低与路线降低取最大值、封顶 50%', () => {
    const s = createDebuffs();
    applyDebuff(s, { vulnPct: 0.12, vulnMs: 1000, contactCutPct: 0.2, contactCutMs: 1000 }, 'normal');
    expect(damageTakenMultiplier(s)).toBeCloseTo(1.12);
    expect(contactMultiplier(s, 0.1)).toBeCloseTo(0.8);
    expect(contactMultiplier(s, 0.25)).toBeCloseTo(0.75);
    applyDebuff(s, { contactCutPct: 0.9, contactCutMs: 1000 }, 'normal');
    expect(contactMultiplier(s)).toBeCloseTo(0.5);
    tickDebuffs(s, 1000);
    expect(damageTakenMultiplier(s)).toBe(1);
    expect(contactMultiplier(s)).toBe(1);
  });
});

describe('回复上限与护盾', () => {
  it('每秒合计回复不超过气血上限的 4%，下一秒重新计算', () => {
    const b = createRecoveryBudget();
    expect(grantRecovery(b, 3, 0, 100)).toBe(3);
    expect(grantRecovery(b, 3, 500, 100)).toBe(1);
    expect(grantRecovery(b, 3, 900, 100)).toBe(0);
    expect(grantRecovery(b, 3, 1000, 100)).toBe(3);
  });

  it('护盾先承伤，总量不超过气血上限的 25%', () => {
    expect(addShield(20, 30, 100)).toBe(25);
    expect(absorbDamage(25, 10)).toEqual({ shield: 15, damage: 0, broke: false });
    expect(absorbDamage(15, 20)).toEqual({ shield: 0, damage: 5, broke: true });
    expect(absorbDamage(0, 8)).toEqual({ shield: 0, damage: 8, broke: false });
  });
});

describe('毒径、几何与弹射', () => {
  it('每移动 spacing 像素生成一段，静止不生成，余量保留', () => {
    const s = { travelled: 0 };
    expect(advanceTrail(s, 20, 35)).toBe(0);
    expect(advanceTrail(s, 20, 35)).toBe(1);
    expect(s.travelled).toBeCloseTo(5);
    expect(advanceTrail(s, 0, 35)).toBe(0);
    expect(advanceTrail(s, 100, 35)).toBe(3);
  });

  it('点到线段距离与线段判定', () => {
    expect(segmentDistanceSq(0, 0, 100, 0, 50, 10)).toBeCloseTo(100);
    expect(segmentDistanceSq(0, 0, 100, 0, 130, 0)).toBeCloseTo(900);
    expect(onSegment(0, 0, 700, 0, 12, 300, 30, 20)).toBe(true);
    expect(onSegment(0, 0, 700, 0, 12, 300, 40, 20)).toBe(false);
  });

  it('最密集的点：半径内邻居最多', () => {
    const pts = [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 510, y: 0 }, { x: 520, y: 10 }];
    expect(densestPoint(pts, 40)).toBe(pts[1]);
    expect(densestPoint(pts, 15)).toBe(pts[2]);
    expect(densestPoint([], 40)).toBeNull();
  });

  it('弹射目标：范围内最近、且未被命中过', () => {
    const a = { id: 1, x: 10, y: 0 };
    const b = { id: 2, x: 30, y: 0 };
    const c = { id: 3, x: 300, y: 0 };
    expect(findBounceTarget(0, 0, [a, b, c], 180, new Set([1]))).toBe(b);
    expect(findBounceTarget(0, 0, [a, b, c], 180, new Set([1, 2]))).toBeNull();
  });
});

describe('路线生存属性（docs/techniques-v4.md 0.7 节）', () => {
  const BASE = { maxHp: 100, moveSpeed: 260, critChance: 0, critMultiplier: 1.5 };
  const CAPS = { damageReduction: 0.6, critChance: 1 };
  const CAT = { techniques: F.CATALOG_V4.techniques, treasures: F.CATALOG_V4.treasures, attributes: [] };

  it('剑修加移速；全员基础回血 0.5；体修路线加回血，副修取一半', () => {
    const sword = computeStatsV4(BASE, createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), CAT, CAPS);
    expect(sword.moveSpeed).toBeCloseTo(260 * 1.03);
    expect(sword.regenPerSec).toBeCloseTo(0.5);
    const body = computeStatsV4(BASE, createBuild('body', F.BODY_CORE.id, F.TR_BODY_FAN.id), CAT, CAPS);
    expect(body.regenPerSec).toBeCloseTo(1);
    const swordBody = chooseSecond(setRealm(createBuild('sword', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), 'zhuji'), 'body', F.TR_BODY_FAN.id);
    expect(computeStatsV4(BASE, swordBody, CAT, CAPS).regenPerSec).toBeCloseTo(0.5 + 0.5);
  });

  it('毒修降低染毒敌人的接触伤害；每层毒伤默认 2，取功法的最大值', () => {
    const poison = computeStatsV4(BASE, createBuild('poison', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), CAT, CAPS);
    expect(poison.poisonedContactCutPct).toBeCloseTo(0.1);
    expect(poison.poisonStackDps).toBe(2);
    const toxin = { ...F.SWORD_PASSIVE, id: 'toxin', levels: Array(5).fill({ stats: { poisonStackDps: 3.3 } }) };
    const b = { ...createBuild('poison', F.SWORD_CORE.id, F.TR_SWORD_FAN.id), techniques: [{ id: 'toxin', level: 1 }, { id: 'toxin2', level: 1 }] };
    const cat = { ...CAT, techniques: { toxin, toxin2: { ...toxin, id: 'toxin2', levels: Array(5).fill({ stats: { poisonStackDps: 2.4 } }) } } };
    expect(computeStatsV4(BASE, b, cat, CAPS).poisonStackDps).toBe(3.3);
  });
});
