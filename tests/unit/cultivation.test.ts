import { describe, expect, it } from 'vitest';
import { ORB_VALUE_GROWTH } from '../../src/data/cultivation';
import { addXp, orbValueMultiplier, progressRatio, xpToNext } from '../../src/systems/cultivation';

const curve = { base: 5, linear: 6, quadratic: 0.6 };

describe('周天升级', () => {
  it('第 1 周天需要 base 点灵气', () => {
    expect(xpToNext(1, curve)).toBe(5);
  });

  it('所需灵气随周天递增', () => {
    for (let lv = 1; lv < 30; lv++) {
      expect(xpToNext(lv + 1, curve)).toBeGreaterThan(xpToNext(lv, curve));
    }
  });

  it('灵气不足时不升级', () => {
    expect(addXp({ level: 1, xp: 0 }, 4, curve)).toEqual({ state: { level: 1, xp: 4 }, gained: 0 });
  });

  it('刚好满槽时升 1 周天，余量清零', () => {
    expect(addXp({ level: 1, xp: 0 }, 5, curve)).toEqual({ state: { level: 2, xp: 0 }, gained: 1 });
  });

  it('一次获得大量灵气可连升多级并保留余量', () => {
    // 1→2 需 5，2→3 需 12（5+6+0.6 四舍五入），共 17
    const r = addXp({ level: 1, xp: 0 }, 20, curve);
    expect(r.gained).toBe(2);
    expect(r.state).toEqual({ level: 3, xp: 3 });
  });

  it('进度比例', () => {
    expect(progressRatio({ level: 1, xp: 2 }, curve)).toBeCloseTo(0.4);
  });
});

describe('灵气珠价值随时间增长', () => {
  it('开局为 1 倍，第 N 分钟为 1 + perMin × N 倍，按连续时间计算', () => {
    expect(orbValueMultiplier(0, 0.15)).toBe(1);
    expect(orbValueMultiplier(600_000, 0.15)).toBeCloseTo(2.5);
    expect(orbValueMultiplier(90_000, 0.2)).toBeCloseTo(1.3);
  });

  it('负时间按 0 处理，正式表数值与设计一致', () => {
    expect(orbValueMultiplier(-1000, 0.15)).toBe(1);
    expect(ORB_VALUE_GROWTH.perMin).toBe(0.15);
  });
});
