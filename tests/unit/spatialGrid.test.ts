import { describe, expect, it } from 'vitest';
import { SpatialGrid } from '../../src/systems/spatialGrid';

describe('空间网格', () => {
  it('查询返回附近对象，不返回远处对象', () => {
    const grid = new SpatialGrid<{ x: number; y: number; id: string }>(64);
    const near = { x: 100, y: 100, id: 'near' };
    const far = { x: 1000, y: 1000, id: 'far' };
    grid.insert(near);
    grid.insert(far);
    const ids = grid.queryRadius(110, 90, 30).map((o) => o.id);
    expect(ids).toContain('near');
    expect(ids).not.toContain('far');
  });

  it('跨格子边界也能查到', () => {
    const grid = new SpatialGrid<{ x: number; y: number }>(64);
    const item = { x: 65, y: 10 };
    grid.insert(item);
    expect(grid.queryRadius(60, 10, 10)).toContain(item);
  });

  it('支持负坐标', () => {
    const grid = new SpatialGrid<{ x: number; y: number }>(64);
    const item = { x: -10, y: -10 };
    grid.insert(item);
    expect(grid.queryRadius(-5, -5, 10)).toContain(item);
  });

  it('clear 后查询为空，且可重复使用', () => {
    const grid = new SpatialGrid<{ x: number; y: number }>(64);
    grid.insert({ x: 1, y: 1 });
    grid.clear();
    expect(grid.queryRadius(1, 1, 10)).toEqual([]);
    const item = { x: 2, y: 2 };
    grid.insert(item);
    expect(grid.queryRadius(1, 1, 10)).toEqual([item]);
  });
});
