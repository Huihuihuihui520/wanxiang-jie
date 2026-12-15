import { describe, expect, it } from 'vitest';
import { PLAYER_BASE } from '../../src/data/shop';
import { BREAKTHROUGH_WAVES, ENEMY_DEFS, MVP_WAVES } from '../../src/data/waves';
import { createWaveState, isWaveFinished, stepWaveSpawns } from '../../src/systems/wave';

describe('20波妖潮配置、破境节点与红光走位可达性', () => {
  it('配置完整 20 波，第 1 波共 36 只怪（高密度妖潮）且第 4/9/14 波触发破境赐法', () => {
    expect(MVP_WAVES).toHaveLength(20);
    expect(MVP_WAVES.map((w) => w.wave)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));

    const w1 = createWaveState(MVP_WAVES[0]);
    expect(w1.totalEnemies).toBe(36);
    expect(Array.from(BREAKTHROUGH_WAVES).sort((a, b) => a - b)).toEqual([4, 9, 14]);
    expect(MVP_WAVES[19].groups.some((g) => g.kind === 'boss_ascension')).toBe(true);
    expect(MVP_WAVES[19].groups.length).toBeGreaterThanOrEqual(2);
    expect(ENEMY_DEFS.boss_ascension.hp).toBe(15000);
    expect(ENEMY_DEFS.boss_ascension.isBoss).toBe(true);
  });

  it('所有含前摇预警的敌招满足纯走位可躲避公式 (t_warn * v_player > W/2 + r + 20)', () => {
    const timedKinds = [ENEMY_DEFS.charger_elite, ENEMY_DEFS.teleporter_elite, ENEMY_DEFS.boss_ascension];
    for (const def of timedKinds) {
      const warnMs = def.telegraphMs ?? 0;
      expect(warnMs).toBeGreaterThanOrEqual(600);
      if (def.chargeWidth) {
        const moveDist = (warnMs / 1000) * PLAYER_BASE.speed;
        expect(moveDist).toBeGreaterThan(def.chargeWidth / 2 + PLAYER_BASE.radius + 20);
      }
    }
  });

  it('固定数量波次必须刷完配额且场上余敌清零才过波', () => {
    const waveDef = MVP_WAVES[0];
    const state = createWaveState(waveDef);
    for (let i = 0; i < 60; i++) stepWaveSpawns(state, waveDef, 1000, 0, 50);
    expect(state.spawnedTotal).toBe(36);
    expect(isWaveFinished(state, 1)).toBe(false);
    expect(isWaveFinished(state, 0)).toBe(true);
  });
});
