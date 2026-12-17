import { describe, expect, it } from 'vitest';
import { PLAYER_BASE } from '../../src/data/shop';
import { BREAKTHROUGH_WAVES, ENEMY_DEFS, V3_WAVES } from '../../src/data/wavesData';
import { createRng } from '../../src/systems/rng';
import { createWaveState, isWaveFinished, markBossKilled, remainingWaveMs, stepWaveSpawns } from '../../src/systems/wave';

describe('v3.0 20波限时生存配置、占位Boss与红光走位可达性', () => {
  it('配置完整 20 波限时时长、强度曲线与第 4/9/14 波破境节点', () => {
    expect(V3_WAVES).toHaveLength(20);
    expect(V3_WAVES.map((w) => w.wave)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(V3_WAVES.map((w) => w.durationSec)).toEqual([
      25, 28, 32,
      45, 38, 40, 42, 45,
      55, 48, 48, 50, 50,
      60, 52, 55, 55, 55, 55,
      120,
    ]);
    expect(Array.from(BREAKTHROUGH_WAVES).sort((a, b) => a - b)).toEqual([4, 9, 14]);
    expect(V3_WAVES[0].hpMultiplier).toBeCloseTo(1.0);
    expect(V3_WAVES[4].hpMultiplier).toBeCloseTo(Math.pow(1.18, 4));
    expect(V3_WAVES[18].hpMultiplier).toBeCloseTo(Math.pow(1.18, 18));
    expect(V3_WAVES[18].damageMultiplier).toBeCloseTo(1 + 18 * 0.14);

    expect(V3_WAVES[0].spawnIntervalMs).toBe(1400);
    expect(V3_WAVES[0].maxConcurrent).toBe(22);
    expect(V3_WAVES[3].spawnIntervalMs).toBe(1100);
    expect(V3_WAVES[3].maxConcurrent).toBe(32);
    expect(V3_WAVES[8].spawnIntervalMs).toBe(850);
    expect(V3_WAVES[8].maxConcurrent).toBe(42);
    expect(V3_WAVES[13].spawnIntervalMs).toBe(650);
    expect(V3_WAVES[13].maxConcurrent).toBe(52);

    expect(ENEMY_DEFS.boss_ascension.name).toBe('飞升劫主');
    expect(ENEMY_DEFS.boss_ascension.hp).toBe(22000);
    expect(ENEMY_DEFS.boss_ascension.telegraphMs).toBeGreaterThanOrEqual(650);
  });

  it('所有含前摇预警的敌招满足纯走位可躲避公式 (t_warn * v_player > W/2 + r + 20)', () => {
    const timedKinds = [
      ENEMY_DEFS.charger_elite,
      ENEMY_DEFS.teleporter_elite,
      ENEMY_DEFS.bomber,
      ENEMY_DEFS.boss_horn_king,
      ENEMY_DEFS.boss_thunder_lord,
      ENEMY_DEFS.boss_twin_yang,
      ENEMY_DEFS.boss_twin_yin,
      ENEMY_DEFS.boss_placeholder,
      ENEMY_DEFS.boss_ascension,
    ];
    for (const def of timedKinds) {
      const warnMs = def.telegraphMs ?? 0;
      expect(warnMs).toBeGreaterThanOrEqual(650);
      if (def.isBoss && def.kind !== 'boss_placeholder') {
        expect(warnMs).toBeGreaterThanOrEqual(700);
      }
      const moveDist = (warnMs / 1000) * PLAYER_BASE.speed;
      if (def.chargeWidth) {
        expect(moveDist).toBeGreaterThan(def.chargeWidth / 2 + PLAYER_BASE.radius + 20);
      }
      if (def.explodeRadius) {
        expect(moveDist).toBeGreaterThan(def.explodeRadius + PLAYER_BASE.radius + 20);
      }
    }
  });

  it('1–19 波倒计时归零自动胜利过波；20 波击杀飞升劫主才胜，超时判负', () => {
    const rng = createRng(42);
    const w1 = V3_WAVES[0];
    const s1 = createWaveState(w1);
    expect(remainingWaveMs(s1)).toBe(25_000);
    for (let i = 0; i < 25; i++) stepWaveSpawns(s1, w1, 1000, 0, 50, rng);
    expect(remainingWaveMs(s1)).toBe(0);
    expect(isWaveFinished(s1, w1)).toEqual({ finished: true, victory: true });

    const w20 = V3_WAVES[19];
    const s20 = createWaveState(w20);
    const firstSpawn = stepWaveSpawns(s20, w20, 1000, 0, 50, rng);
    expect(firstSpawn).toContain('boss_ascension');
    expect(isWaveFinished(s20, w20)).toEqual({ finished: false, victory: false });

    markBossKilled(s20);
    expect(isWaveFinished(s20, w20)).toEqual({ finished: true, victory: true });

    const s20Timeout = createWaveState(w20);
    for (let i = 0; i < 120; i++) stepWaveSpawns(s20Timeout, w20, 1000, 1, 50, rng);
    expect(isWaveFinished(s20Timeout, w20)).toEqual({ finished: true, victory: false });
  });

  it('W4/W9/W14 渡劫波开场生成对应 Boss，击杀立即清屏过波，超时亦可渡过', () => {
    const rng = createRng(99);
    const w4 = V3_WAVES[3];
    const s4 = createWaveState(w4);
    expect(stepWaveSpawns(s4, w4, 16, 0, 50, rng)).toContain('boss_horn_king');
    expect(isWaveFinished(s4, w4)).toEqual({ finished: false, victory: false });
    markBossKilled(s4);
    expect(isWaveFinished(s4, w4)).toEqual({ finished: true, victory: true });

    const w9 = V3_WAVES[8];
    const s9 = createWaveState(w9);
    expect(stepWaveSpawns(s9, w9, 16, 0, 50, rng)).toContain('boss_thunder_lord');
    for (let i = 0; i < 55; i++) stepWaveSpawns(s9, w9, 1000, 1, 50, rng);
    expect(isWaveFinished(s9, w9)).toEqual({ finished: true, victory: true });

    const w14 = V3_WAVES[13];
    const s14 = createWaveState(w14);
    const w14Spawns = stepWaveSpawns(s14, w14, 16, 0, 50, rng);
    expect(w14Spawns).toContain('boss_twin_yang');
    expect(w14Spawns).toContain('boss_twin_yin');
    markBossKilled(s14);
    expect(isWaveFinished(s14, w14)).toEqual({ finished: false, victory: false });
    markBossKilled(s14);
    expect(isWaveFinished(s14, w14)).toEqual({ finished: true, victory: true });
  });
});
