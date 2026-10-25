import { describe, expect, it } from 'vitest';
import { BALANCE_CHECKPOINTS, BALANCE_LIMITS } from '../../src/data/balance';
import { ENEMY_ARMORED, ENEMY_DEMON_DISCIPLE, ENEMY_SWIFT, SPAWN_CURVE } from '../../src/data/enemies';
import { CORE_TECHNIQUE, TECHNIQUES_V4 } from '../../src/data/techniques';
import { coreHitDamage, hitsToKill, poisonKillSec } from '../../src/systems/balance';
import { LEVEL_DAMAGE_PCT, PLAYER_BASE, STAT_CAPS } from '../../src/data/player';
import { ATTRIBUTE_CARDS } from '../../src/data/run';
import { STARTING_TREASURE, TREASURES_BY_ID } from '../../src/data/treasures';
import { createBuild } from '../../src/systems/build';
import { resolveHitV4 } from '../../src/systems/damage';
import { enemyHpMultiplier } from '../../src/systems/spawn';
import { computeStatsV4 } from '../../src/systems/stats';

// v4 平衡护栏：按参考进度（src/data/balance.ts），纯主修只用核心功法时，各时刻打死普通怪不能太慢。
// 改怪物曲线、核心功法、法宝增幅或境界伤害后，这里会告诉你哪个时间点、哪一系失衡

const normalHp = (minute: number) => Math.max(ENEMY_DEMON_DISCIPLE.hp, ENEMY_SWIFT.hp) * enemyHpMultiplier(minute * 60_000, SPAWN_CURVE);
const armoredHp = (minute: number) => ENEMY_ARMORED.hp * enemyHpMultiplier(minute * 60_000, SPAWN_CURVE);

describe('平衡护栏（参考进度）', () => {
  for (const cp of BALANCE_CHECKPOINTS) {
    for (const school of ['sword', 'body'] as const) {
      it(`${cp.minute} 分钟 ${school}：普通怪 ≤ ${BALANCE_LIMITS.normalHits} 击，铁甲魔卫 ≤ ${BALANCE_LIMITS.armoredHits} 击`, () => {
        const hit = coreHitDamage(TECHNIQUES_V4[CORE_TECHNIQUE[school]], cp);
        expect(hitsToKill(normalHp(cp.minute), hit)).toBeLessThanOrEqual(BALANCE_LIMITS.normalHits);
        expect(hitsToKill(armoredHp(cp.minute), hit)).toBeLessThanOrEqual(BALANCE_LIMITS.armoredHits);
      });
    }
    it(`${cp.minute} 分钟 poison：瘴气云里普通怪 ≤ ${BALANCE_LIMITS.poisonNormalSec} 秒，铁甲魔卫 ≤ ${BALANCE_LIMITS.poisonArmoredSec} 秒`, () => {
      const core = TECHNIQUES_V4[CORE_TECHNIQUE.poison];
      expect(poisonKillSec(core, cp, normalHp(cp.minute))).toBeLessThanOrEqual(BALANCE_LIMITS.poisonNormalSec);
      expect(poisonKillSec(core, cp, armoredHp(cp.minute))).toBeLessThanOrEqual(BALANCE_LIMITS.poisonArmoredSec);
    });
    it(`${cp.minute} 分钟 poison：普通怪在瘴气云里至少撑 ${BALANCE_LIMITS.poisonNormalMinSec} 秒（毒层要叠得起来）`, () => {
      expect(poisonKillSec(TECHNIQUES_V4[CORE_TECHNIQUE.poison], cp, normalHp(cp.minute))).toBeGreaterThanOrEqual(BALANCE_LIMITS.poisonNormalMinSec);
    });
  }

  it('旧曲线（0.2 线性 + 0.05 平方）到 15 分钟不满足护栏：确认护栏能发现 2026-10-24 试玩反馈的问题', () => {
    const old = { ...SPAWN_CURVE, hpGrowthPerMin: 0.2, hpGrowthQuadPerMin2: 0.05 };
    const cp = BALANCE_CHECKPOINTS.find((c) => c.minute === 15)!;
    const hit = coreHitDamage(TECHNIQUES_V4[CORE_TECHNIQUE.sword], cp);
    expect(hitsToKill(ENEMY_ARMORED.hp * enemyHpMultiplier(15 * 60_000, old), hit)).toBeGreaterThan(BALANCE_LIMITS.armoredHits);
  });
});

describe('境界伤害', () => {
  const catalog = { techniques: TECHNIQUES_V4, treasures: TREASURES_BY_ID, attributes: ATTRIBUTE_CARDS };
  const build = createBuild('poison', CORE_TECHNIQUE.poison, STARTING_TREASURE.poison);

  it('每升 1 级全部伤害 +2%：1 级为 1 倍，11 级为 1.2 倍，40 级为 1.78 倍', () => {
    expect(computeStatsV4(PLAYER_BASE, build, catalog, STAT_CAPS).levelDamageMul).toBe(1);
    expect(computeStatsV4(PLAYER_BASE, build, catalog, STAT_CAPS, 11).levelDamageMul).toBeCloseTo(1 + 10 * LEVEL_DAMAGE_PCT);
    expect(computeStatsV4(PLAYER_BASE, build, catalog, STAT_CAPS, 40).levelDamageMul).toBeCloseTo(1.78);
  });

  it('直接、毒伤、反震、触发伤害都乘境界伤害', () => {
    const s1 = computeStatsV4(PLAYER_BASE, build, catalog, STAT_CAPS, 1);
    const s11 = computeStatsV4(PLAYER_BASE, build, catalog, STAT_CAPS, 11);
    for (const source of ['direct', 'poison', 'counter', 'trigger'] as const) {
      const hit = (s: typeof s1) => resolveHitV4({ base: 10, school: 'poison', source, main: 'poison', armorBroken: false }, { ...s, critChance: 0 }, () => 1).damage;
      expect(hit(s11) / hit(s1), source).toBeCloseTo(1.2);
    }
  });
});
