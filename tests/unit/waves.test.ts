import { describe, expect, it } from 'vitest';
import { ARTIFACTS } from '../../src/data/artifacts';
import { PLAYER_BASE } from '../../src/data/shop';
import { ENEMY_DEFS, MVP_WAVES } from '../../src/data/waves';
import { XINFAS } from '../../src/data/xinfa';
import { createWaveState, isAllSpawned, isWaveFinished, remainingWaveEnemies, stepWaveSpawns } from '../../src/systems/wave';

describe('功法、心法与固定数量波次配置校验', () => {
  it('阶段 1.7 收录 12 本修仙功法覆盖全部 6 大定位与 3/4 阶质变，另含 24 本心法', () => {
    expect(ARTIFACTS).toHaveLength(12);
    expect(new Set(ARTIFACTS.map((a) => a.id)).size).toBe(12);
    expect(new Set(ARTIFACTS.map((a) => a.role)).size).toBe(6);
    for (const a of ARTIFACTS) {
      expect(a.basePrice).toBeGreaterThanOrEqual(15);
      expect(a.basePrice).toBeLessThanOrEqual(18);
      expect(a.tier3Desc.length).toBeGreaterThan(2);
      expect(a.tier4Desc.length).toBeGreaterThan(2);
    }

    expect(XINFAS).toHaveLength(24);
    expect(new Set(XINFAS.map((x) => x.id)).size).toBe(24);
    expect(new Set(XINFAS.map((x) => x.category)).size).toBe(6);
  });

  it('纯走位硬约束：所有带预警的敌方杀招必须 >=0.6s 且基础移速可横移躲开', () => {
    for (const enemy of Object.values(ENEMY_DEFS)) {
      if (enemy.telegraphMs === undefined) continue;
      expect(enemy.telegraphMs).toBeGreaterThanOrEqual(600);
      const halfWidth = (enemy.chargeWidth ?? enemy.radius * 2) / 2;
      const dodgeDistance = (enemy.telegraphMs / 1000) * PLAYER_BASE.speed;
      expect(dodgeDistance).toBeGreaterThan(halfWidth + PLAYER_BASE.radius + 20);
    }
  });

  it('10 波试玩固定刷怪总数，打完场上全部敌人方可结束本波（含第3波远程与第4波精英）', () => {
    expect(MVP_WAVES).toHaveLength(10);
    expect(MVP_WAVES[2].groups.some((g) => g.kind === 'shooter')).toBe(true);
    expect(MVP_WAVES[3].groups.some((g) => g.kind === 'charger_elite')).toBe(true);

    const wave1 = MVP_WAVES[0];
    const state = createWaveState(wave1);
    expect(state.totalEnemies).toBe(14);
    for (let i = 0; i < 120; i++) {
      stepWaveSpawns(state, wave1, 500, 0, 200);
      if (isAllSpawned(state)) break;
    }
    expect(isAllSpawned(state)).toBe(true);
    expect(isWaveFinished(state, 1)).toBe(false);
    expect(remainingWaveEnemies(state, 2)).toBe(2);
    expect(isWaveFinished(state, 0)).toBe(true);
  });
});
