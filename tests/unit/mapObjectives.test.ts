import { describe, expect, it } from 'vitest';
import { LIMITS } from '../../src/config/limits';
import { MAP_OBJECTIVES } from '../../src/data/run';
import { activateArray, dueObjectives, killXpMultiplier, objectiveGuardKill, objectivePosition, tickVein } from '../../src/systems/mapObjectives';
import { createRng } from '../../src/systems/rng';

describe('地图目标生成', () => {
  const world = { width: 5760, height: 10240 };
  const range = MAP_OBJECTIVES.spawn;

  it('生成距离为 600～900，区域在世界内，靠边时仍保持距离', () => {
    for (const player of [{ x: 2880, y: 5120 }, { x: 16, y: 16 }, { x: 5744, y: 10224 }]) {
      const rng = createRng(74);
      for (let i = 0; i < 100; i++) {
        const point = objectivePosition(player, 220, [], rng, range, world)!;
        expect(point).not.toBeNull();
        expect(Math.hypot(point.x - player.x, point.y - player.y)).toBeGreaterThanOrEqual(600 - 1e-9);
        expect(Math.hypot(point.x - player.x, point.y - player.y)).toBeLessThanOrEqual(900 + 1e-9);
        expect(point.x).toBeGreaterThanOrEqual(220);
        expect(point.x).toBeLessThanOrEqual(world.width - 220);
        expect(point.y).toBeGreaterThanOrEqual(220);
        expect(point.y).toBeLessThanOrEqual(world.height - 220);
      }
    }
  });

  it('不与已有目标重叠；候选全被占据时返回 null', () => {
    const player = { x: 2000, y: 2000 };
    const areas = [{ x: 2600, y: 2000, radius: 220 }];
    const point = objectivePosition(player, 160, areas, createRng(10), range, world)!;
    expect(Math.hypot(point.x - areas[0].x, point.y - areas[0].y)).toBeGreaterThanOrEqual(380);
    expect(objectivePosition(player, 160, areas, () => 0, range, world)).toBeNull();
  });

  it('随机数注入可复现；时间表按游标补发且容量不超过硬上限', () => {
    const args = [{ x: 2000, y: 2000 }, 160, []] as const;
    expect(objectivePosition(...args, createRng(74), range, world))
      .toEqual(objectivePosition(...args, createRng(74), range, world));
    expect(dueObjectives(MAP_OBJECTIVES.schedule, 0, 239999)).toEqual([]);
    expect(dueObjectives(MAP_OBJECTIVES.schedule, 0, 240000)).toEqual([0]);
    expect(dueObjectives(MAP_OBJECTIVES.schedule, 4, 720000)).toEqual([4, 5, 6]);
    expect(MAP_OBJECTIVES.spawn.maxActive).toBeLessThanOrEqual(LIMITS.maxMapObjectives);
  });
});

describe('地图目标时间边界', () => {
  it('阵外击杀不计守卫，第 15 杀开启后不再续时；护宝阵第 20 杀仅结算一次', () => {
    const initial = { guardsLeft: 15, activeUntilMs: 0, claimed: false };
    expect(objectiveGuardKill(initial, 'array', false, 1000, 30000).state).toBe(initial);
    let array = initial;
    for (let i = 0; i < 14; i++) array = objectiveGuardKill(array, 'array', true, 1000, 30000).state;
    expect(array).toEqual({ ...initial, guardsLeft: 1 });
    array = objectiveGuardKill(array, 'array', true, 1000, 30000).state;
    expect(array.activeUntilMs).toBe(31000);
    expect(objectiveGuardKill(array, 'array', true, 40000, 30000).state).toBe(array);
    let vault = { ...initial, guardsLeft: 20 };
    let rewards = 0;
    for (let i = 0; i < 40; i++) {
      const result = objectiveGuardKill(vault, 'vault', true, 1000, 30000);
      vault = result.state;
      rewards += Number(result.reward);
      if (i === 18) expect(vault).toMatchObject({ guardsLeft: 1, claimed: false });
    }
    expect(vault).toMatchObject({ guardsLeft: 0, claimed: true });
    expect(rewards).toBe(1);
    expect(initial).toEqual({ guardsLeft: 15, activeUntilMs: 0, claimed: false });
  });

  it('阵法开启前与到期时无增益；重叠阵只给一次倍率', () => {
    const active = activateArray(1000, 30000);
    expect(killXpMultiplier([{ activeUntilMs: 0 }], [true], 1000, 1.5)).toBe(1);
    expect(killXpMultiplier([active, active], [true, true], 30999, 1.5)).toBe(1.5);
    expect(killXpMultiplier([active], [true], 31000, 1.5)).toBe(1);
  });

  it('灵脉分帧结算等于总时间，最后一帧只给剩余储量', () => {
    let state = { left: 600 };
    let total = 0;
    for (let i = 0; i < 1001; i++) {
      const result = tickVein(state, true, 50, 12);
      state = result.state;
      total += result.xp;
    }
    expect(total).toBeCloseTo(600, 8);
    expect(state.left).toBe(0);
    expect(tickVein(state, true, 1000, 12).xp).toBe(0);
  });
});
