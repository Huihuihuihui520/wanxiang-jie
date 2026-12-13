import { describe, expect, it } from 'vitest';
import { ARTIFACTS } from '../../src/data/artifacts';
import { PLAYER_BASE } from '../../src/data/shop';
import { ENEMY_DEFS, MVP_WAVES } from '../../src/data/waves';
import { createWaveState, isWaveFinished, stepWaveSpawns } from '../../src/systems/wave';

describe('法宝与波次配置校验', () => {
  it('阶段 1 覆盖 5 属性共 10 件法宝', () => {
    expect(ARTIFACTS).toHaveLength(10);
    const counts = new Map<string, number>();
    for (const a of ARTIFACTS) {
      counts.set(a.element, (counts.get(a.element) ?? 0) + 1);
    }
    expect(counts.size).toBe(5);
    for (const count of counts.values()) expect(count).toBe(2);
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

  it('前 5 波配置完整，推进刷怪后可正常结束波次', () => {
    expect(MVP_WAVES).toHaveLength(5);
    const wave1 = MVP_WAVES[0];
    const state = createWaveState(wave1);
    const spawned = stepWaveSpawns(state, wave1, 1500, 0, 200);
    expect(spawned.length).toBeGreaterThan(0);
    stepWaveSpawns(state, wave1, wave1.durationMs, 0, 200);
    expect(isWaveFinished(state)).toBe(true);
  });
});
