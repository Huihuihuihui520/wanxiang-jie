import { describe, expect, it } from 'vitest';
import { MASTER_SKILLS } from '../../src/data/sectMaster';
import { createMasterState, stepMaster } from '../../src/systems/masterSkills';
import { createRng } from '../../src/systems/rng';

const master = { x: 120, y: -30 };
const player = { x: 500, y: 600 };

describe('掌门技能', () => {
  it('首次等满三秒，按剑落、剑环、剑雨循环，重置完整冷却', () => {
    const rng = createRng(42);
    let result = stepMaster(createMasterState(), 2999, master, player, rng, MASTER_SKILLS);
    expect(result.casts).toEqual([]);
    result = stepMaster(result.state, 1, master, player, rng, MASTER_SKILLS);
    expect(result.casts).toEqual([{ ...player, radius: 130, telegraphMs: 1000, damage: 25, skillId: 'fall' }]);
    for (const [id, count] of [['ring', 8], ['rain', 5], ['fall', 1]] as const) {
      result = stepMaster(result.state, 3000, master, player, rng, MASTER_SKILLS);
      expect(result.casts).toHaveLength(count);
      expect(result.casts.every(cast => cast.skillId === id)).toBe(true);
      expect(result.state.cooldownMs).toBe(3000);
    }
  });
  it('剑环相位为零，八点等分且距掌门二百二十', () => {
    const { casts } = stepMaster({ cooldownMs: 0, nextSkill: 1 }, 0, master, player, createRng(1));
    expect(casts).toHaveLength(8);
    casts.forEach((cast, i) => {
      expect(cast.x).toBeCloseTo(master.x + Math.cos(i * Math.PI / 4) * 220);
      expect(cast.y).toBeCloseTo(master.y + Math.sin(i * Math.PI / 4) * 220);
      expect(Math.hypot(cast.x - master.x, cast.y - master.y)).toBeCloseTo(220);
      expect(cast).toMatchObject({ radius: 80, telegraphMs: 1200, damage: 20 });
    });
  });
  it('剑雨五点均在主角三百半径内，固定种子复现', () => {
    const state = { cooldownMs: 0, nextSkill: 2 };
    const run = () => stepMaster(state, 0, master, player, createRng(123));
    const result = run();
    expect(result).toEqual(run());
    expect(result.casts).toHaveLength(5);
    for (const cast of result.casts) {
      expect(Math.hypot(cast.x - player.x, cast.y - player.y)).toBeLessThanOrEqual(300);
      expect(cast).toMatchObject({ radius: 90, telegraphMs: 900, damage: 18 });
    }
  });
  it('一万毫秒跳帧只施放一次且不积攒冷却', () => {
    const result = stepMaster(createMasterState(), 10000, master, player, createRng(1));
    expect(result.casts).toHaveLength(1);
    expect(result.state).toEqual({ cooldownMs: 3000, nextSkill: 1 });
    expect(stepMaster(result.state, 0, master, player, createRng(1)).casts).toEqual([]);
  });
  it('输入状态和坐标均不可变，冷却使用传入表格', () => {
    const state = Object.freeze(createMasterState());
    const m = Object.freeze({ ...master });
    const p = Object.freeze({ ...player });
    stepMaster(state, 3000, m, p, createRng(1));
    expect(state).toEqual(createMasterState());
    const table = { ...MASTER_SKILLS, castIntervalMs: 1234 };
    expect(createMasterState(table).cooldownMs).toBe(1234);
    expect(stepMaster({ cooldownMs: 0, nextSkill: 0 }, 0, m, p, createRng(1), table).state.cooldownMs).toBe(1234);
  });
});
