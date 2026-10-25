import { describe, expect, it } from 'vitest';
import { payHpCost } from '../../src/systems/recovery';

describe('主动消耗气血（血涌代价）', () => {
  it('按申请量扣除', () => {
    expect(payHpCost(100, 3)).toBe(3);
  });

  it('至少保留 1 点气血，不会因代价致死', () => {
    expect(payHpCost(2, 5)).toBe(1);
    expect(payHpCost(1, 5)).toBe(0);
    expect(payHpCost(0.5, 5)).toBe(0);
  });

  it('非正数或非有限值不扣血', () => {
    expect(payHpCost(100, 0)).toBe(0);
    expect(payHpCost(100, -3)).toBe(0);
    expect(payHpCost(100, Number.NaN)).toBe(0);
    expect(payHpCost(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
