import { describe, expect, it } from 'vitest';
import { ARENA } from '../../src/config/arena';
import { PLAYER_BASE } from '../../src/data/shop';
import { ENEMY_DEFS, enemyWaveSpeedMul, V3_WAVES } from '../../src/data/wavesData';
import {
  applyWardenDamageReduction,
  computeFanBulletDirs,
  createBomberHazard,
  isBuffedByWardenAura,
  resolveWardenAuraModifiers,
  shouldBomberTriggerProximity,
  stepBomberHazard,
  type AuraUnit,
} from '../../src/systems/enemyMechanics';
import { createRng } from '../../src/systems/rng';
import {
  computeSurgeRingPositions,
  createWaveState,
  getEffectiveSpawnIntervalMs,
  isWaveSurgeActive,
  remainingWaveMs,
  stepWaveSpawnsDetailed,
  SURGE_RING_COUNT,
  SURGE_RING_RADIUS,
} from '../../src/systems/wave';

describe('v3.1 Step 8：怪物移速曲线、波末妖潮合围与 3 种新机制怪', () => {
  it('敌怪移速波次成长严格遵循 1 + (wave - 1) * 0.025', () => {
    expect(enemyWaveSpeedMul(0)).toBeCloseTo(1.0);
    expect(enemyWaveSpeedMul(1)).toBeCloseTo(1.0);
    expect(enemyWaveSpeedMul(10)).toBeCloseTo(1.225);
    expect(enemyWaveSpeedMul(19)).toBeCloseTo(1.45);
    for (let i = 0; i < 19; i++) {
      expect(V3_WAVES[i].speedMultiplier).toBeCloseTo(1 + i * 0.025);
    }
    expect(V3_WAVES[19].speedMultiplier).toBe(1);
  });

  it('第 1–19 波最后 15 秒触发妖潮合围：刷怪加速 25%、环形 6 怪且受上限约束；W20 不触发', () => {
    const rng = createRng(108);
    const w1 = V3_WAVES[0];
    const s1 = createWaveState(w1);

    // W1 时长 25s：前 9s（剩余 16s > 15s）不触发妖潮
    for (let i = 0; i < 9; i++) {
      const r = stepWaveSpawnsDetailed(s1, w1, 1000, 0, 50, rng);
      expect(r.surgeTriggered).toBe(false);
      expect(r.surgeSpawns).toEqual([]);
    }
    expect(remainingWaveMs(s1)).toBe(16_000);
    expect(isWaveSurgeActive(s1, w1)).toBe(false);
    expect(getEffectiveSpawnIntervalMs(s1, w1)).toBe(w1.spawnIntervalMs);

    // 推进 1s 进入剩余 15s：瞬时触发 1 次妖潮（6 只突袭怪）且刷怪间隔变为 0.75×
    const triggerRes = stepWaveSpawnsDetailed(s1, w1, 1000, 0, 50, rng);
    expect(remainingWaveMs(s1)).toBe(15_000);
    expect(triggerRes.surgeTriggered).toBe(true);
    expect(triggerRes.surgeSpawns).toHaveLength(SURGE_RING_COUNT);
    expect(isWaveSurgeActive(s1, w1)).toBe(true);
    expect(getEffectiveSpawnIntervalMs(s1, w1)).toBeCloseTo(w1.spawnIntervalMs * 0.75);

    // 后续不再重复触发环形突袭
    const nextRes = stepWaveSpawnsDetailed(s1, w1, 1000, 6, 50, rng);
    expect(nextRes.surgeTriggered).toBe(false);
    expect(nextRes.surgeSpawns).toEqual([]);

    // 妖潮突袭受同屏上限约束（仅剩 2 格空位时只刷 2 只）
    const sCap = createWaveState(w1);
    stepWaveSpawnsDetailed(sCap, w1, 9000, 0, 50, rng);
    const capped = stepWaveSpawnsDetailed(sCap, w1, 1000, w1.maxConcurrent - 2, 50, rng);
    expect(capped.surgeTriggered).toBe(true);
    expect(capped.surgeSpawns).toHaveLength(2);

    // 340px 环形坐标在场中严格等于 340px，贴角合法钳制进 ARENA
    const centerRing = computeSurgeRingPositions(ARENA.centerX, ARENA.centerY, SURGE_RING_COUNT, SURGE_RING_RADIUS, ARENA);
    expect(centerRing).toHaveLength(SURGE_RING_COUNT);
    for (const pt of centerRing) {
      expect(Math.hypot(pt.x - ARENA.centerX, pt.y - ARENA.centerY)).toBeCloseTo(SURGE_RING_RADIUS, 4);
    }
    const cornerRing = computeSurgeRingPositions(ARENA.left + 20, ARENA.top + 20, SURGE_RING_COUNT, SURGE_RING_RADIUS, ARENA, 28);
    for (const pt of cornerRing) {
      expect(pt.x).toBeGreaterThanOrEqual(ARENA.left + 28);
      expect(pt.x).toBeLessThanOrEqual(ARENA.right - 28);
      expect(pt.y).toBeGreaterThanOrEqual(ARENA.top + 28);
      expect(pt.y).toBeLessThanOrEqual(ARENA.bottom - 28);
    }

    // 第 20 波 Boss 战永不触发妖潮
    const w20 = V3_WAVES[19];
    const s20 = createWaveState(w20);
    const r20 = stepWaveSpawnsDetailed(s20, w20, 110_000, 0, 50, rng);
    expect(remainingWaveMs(s20)).toBe(10_000);
    expect(r20.surgeTriggered).toBe(false);
    expect(isWaveSurgeActive(s20, w20)).toBe(false);
    expect(getEffectiveSpawnIntervalMs(s20, w20)).toBe(w20.spawnIntervalMs);
  });

  it('tri_shooter（三矢妖巫）：W6 起入池且 36° 3 发扇形弹幕角度精准', () => {
    const def = ENEMY_DEFS.tri_shooter;
    expect(def.hp).toBe(62);
    expect(def.speed).toBe(76);
    expect(def.radius).toBe(15);
    expect(def.contactDamage).toBe(10);
    expect(def.orbDrop).toBe(2);
    expect(def.xpDrop).toBe(22);
    expect(def.shootCooldownMs).toBe(2500);
    expect(def.bulletSpeed).toBe(215);
    expect(def.bulletRadius).toBe(7);
    expect(def.bulletDamage).toBe(11);
    expect(def.fanCount).toBe(3);
    expect(def.fanSpreadDeg).toBe(36);

    for (let w = 1; w <= 5; w++) {
      expect(V3_WAVES[w - 1].enemyPool.some((p) => p.kind === 'tri_shooter')).toBe(false);
    }
    for (let w = 6; w <= 19; w++) {
      expect(V3_WAVES[w - 1].enemyPool.some((p) => p.kind === 'tri_shooter')).toBe(true);
    }

    const dirs = computeFanBulletDirs(0, 3, 36);
    expect(dirs).toHaveLength(3);
    expect(dirs[0].angle).toBeCloseTo((-18 * Math.PI) / 180);
    expect(dirs[1].angle).toBeCloseTo(0);
    expect(dirs[2].angle).toBeCloseTo((18 * Math.PI) / 180);
    for (const d of dirs) {
      expect(Math.hypot(d.dirX, d.dirY)).toBeCloseTo(1);
    }
  });

  it('bomber（赤炎自爆煞）：W8 起入池，700ms 预警达标且可走位躲避', () => {
    const def = ENEMY_DEFS.bomber;
    expect(def.hp).toBe(55);
    expect(def.speed).toBe(148);
    expect(def.radius).toBe(14);
    expect(def.contactDamage).toBe(12);
    expect(def.orbDrop).toBe(2);
    expect(def.xpDrop).toBe(22);
    expect(def.telegraphMs).toBeGreaterThanOrEqual(700);
    expect(def.explodeTriggerRange).toBe(78);
    expect(def.explodeRadius).toBe(88);
    expect(def.explodeDamage).toBe(22);

    for (let w = 1; w <= 7; w++) {
      expect(V3_WAVES[w - 1].enemyPool.some((p) => p.kind === 'bomber')).toBe(false);
    }
    for (let w = 8; w <= 19; w++) {
      expect(V3_WAVES[w - 1].enemyPool.some((p) => p.kind === 'bomber')).toBe(true);
    }

    expect(shouldBomberTriggerProximity(100, 100, 178, 100)).toBe(true);
    expect(shouldBomberTriggerProximity(100, 100, 179, 100)).toBe(false);

    // 玩家圆心距 100px <= 88 + PLAYER_BASE.radius(14) = 102px 时命中；110px 时安全躲开
    const hitHazard = createBomberHazard(200, 200);
    expect(stepBomberHazard(hitHazard, 699, 250, 200, PLAYER_BASE.radius, 1.5)).toEqual({
      exploded: false,
      hitPlayer: false,
      damage: 0,
    });
    expect(stepBomberHazard(hitHazard, 1, 250, 200, PLAYER_BASE.radius, 1.5)).toEqual({
      exploded: true,
      hitPlayer: true,
      damage: 33,
    });
    expect(hitHazard.active).toBe(false);

    const safeHazard = createBomberHazard(200, 200);
    expect(stepBomberHazard(safeHazard, 700, 310, 200, PLAYER_BASE.radius, 1.5)).toEqual({
      exploded: true,
      hitPlayer: false,
      damage: 0,
    });
  });

  it('warden（玄盾石傀）：W10 起入池，180px 友军移速+20%/受伤-25%，自身与同类不吃光环', () => {
    const def = ENEMY_DEFS.warden;
    expect(def.hp).toBe(190);
    expect(def.speed).toBe(58);
    expect(def.radius).toBe(22);
    expect(def.contactDamage).toBe(14);
    expect(def.orbDrop).toBe(3);
    expect(def.xpDrop).toBe(22);
    expect(def.knockbackResist).toBe(0.2);
    expect(def.auraRadius).toBe(180);
    expect(def.auraSpeedBonus).toBe(0.2);
    expect(def.auraDamageReduction).toBe(0.25);

    for (let w = 1; w <= 9; w++) {
      expect(V3_WAVES[w - 1].enemyPool.some((p) => p.kind === 'warden')).toBe(false);
    }
    for (let w = 10; w <= 19; w++) {
      expect(V3_WAVES[w - 1].enemyPool.some((p) => p.kind === 'warden')).toBe(true);
    }

    const wardenA: AuraUnit = { id: 1, active: true, kind: 'warden', x: 300, y: 300, def };
    const wardenB: AuraUnit = { id: 2, active: true, kind: 'warden', x: 320, y: 300, def };
    const allyIn: AuraUnit = { id: 3, active: true, kind: 'grunt', x: 480, y: 300 };
    const allyOut: AuraUnit = { id: 4, active: true, kind: 'rusher', x: 501, y: 300 };
    const units = [wardenA, wardenB, allyIn, allyOut];

    // 180px 内友军享受 +20% 移速与 -25% 受伤（不因双石傀叠加）
    expect(resolveWardenAuraModifiers(allyIn, units)).toEqual({
      buffed: true,
      speedMul: 1.2,
      damageTakenMul: 0.75,
    });
    expect(applyWardenDamageReduction(100, true)).toBe(75);

    // 180px 外不享受光环
    expect(resolveWardenAuraModifiers(allyOut, units)).toEqual({
      buffed: false,
      speedMul: 1,
      damageTakenMul: 1,
    });
    expect(applyWardenDamageReduction(100, false)).toBe(100);

    // 石傀自身及石傀相互之间不吃光环
    expect(isBuffedByWardenAura(wardenA, units)).toBe(false);
    expect(isBuffedByWardenAura(wardenB, units)).toBe(false);
    expect(resolveWardenAuraModifiers(wardenA, units)).toEqual({
      buffed: false,
      speedMul: 1,
      damageTakenMul: 1,
    });

    // 石傀阵亡（active=false）后友军光环立即解除
    const inactiveUnits: AuraUnit[] = [
      { ...wardenA, active: false },
      { ...wardenB, active: false },
      allyIn,
    ];
    expect(isBuffedByWardenAura(allyIn, inactiveUnits)).toBe(false);
  });
});
