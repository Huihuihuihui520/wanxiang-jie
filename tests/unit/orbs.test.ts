import { describe, expect, it } from 'vitest';
import { farthestAliveIndex, orbScale } from '../../src/systems/orbs';

describe('灵气珠回收', () => {
  it('返回离主角最远的存活灵气珠', () => {
    const orbs = [
      { x: 10, y: 0, alive: true },
      { x: 500, y: 0, alive: true },
      { x: 200, y: 0, alive: true },
    ];
    expect(farthestAliveIndex(orbs, 0, 0)).toBe(1);
  });

  it('忽略已被拾取的灵气珠', () => {
    const orbs = [
      { x: 10, y: 0, alive: true },
      { x: 999, y: 0, alive: false },
    ];
    expect(farthestAliveIndex(orbs, 0, 0)).toBe(0);
  });

  it('没有存活灵气珠时返回 -1', () => {
    expect(farthestAliveIndex([{ x: 1, y: 1, alive: false }], 0, 0)).toBe(-1);
  });

  it('数值越大显示越大，封顶 2 倍', () => {
    expect(orbScale(1)).toBe(1);
    expect(orbScale(3)).toBeCloseTo(1.2);
    expect(orbScale(100)).toBe(2);
  });
});
