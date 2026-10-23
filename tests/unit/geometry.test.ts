import { describe, expect, it } from 'vitest';
import { inCircle, inSector, orbitPositions } from '../../src/systems/geometry';

describe('环绕位置', () => {
  it('返回指定数量的点，所有点到中心的距离等于半径', () => {
    const points = orbitPositions(10, -20, 6, 80, 0.3);
    expect(points).toHaveLength(6);
    for (const p of points) expect(Math.hypot(p.x - 10, p.y + 20)).toBeCloseTo(80);
  });

  it('点均匀分布，相位整体旋转位置', () => {
    const points = orbitPositions(10, 20, 4, 30, Math.PI / 2);
    const expected = [{ x: 10, y: 50 }, { x: -20, y: 20 }, { x: 10, y: -10 }, { x: 40, y: 20 }];
    points.forEach((point, i) => {
      expect(point.x).toBeCloseTo(expected[i].x);
      expect(point.y).toBeCloseTo(expected[i].y);
    });
  });

  it('零个点返回空数组，单个点也应用相位', () => {
    expect(orbitPositions(1, 2, 0, 10, 0)).toEqual([]);
    expect(orbitPositions(1, 2, 1, 10, 0)).toEqual([{ x: 11, y: 2 }]);
  });
});

describe('扇形判定', () => {
  it('区分角度内外以及背面的目标', () => {
    expect(inSector(10, 20, 0, Math.PI / 2, 100, 60, 30, 5)).toBe(true);
    expect(inSector(10, 20, 0, Math.PI / 2, 100, 20, 70, 5)).toBe(false);
    expect(inSector(10, 20, 0, Math.PI / 2, 100, -40, 20, 5)).toBe(false);
  });

  it.each([1, -1])('正确处理朝向跨越 ±π（方向 %s）', (sign) => {
    const direction = sign * (Math.PI - 0.05);
    expect(inSector(0, 0, direction, 0.3, 100, -50, -sign * 2, 0)).toBe(true);
    expect(inSector(0, 0, direction, 0.3, 100, -50, -sign * 30, 0)).toBe(false);
  });

  it('考虑目标半径，包含边界，排除超出范围的目标', () => {
    expect(inSector(0, 0, 0, Math.PI / 2, 100, 110, 0, 10)).toBe(true);
    expect(inSector(0, 0, 0, Math.PI / 2, 100, 111, 0, 10)).toBe(false);
    expect(inSector(0, 0, 0, Math.PI, 100, 0, 50, 0)).toBe(true);
  });

  it('包含圆心，完整圆周允许任意朝向', () => {
    expect(inSector(5, 6, Math.PI, 0.2, 10, 5, 6, 0)).toBe(true);
    expect(inSector(0, 0, 8 * Math.PI, 2 * Math.PI, 10, -5, 0, 0)).toBe(true);
  });
});

describe('圆形判定', () => {
  it('包含内部、相切的目标圆，排除外部的目标圆', () => {
    expect(inCircle(10, 20, 10, 13, 24, 0)).toBe(true);
    expect(inCircle(10, 20, 10, 25, 20, 5)).toBe(true);
    expect(inCircle(10, 20, 10, 25.1, 20, 5)).toBe(false);
  });

  it('支持零半径和重合圆心', () => {
    expect(inCircle(2, 3, 0, 2, 3, 0)).toBe(true);
    expect(inCircle(2, 3, 0, 3, 3, 0)).toBe(false);
  });
});
