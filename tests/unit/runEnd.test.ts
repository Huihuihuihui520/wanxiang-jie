import { describe, expect, it } from 'vitest';
import { DOMAIN_LORD, RECKONING, SETTLEMENT } from '../../src/data/runEnd';
import { computeSettlement, domainLordDue, runOutcome, upcomingWarning } from '../../src/systems/runEnd';

describe('终局时序', () => {
  it('十五分钟生成一次主宰', () => {
    expect(DOMAIN_LORD).toEqual({ appearsAtMs: 900000, enemyId: 'domain_lord', spawnDistance: 520, warnBeforeMs: 30000 });
    expect(domainLordDue(899999, false)).toBe(false);
    expect(domainLordDue(900000, false)).toBe(true);
    expect(domainLordDue(999999, true)).toBe(false);
    expect(domainLordDue(100, false, { appearsAtMs: 100 })).toBe(true);
  });
  it('通关优先于清算，清算精确到二十分钟', () => {
    expect(RECKONING).toEqual({ atMs: 1200000, warnBeforeMs: 60000 });
    expect(runOutcome(1199999, false)).toBeNull();
    expect(runOutcome(1200000, false)).toBe('reckoning');
    expect(runOutcome(1200000, true)).toBe('cleared');
    expect(runOutcome(0, true)).toBe('cleared');
    expect(runOutcome(100, false, { atMs: 100 })).toBe('reckoning');
  });
  it('十四分三十秒和十九分钟预告，左开右闭且相邻帧不重复', () => {
    expect(upcomingWarning(869998, 869999)).toBeNull();
    expect(upcomingWarning(869999, 870000)).toBe('domainLord');
    expect(upcomingWarning(870000, 870001)).toBeNull();
    expect(upcomingWarning(1139999, 1140000)).toBe('reckoning');
    expect(upcomingWarning(1140000, 1140001)).toBeNull();
    expect(upcomingWarning(870000, 870000)).toBeNull();
    expect(upcomingWarning(0, 1200000)).toBe('reckoning');
  });
  it('预告使用传入表格', () => {
    const cfg = { domainLord: { appearsAtMs: 100, warnBeforeMs: 20 }, reckoning: { atMs: 200, warnBeforeMs: 30 } };
    expect(upcomingWarning(79, 80, cfg)).toBe('domainLord');
    expect(upcomingWarning(169, 170, cfg)).toBe('reckoning');
  });
});

describe('悟道点结算', () => {
  it('十五分五十九秒、一宗门、三次雷劫且通关合计 109', () => {
    expect(SETTLEMENT).toEqual({ perMinute: 2, perSect: 15, perTribulation: 8, clearBonus: 40 });
    expect(computeSettlement({ survivedMs: 959000, sectsCleared: 1, tribulationsPassed: 3, cleared: true })).toEqual({
      total: 109, lines: [
        { label: '存活', value: 30 }, { label: '宗门', value: 15 },
        { label: '元婴雷劫', value: 24 }, { label: '通关', value: 40 },
      ],
    });
  });
  it.each([-1, NaN, Infinity, -Infinity])('异常输入 %s 按零处理，四行保留', value => {
    const result = computeSettlement({ survivedMs: value, sectsCleared: value, tribulationsPassed: value, cleared: false });
    expect(result.total).toBe(0);
    expect(result.lines.map(line => line.value)).toEqual([0, 0, 0, 0]);
  });
  it('存活分钟向下取整并采用传入公式', () => {
    const input = Object.freeze({ survivedMs: 59999, sectsCleared: 0, tribulationsPassed: 0, cleared: false });
    expect(computeSettlement(input).total).toBe(0);
    expect(computeSettlement({ ...input, survivedMs: 60000 }).total).toBe(2);
    expect(computeSettlement({ ...input, survivedMs: 120000, sectsCleared: 1, tribulationsPassed: 1, cleared: true },
      { perMinute: 3, perSect: 4, perTribulation: 5, clearBonus: 6 }).total).toBe(21);
  });
});
