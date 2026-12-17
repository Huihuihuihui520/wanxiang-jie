import { describe, expect, it } from 'vitest';
import { ARENA } from '../../src/config/arena';
import { LIMITS } from '../../src/config/limits';
import { ENEMY_DEFS } from '../../src/data/wavesData';
import {
  buildBossHudInfo,
  createThunderPillar,
  createTribulationRuntime,
  stepHornKing,
  stepThunderLord,
  stepThunderPillar,
  stepTwinYang,
  stepTwinYin,
  TRIBULATION_PARAMS,
  triggerTwinEnrage,
  type TribBossStepInput,
} from '../../src/systems/tribulationBoss';

function makeInput(overrides: Partial<TribBossStepInput> = {}): TribBossStepInput {
  return {
    x: ARENA.centerX,
    y: ARENA.centerY - 220,
    radius: 28,
    speed: 96,
    rt: createTribulationRuntime(),
    dtMs: 20,
    dt: 0.02,
    px: ARENA.centerX,
    py: ARENA.centerY + 120,
    playerRadius: 16,
    moveScale: 1,
    bounds: ARENA,
    ...overrides,
  };
}

describe('v3.1 Step 9：W4/W9/W14 三大渡劫 Boss 纯逻辑与 HUD 汇总', () => {
  it('W4 赤角妖王：预警严格 >= 700ms，三连冲锋后发射 8 向碎石弹幕，撞墙触发 1.2s 晕眩破绽', () => {
    const rt = createTribulationRuntime();
    rt.timerMs = TRIBULATION_PARAMS.hornKing.cooldownMs - 10;
    const warnStart = stepHornKing(makeInput({ rt, dtMs: 20, dt: 0.02 }));
    expect(warnStart.telegraphAction).toBe('start_line');
    expect(rt.state).toBe('telegraph');

    // 650ms 时仍处于红光预警，不得提前冲锋
    const midWarn = stepHornKing(makeInput({ rt, dtMs: 650, dt: 0.65 }));
    expect(rt.state).toBe('telegraph');
    expect(midWarn.telegraphAction).toBe('none');

    // 满 700ms 进入首次冲锋
    const startCharge = stepHornKing(makeInput({ rt, dtMs: 50, dt: 0.05 }));
    expect(rt.state).toBe('charge');
    expect(startCharge.telegraphAction).toBe('end');

    // 在开阔场地跑完 3 连冲锋，收招释放 8 向碎石弹幕
    let x = ARENA.centerX;
    let y = ARENA.centerY;
    let gravelCount = 0;
    let completedCharges = 0;
    for (let i = 0; i < 400; i++) {
      const prevState = rt.state;
      const out = stepHornKing(makeInput({ x, y, rt, px: ARENA.centerX, py: ARENA.centerY - 260, dtMs: 50, dt: 0.05 }));
      x = out.x;
      y = out.y;
      if (prevState === 'charge' && rt.state !== 'charge') completedCharges += 1;
      gravelCount += out.bullets.length;
      if (gravelCount > 0) break;
    }
    expect(completedCharges).toBe(3);
    expect(gravelCount).toBe(8);

    // 贴墙冲锋触发撞墙 1200ms 晕眩破绽，期间保持静止并在 1200ms 后恢复追击
    const wallRt = createTribulationRuntime();
    wallRt.state = 'charge';
    wallRt.chargeDirX = 0;
    wallRt.chargeDirY = -1;
    wallRt.chargeLeft = 300;
    const crash = stepHornKing(makeInput({ x: ARENA.centerX, y: ARENA.top + 30, rt: wallRt, dtMs: 50, dt: 0.05 }));
    expect(crash.wallStunTriggered).toBe(true);
    expect(wallRt.state).toBe('stunned');
    expect(wallRt.stunRemainingMs).toBe(1200);

    const duringStun = stepHornKing(makeInput({ x: crash.x, y: crash.y, rt: wallRt, dtMs: 600, dt: 0.6 }));
    expect(duringStun.x).toBe(crash.x);
    expect(duringStun.y).toBe(crash.y);
    expect(wallRt.state).toBe('stunned');

    stepHornKing(makeInput({ x: crash.x, y: crash.y, rt: wallRt, dtMs: 600, dt: 0.6 }));
    expect(wallRt.state).toBe('chase');
  });

  it('W9 天雷阵主：法柱 6s 生命周期与 1.2s 旋转 4 向弹幕，且 >= 750ms 红圈预警瞬移 + 6 向雷弹', () => {
    // 1. 雷纹法柱旋转弹幕与 6s 过期
    const pillar = createThunderPillar(ARENA.centerX, ARENA.centerY, 0);
    const volley1 = stepThunderPillar(pillar, 1200);
    expect(volley1).toHaveLength(4);
    const firstAngle = Math.atan2(volley1[0].dirY, volley1[0].dirX);

    const volley2 = stepThunderPillar(pillar, 1200);
    expect(volley2).toHaveLength(4);
    const secondAngle = Math.atan2(volley2[0].dirY, volley2[0].dirX);
    expect(secondAngle - firstAngle).toBeCloseTo(TRIBULATION_PARAMS.thunderLord.pillarRotateStepRad);

    stepThunderPillar(pillar, 3600);
    expect(pillar.active).toBe(false);

    // 2. 法柱同屏上限 3 座约束 + 750ms 红圈预警瞬移 + 6 向雷弹
    const rt = createTribulationRuntime();
    rt.pillarTimerMs = TRIBULATION_PARAMS.thunderLord.pillarCooldownMs - 10;
    const capped = stepThunderLord(makeInput({ rt, radius: 30, speed: 84, dtMs: 20, dt: 0.02 }), LIMITS.maxThunderPillars);
    expect(capped.spawnPillar).toBeNull();

    rt.pillarTimerMs = TRIBULATION_PARAMS.thunderLord.pillarCooldownMs - 10;
    rt.timerMs = TRIBULATION_PARAMS.thunderLord.teleportCooldownMs - 10;
    const prep = stepThunderLord(makeInput({ rt, radius: 30, speed: 84, dtMs: 20, dt: 0.02 }), 1);
    expect(prep.spawnPillar).not.toBeNull();
    expect(prep.telegraphAction).toBe('start_circle');
    expect(rt.state).toBe('telegraph');

    const earlyWarn = stepThunderLord(makeInput({ rt, radius: 30, dtMs: 700, dt: 0.7 }), 1);
    expect(rt.state).toBe('telegraph');
    expect(earlyWarn.bullets).toHaveLength(0);

    const blink = stepThunderLord(makeInput({ rt, radius: 30, dtMs: 60, dt: 0.06 }), 1);
    expect(rt.state).toBe('chase');
    expect(blink.telegraphAction).toBe('end');
    expect(blink.bullets).toHaveLength(6);
  });

  it('W14 阴阳双煞：阳煞冲砸、阴煞 5 发扇弹与瞬移，独存狂暴（移速+35%、CD-30%、弹幕+2）', () => {
    const yangRt = createTribulationRuntime();
    yangRt.yangNextSkill = 'slam';
    yangRt.timerMs = TRIBULATION_PARAMS.twinFiends.yangSkillCdMs - 10;
    const slamPrep = stepTwinYang(makeInput({ rt: yangRt, radius: 26, speed: 98, px: ARENA.centerX, py: ARENA.centerY - 220, dtMs: 20, dt: 0.02 }));
    expect(slamPrep.telegraphAction).toBe('start_circle');
    stepTwinYang(makeInput({ rt: yangRt, radius: 26, dtMs: 700, dt: 0.7 }));
    expect(yangRt.state).toBe('telegraph');
    const slamHit = stepTwinYang(makeInput({ rt: yangRt, radius: 26, px: ARENA.centerX, py: ARENA.centerY - 200, dtMs: 60, dt: 0.06 }));
    expect(slamHit.directDamage).toBe(TRIBULATION_PARAMS.twinFiends.yangSlamDamage);
    expect(slamHit.bullets).toHaveLength(4);

    expect(triggerTwinEnrage(yangRt)).toBe(true);
    expect(triggerTwinEnrage(yangRt)).toBe(false);
    yangRt.yangNextSkill = 'slam';
    yangRt.timerMs = Math.round(TRIBULATION_PARAMS.twinFiends.yangSkillCdMs * 0.7) - 5;
    stepTwinYang(makeInput({ rt: yangRt, radius: 26, speed: 98, dtMs: 10, dt: 0.01 }));
    expect(yangRt.state).toBe('telegraph');
    const enragedSlam = stepTwinYang(makeInput({ rt: yangRt, radius: 26, dtMs: 750, dt: 0.75 }));
    expect(enragedSlam.bullets).toHaveLength(6);

    const yinRt = createTribulationRuntime();
    yinRt.yinShootTimerMs = TRIBULATION_PARAMS.twinFiends.yinFanCdMs - 10;
    const normalFan = stepTwinYin(makeInput({ rt: yinRt, radius: 26, speed: 90, dtMs: 20, dt: 0.02 }));
    expect(normalFan.bullets).toHaveLength(5);

    const baseMove = stepTwinYin(makeInput({ x: ARENA.centerX, y: ARENA.centerY - 400, rt: createTribulationRuntime(), radius: 26, speed: 90, dtMs: 1000, dt: 1 }));
    const enragedRt = createTribulationRuntime();
    triggerTwinEnrage(enragedRt);
    const fastMove = stepTwinYin(makeInput({ x: ARENA.centerX, y: ARENA.centerY - 400, rt: enragedRt, radius: 26, speed: 90, dtMs: 1000, dt: 1 }));
    expect((fastMove.y - (ARENA.centerY - 400)) / (baseMove.y - (ARENA.centerY - 400))).toBeCloseTo(1.35, 2);

    enragedRt.yinShootTimerMs = Math.round(TRIBULATION_PARAMS.twinFiends.yinFanCdMs * 0.7) - 5;
    const enragedFan = stepTwinYin(makeInput({ rt: enragedRt, radius: 26, speed: 90, dtMs: 10, dt: 0.01 }));
    expect(enragedFan.bullets).toHaveLength(7);
  });

  it('Boss HUD 兼容双煞血量汇总、独存狂暴标签与赤角妖王晕眩破绽状态', () => {
    const twinTotalMax = ENEMY_DEFS.boss_twin_yang.hp + ENEMY_DEFS.boss_twin_yin.hp;
    const both = buildBossHudInfo([
      { kind: 'boss_twin_yang', name: '阳煞·裂岳', hp: 5000, maxHp: 5800, phase: 1, enraged: false },
      { kind: 'boss_twin_yin', name: '阴煞·蚀魂', hp: 4200, maxHp: 5800, phase: 1, enraged: false },
    ], twinTotalMax);
    expect(both).toEqual({
      name: '阴阳双煞',
      hp: 9200,
      maxHp: 11600,
      phase: 1,
      detail: '阳 5000 · 阴 4200',
      aliveCount: 2,
      totalCount: 2,
      enraged: false,
    });

    const single = buildBossHudInfo([
      { kind: 'boss_twin_yin', name: '阴煞·蚀魂', hp: 3100, maxHp: 5800, phase: 2, enraged: true },
    ], twinTotalMax);
    expect(single?.aliveCount).toBe(1);
    expect(single?.maxHp).toBe(11600);
    expect(single?.phase).toBe(2);
    expect(single?.enraged).toBe(true);
    expect(single?.detail).toContain('狂暴');

    const stunnedHorn = buildBossHudInfo([
      { kind: 'boss_horn_king', name: '赤角妖王', hp: 800, maxHp: 1100, phase: 1, stunned: true },
    ], twinTotalMax);
    expect(stunnedHorn?.detail).toBe('晕眩破绽');
  });
});
