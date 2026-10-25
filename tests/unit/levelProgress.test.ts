import { describe, expect, it } from 'vitest';
import { ENEMY_DEMON_DISCIPLE, SPAWN_CURVE } from '../../src/data/enemies';
import { KILL_XP_GROWTH_PER_MIN, XP_TO_NEXT } from '../../src/data/progression';
import { spawnBatchSize, spawnIntervalMs } from '../../src/systems/spawn';
import {
  addXp, completeTribulation, createProgress, killXp, progressLabel, realmOfLevel,
} from '../../src/systems/progression';

// 测试用修为表：每级 10
const TABLE = Array(39).fill(10);

describe('v4 修为入账', () => {
  it('一次升多级，溢出不丢；进入新境界时给出突破事件', () => {
    const r = addXp({ level: 9, xp: 5, held: 0, ready: false }, 25, TABLE);
    expect(r.state.level).toBe(12);
    expect(r.state.xp).toBe(0);
    expect(r.levelsGained).toBe(3);
    expect(r.realmsEntered).toEqual(['zhuji']);
  });

  it('金丹十层填满后停在圆满并暂存，后续修为继续暂存', () => {
    const r = addXp({ level: 29, xp: 0, held: 0, ready: false }, 27, TABLE);
    expect(r.state).toEqual({ level: 30, xp: 10, held: 7, ready: true });
    expect(r.becameReady).toBe(true);
    expect(r.levelsGained).toBe(1);
    const more = addXp(r.state, 100, TABLE);
    expect(more.state.held).toBe(107);
    expect(more.levelsGained).toBe(0);
  });

  it('渡劫成功进入元婴一层，暂存修为统一入账', () => {
    const r = completeTribulation({ level: 30, xp: 10, held: 25, ready: true }, TABLE);
    expect(r.state.level).toBe(33);
    expect(r.state.xp).toBe(5);
    expect(r.levelsGained).toBe(3);
    expect(r.realmsEntered).toEqual(['yuanying']);
  });

  it('未圆满不能渡劫', () => {
    expect(() => completeTribulation(createProgress(), TABLE)).toThrow();
  });

  it('40 级封顶，不再累积', () => {
    const r = addXp({ level: 39, xp: 0, held: 0, ready: false }, 1000, TABLE);
    expect(r.state.level).toBe(40);
    expect(r.state.xp).toBe(0);
    expect(addXp(r.state, 50, TABLE).state).toEqual(r.state);
    expect(progressLabel(r.state)).toBe('元婴十层·本局修为已满');
  });

  it('境界与显示', () => {
    expect([1, 10, 11, 20, 21, 30, 31, 40].map(realmOfLevel)).toEqual(
      ['lianqi', 'lianqi', 'zhuji', 'zhuji', 'jindan', 'jindan', 'yuanying', 'yuanying']);
    expect(progressLabel({ level: 13, xp: 0, held: 0, ready: false })).toBe('筑基三层');
    expect(progressLabel({ level: 30, xp: 10, held: 0, ready: true })).toBe('金丹圆满·可引劫');
  });

  it('击杀修为随时间增长', () => {
    expect(killXp(2, 0)).toBe(2);
    expect(killXp(2, 10 * 60_000)).toBeCloseTo(2 * (1 + 10 * KILL_XP_GROWTH_PER_MIN));
  });
});

/**
 * 节奏估算（已确认目标：约 3 分钟筑基、7 分钟金丹、12 分钟金丹圆满）。
 * 假设：每秒击杀 = min(刷怪速度, (1.5 + 3 × 分钟) ÷ 2)，每只修为按魔化弟子。这是占位模型，需真机试玩修正。
 * 2026-10-25 起普通怪约 2 击才死（原为一击），击杀能力按一半估算；刷怪数量减半、单只修为翻倍，节奏与之前一致。
 */
describe('v4 升级节奏估算', () => {
  function minutesToReach(level: number): number {
    let state = createProgress();
    const dtMs = 100;
    for (let t = 0; t < 20 * 60_000; t += dtMs) {
      const min = t / 60_000;
      const spawnPerSec = spawnBatchSize(t, SPAWN_CURVE) / (spawnIntervalMs(t, SPAWN_CURVE) / 1000);
      const kills = Math.min(spawnPerSec, (1.5 + 3 * min) / 2) * (dtMs / 1000);
      state = addXp(state, kills * killXp(ENEMY_DEMON_DISCIPLE.xpValue, t), XP_TO_NEXT).state;
      if (state.level >= level || (level === 31 && state.ready)) return min;
    }
    return Infinity;
  }

  it.each([[11, 3], [21, 7], [31, 12]])('%i 级约在第 %i 分钟（±15%）', (level, target) => {
    const m = minutesToReach(level);
    expect(m).toBeGreaterThan(target * 0.85);
    expect(m).toBeLessThan(target * 1.15);
  });
});
