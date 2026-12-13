import { describe, expect, it } from 'vitest';
import { ARTIFACTS } from '../../src/data/artifacts';
import { PLAYER_BASE } from '../../src/data/shop';
import { ENEMY_DEFS, MVP_WAVES } from '../../src/data/waves';
import { createWaveState, isWaveFinished, stepWaveSpawns } from '../../src/systems/wave';

describe('法宝与波次配置校验', () => {
  it('阶段 1.6 收录 16 件无属性绑定法宝，覆盖至少 9 种技能形态', () => {
    expect(ARTIFACTS).toHaveLength(16);
    const ids = new Set(ARTIFACTS.map((a) => a.id));
    expect(ids.size).toBe(16);

    const forms = new Set(ARTIFACTS.map((a) => a.form));
    expect(forms.size).toBeGreaterThanOrEqual(9);
    for (const a of ARTIFACTS) {
      expect(a.basePrice).toBeGreaterThanOrEqual(15);
      expect(a.basePrice).toBeLessThanOrEqual(18);
    }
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

  it('10 波试玩配置完整（含玄甲龟妖），推进刷怪后可正常结束波次', () => {
    expect(MVP_WAVES).toHaveLength(10);
    expect(ENEMY_DEFS.tank.hp).toBeGreaterThan(ENEMY_DEFS.grunt.hp);
    const wave1 = MVP_WAVES[0];
    const state = createWaveState(wave1);
    const spawned = stepWaveSpawns(state, wave1, 1500, 0, 200);
    expect(spawned.length).toBeGreaterThan(0);
    stepWaveSpawns(state, wave1, wave1.durationMs, 0, 200);
    expect(isWaveFinished(state)).toBe(true);
  });
});
