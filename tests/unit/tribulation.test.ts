import { describe, expect, it } from 'vitest';
import { ALL_ENEMIES, ENEMY_HEART_DEMON, SPAWN_TABLE } from '../../src/data/enemies';
import { INNATE_BLESSINGS, TRIBULATION } from '../../src/data/tribulation';
import { createRng } from '../../src/systems/rng';
import { rollBlessings, strikesForWave, tribulationAt } from '../../src/systems/tribulation';

describe('心魔劫时间与落雷', () => {
  const at = (ms: number) => tribulationAt(ms, TRIBULATION.startsAtMs, TRIBULATION.durationMs);
  it.each([0, 239_999, 270_000, 479_999, 510_000, 719_999, 750_000])('%i 毫秒不在心魔劫内', (ms) => {
    expect(at(ms)).toBeNull();
  });
  it.each([0, 1, 2])('第 %i 次的起点、倒计时和终点', (index) => {
    const start = TRIBULATION.startsAtMs[index];
    expect(at(start)).toEqual({ index, remainingMs: 30_000 });
    expect(at(start + 29_999)).toEqual({ index, remainingMs: 1 });
    expect(at(start + 30_000)).toBeNull();
    expect(strikesForWave(index, TRIBULATION.lightning)).toBe(3 + index * 2);
  });
  it('心魔只由劫生成、注册纹理且不掉宝箱', () => {
    expect(ALL_ENEMIES).toContain(ENEMY_HEART_DEMON);
    expect(SPAWN_TABLE.some((entry) => entry.def.id === ENEMY_HEART_DEMON.id)).toBe(false);
    expect(ENEMY_HEART_DEMON.dropsChest).not.toBe(true);
  });
});

describe('先天词条抽取', () => {
  it('不重复、不抽已获得项，不修改原始数据', () => {
    const before = [...INNATE_BLESSINGS];
    const owned = ['innate_sword'];
    const result = rollBlessings(INNATE_BLESSINGS, owned, createRng(29), 3);
    expect(result).toHaveLength(3);
    expect(new Set(result.map((b) => b.id)).size).toBe(3);
    expect(result.every((b) => !owned.includes(b.id))).toBe(true);
    expect(INNATE_BLESSINGS).toEqual(before);
    expect(owned).toEqual(['innate_sword']);
  });
  it('固定种子可复现，最多三项，剩余不足时全部返回', () => {
    expect(rollBlessings(INNATE_BLESSINGS, [], createRng(29), 99)).toEqual(
      rollBlessings(INNATE_BLESSINGS, [], createRng(29), 3),
    );
    const last = INNATE_BLESSINGS.length - 1;
    expect(rollBlessings(INNATE_BLESSINGS, INNATE_BLESSINGS.slice(0, last).map((b) => b.id), createRng(1), 3))
      .toEqual([INNATE_BLESSINGS[last]]);
    expect(rollBlessings(INNATE_BLESSINGS, INNATE_BLESSINGS.map((b) => b.id), createRng(1), 3)).toEqual([]);
  });
  it('零选项、空池和重复定义不会产生额外奖励', () => {
    expect(rollBlessings(INNATE_BLESSINGS, [], createRng(1), 0)).toEqual([]);
    expect(rollBlessings([], [], createRng(1), 3)).toEqual([]);
    expect(rollBlessings([INNATE_BLESSINGS[0], INNATE_BLESSINGS[0]], [], createRng(1), 3)).toHaveLength(1);
  });
});
