import { describe, expect, it } from 'vitest';
import { DUANSHUI_FLOW, JIANGANG_GUARD, LIEKONG_SWORD_QI, MINGJING_SWORD_HEART } from '../../src/data/techniques/sword';
import { TECHNIQUES_V4 } from '../../src/data/techniques';
import { admitVolleyHit, countSwordKill, fitGuard, isSwordKill, reverseShotAngle, stepDistanceShot } from '../../src/systems/swordAux';
import { passCooldown } from '../../src/systems/rateLimit';
import { resolveHitV4 } from '../../src/systems/damage';
import { computeStatsV4 } from '../../src/systems/stats';
import { createBuild } from '../../src/systems/build';
import { TREASURES_BY_ID } from '../../src/data/treasures';
import { ATTRIBUTE_CARDS } from '../../src/data/run';
import { PLAYER_BASE, STAT_CAPS } from '../../src/data/player';

describe('剑修辅助功法目录', () => {
  it('四部功法加入总表，五层数值与目录一致', () => {
    for (const def of [LIEKONG_SWORD_QI, MINGJING_SWORD_HEART, DUANSHUI_FLOW, JIANGANG_GUARD]) {
      expect(TECHNIQUES_V4[def.id]).toBe(def);
      expect(def.role).toBe('aux');
      expect(def.levels).toHaveLength(5);
    }
    const missiles = LIEKONG_SWORD_QI.levels.map((l) => l.attack!);
    expect(missiles.map((p) => p.damage)).toEqual([10, 14, 19, 25, 33]);
    for (const [i, p] of missiles.entries()) {
      expect(p.kind).toBe('projectile');
      if (p.kind !== 'projectile') throw new Error('裂空剑气必须是投射物');
      expect(p).toMatchObject({ count: i + 3, cooldownMs: 1600 - i * 100, pierce: 0, range: 260,
        spreadRad: Math.PI / 3, reverseMovement: true, volleyHitLimit: 2 });
    }
    expect(MINGJING_SWORD_HEART.levels.map((l) => l.stats?.critChance)).toEqual([0.04, 0.07, 0.1, 0.14, 0.18]);
    for (const l of MINGJING_SWORD_HEART.levels) expect(l.critAdvance).toEqual({ advanceMs: 150, intervalMs: 500 });
    expect(DUANSHUI_FLOW.levels.map((l) => l.distanceShot?.damage)).toEqual([9, 13, 18, 24, 32]);
    expect(DUANSHUI_FLOW.levels.map((l) => l.distanceShot?.count)).toEqual([2, 2, 3, 3, 4]);
    for (const l of DUANSHUI_FLOW.levels) expect(l.distanceShot).toMatchObject({ spacing: 240, intervalMs: 400, range: 350, maxActive: 12 });
    expect(JIANGANG_GUARD.levels.map((l) => l.swordGuard?.maxLayers)).toEqual([2, 3, 3, 4, 5]);
    expect(JIANGANG_GUARD.levels.map((l) => l.swordGuard?.damage)).toEqual([10, 14, 19, 25, 32]);
    for (const l of JIANGANG_GUARD.levels) expect(l.swordGuard).toMatchObject({ kills: 6, count: 3, range: 150, intervalMs: 300 });
  });
});

describe('裂空剑气', () => {
  it('实际位移反向优先，静止索敌，无位移无目标不射', () => {
    const player = { x: 10, y: 20 }, target = { x: 10, y: 40 };
    expect(Math.abs(reverseShotAngle({ x: 1, y: 0 }, player, target)!)).toBe(Math.PI);
    expect(reverseShotAngle({ x: 0, y: -1 }, player, null)).toBe(Math.PI / 2);
    expect(reverseShotAngle({ x: 0, y: 0 }, player, target)).toBe(Math.PI / 2);
    expect(reverseShotAngle({ x: 0, y: 0 }, player, null)).toBeNull();
  });

  it('每轮同一目标最多两次命中，不影响其他目标和下一轮', () => {
    const volley = { limit: 2, hits: new Map<number, number>() };
    expect([1, 2, 3, 4].map(() => admitVolleyHit(volley, 8))).toEqual([true, true, false, false]);
    expect(admitVolleyHit(volley, 9)).toBe(true);
    expect(admitVolleyHit({ limit: 2, hits: new Map() }, 8)).toBe(true);
  });
});

describe('明镜剑心', () => {
  it('暴击率进入属性计算，触发伤害不暴击也不吃主修直接增幅', () => {
    const base = createBuild('sword', 'taibai_sword_art', 'qingfeng_sword');
    const build = { ...base, techniques: [...base.techniques, { id: 'mingjing_sword_heart', level: 5 }] };
    const stats = computeStatsV4(PLAYER_BASE, build, { techniques: TECHNIQUES_V4, treasures: TREASURES_BY_ID, attributes: ATTRIBUTE_CARDS }, STAT_CAPS);
    expect(stats.critChance).toBeCloseTo(0.23);
    stats.critChance = 1;
    const hit = resolveHitV4({ base: 10, school: 'sword', main: 'sword', source: 'trigger', armorBroken: false }, stats, () => 0);
    expect(hit).toEqual({ crit: false, damage: 11 });
  });

  it('500 毫秒内只触发一次，边界可再次触发', () => {
    const gate = { readyAtMs: 0 };
    expect(passCooldown(gate, 1000, 500)).toBe(true);
    expect(passCooldown(gate, 1499, 500)).toBe(false);
    expect(passCooldown(gate, 1500, 500)).toBe(true);
  });
});

describe('断水流光', () => {
  it('实际路程累计到 240 才触发；往返路程也累计，静止不增长', () => {
    let state = { distance: 0, readyAtMs: 0 };
    for (let i = 0; i < 23; i++) {
      const result = stepDistanceShot(state, 10, i * 50, 240, 400);
      expect(result.fire).toBe(false); state = result.state;
    }
    expect(stepDistanceShot(state, 0, 5000, 240, 400).fire).toBe(false);
    const result = stepDistanceShot(state, 10, 5000, 240, 400);
    expect(result).toEqual({ fire: true, state: { distance: 0, readyAtMs: 5400 } });
  });

  it('400 毫秒内不连发，超大位移只发一轮，路程债务有界', () => {
    const first = stepDistanceShot({ distance: 0, readyAtMs: 0 }, 2400, 1000, 240, 400);
    expect(first.fire).toBe(true);
    const blocked = stepDistanceShot(first.state, 2400, 1399, 240, 400);
    expect(blocked.fire).toBe(false);
    expect(blocked.state.distance).toBe(240);
    expect(stepDistanceShot(blocked.state, 0, 1400, 240, 400).fire).toBe(true);
  });
});

describe('剑罡护体', () => {
  it('每六次击杀一层，余数不会丢失或无限增长', () => {
    let kills = 0, layers = 0;
    for (let i = 0; i < 19; i++) {
      const result = countSwordKill(kills, 6);
      kills = result.kills;
      if (result.gained) layers++;
    }
    expect({ kills, layers }).toEqual({ kills: 1, layers: 3 });
  });

  it('层数、普通护盾共享上限、动态接触伤害折算与完整层约束', () => {
    expect(fitGuard(99, 2, 8, 0, 100)).toBe(2);
    expect(fitGuard(99, 5, 8, 0, 100)).toBe(3);
    expect(fitGuard(5, 5, 8, 10, 100)).toBe(1);
    expect(fitGuard(5, 5, 12, 0, 100)).toBe(2);
    expect(fitGuard(5, 5, 26, 0, 100)).toBe(0);
    expect(fitGuard(5, 5, 8, 25, 100)).toBe(0);
    expect(fitGuard(5, 5, 0, 0, 100)).toBe(0);
  });
});

describe('剑罡护体的击杀判定', () => {
  it('被剑修功法直接命中后 1 秒内死亡算剑修击杀，超过 1 秒或从未被剑修命中不算', () => {
    expect(isSwordKill(5000, 4000)).toBe(true);
    expect(isSwordKill(5000, 3999)).toBe(false);
    expect(isSwordKill(5000, -Infinity)).toBe(false);
  });
});
