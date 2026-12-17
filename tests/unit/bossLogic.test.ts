import { describe, expect, it } from 'vitest';
import { ARENA } from '../../src/config/arena';
import { BOSS_PARAMS, createBossRuntime, stepBossBrain, type BossStepInput } from '../../src/systems/bossLogic';

function makeBossInput(overrides: Partial<BossStepInput> = {}): BossStepInput {
  return {
    x: ARENA.centerX,
    y: ARENA.top + 120,
    hp: 22000,
    maxHp: 22000,
    radius: 34,
    speed: 80,
    telegraphMs: BOSS_PARAMS.telegraphMs,
    chargeDistance: 440,
    chargeSpeed: 520,
    chargeWidth: 68,
    aiState: 'chase',
    aiTimerMs: 0,
    chargeDirX: 0,
    chargeDirY: 1,
    chargeLeft: 0,
    boss: createBossRuntime(),
    dtMs: 16,
    dt: 0.016,
    px: ARENA.centerX,
    py: ARENA.centerY,
    playerRadius: 16,
    moveScale: 1,
    bounds: ARENA,
    ...overrides,
  };
}

describe('v3.0 第 20 波「飞升大劫」双阶段 Boss 纯逻辑', () => {
  it('P1（>=50% 血量）周期发射 10 发弹幕圆环，杀招预警 >= 650ms 后红光冲锋且不越界', () => {
    const boss = createBossRuntime();
    let state = makeBossInput({ boss });
    let ringCount = 0;
    let sawTelegraph = false;
    let sawCharge = false;

    for (let i = 0; i < 360; i++) {
      const out = stepBossBrain(state);
      ringCount += out.bullets.length;
      if (out.telegraphAction === 'start_charge') sawTelegraph = true;
      if (out.aiState === 'charge') sawCharge = true;
      expect(out.x).toBeGreaterThanOrEqual(ARENA.left + state.radius);
      expect(out.x).toBeLessThanOrEqual(ARENA.right - state.radius);
      expect(out.y).toBeGreaterThanOrEqual(ARENA.top + state.radius);
      expect(out.y).toBeLessThanOrEqual(ARENA.bottom - state.radius);

      state = makeBossInput({
        ...state,
        x: out.x,
        y: out.y,
        aiState: out.aiState,
        aiTimerMs: out.aiTimerMs,
        chargeDirX: out.chargeDirX,
        chargeDirY: out.chargeDirY,
        chargeLeft: out.chargeLeft,
      });
    }

    expect(boss.phase).toBe(1);
    expect(ringCount).toBeGreaterThanOrEqual(BOSS_PARAMS.p1RingBullets);
    expect(sawTelegraph).toBe(true);
    expect(sawCharge).toBe(true);
  });

  it('严格在血量 < 50% 时切入 P2，伴生召唤瘴妖并触发 >= 0.65s 预警的激光扫射与命中节流', () => {
    const boss = createBossRuntime();
    // 恰好 50% 不触发 P2
    const exactHalf = stepBossBrain(makeBossInput({ boss, hp: 11000, maxHp: 22000 }));
    expect(boss.phase).toBe(1);
    expect(exactHalf.phaseChangedTo2).toBe(false);

    // 低于 50% 触发 P2，立即召唤瘴妖并切为 laser pending
    const enterP2 = stepBossBrain(makeBossInput({ boss, hp: 10900, maxHp: 22000, aiTimerMs: BOSS_PARAMS.p2SkillCdMs - 10 }));
    expect(boss.phase).toBe(2);
    expect(enterP2.phaseChangedTo2).toBe(true);
    expect(enterP2.summonShooterCount).toBe(BOSS_PARAMS.summonCount);
    expect(enterP2.telegraphAction).toBe('start_beam');
    expect(enterP2.aiState).toBe('telegraph');

    // 在预警未满 650ms 前不提前发射激光
    const midWarn = stepBossBrain(makeBossInput({
      boss,
      hp: 7400,
      aiState: 'telegraph',
      aiTimerMs: 600,
      dtMs: 40,
      chargeDirX: enterP2.chargeDirX,
      chargeDirY: enterP2.chargeDirY,
    }));
    expect(midWarn.aiState).toBe('telegraph');
    expect(midWarn.beamActive).toBe(false);

    // 预警满 750ms 后进入 beam_sweep，激光扫过正下方玩家时造成伤害且受 450ms 命中冷却节流
    const startBeam = stepBossBrain(makeBossInput({
      boss,
      hp: 7400,
      aiState: 'telegraph',
      aiTimerMs: 730,
      dtMs: 30,
      chargeDirX: 0,
      chargeDirY: 1,
    }));
    expect(startBeam.telegraphAction).toBe('end');
    expect(startBeam.aiState).toBe('beam_sweep');

    let hits = 0;
    let totalBeamDmg = 0;
    let cur = makeBossInput({
      boss,
      hp: 7400,
      aiState: 'beam_sweep',
      px: ARENA.centerX,
      py: ARENA.top + 320,
      dtMs: 50,
      dt: 0.05,
    });
    boss.beamStartAngle = Math.PI / 2 - BOSS_PARAMS.beamSweepArcRad / 2;
    boss.beamSweepDir = 1;
    boss.beamElapsedMs = 0;
    boss.beamHitCdMs = 0;

    for (let step = 0; step < 24; step++) {
      const out = stepBossBrain(cur);
      if (out.beamHitDamage > 0) {
        hits += 1;
        totalBeamDmg += out.beamHitDamage;
      }
      cur = makeBossInput({
        ...cur,
        aiState: out.aiState,
        aiTimerMs: out.aiTimerMs,
      });
      if (out.aiState === 'chase') break;
    }

    expect(hits).toBeGreaterThanOrEqual(1);
    expect(hits).toBeLessThanOrEqual(3);
    expect(totalBeamDmg).toBe(hits * BOSS_PARAMS.beamDamage);
  });
});
