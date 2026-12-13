import { describe, expect, it } from 'vitest';
import { clampToArena, isOutsideArena, type ArenaBounds } from '../../src/systems/arena';

const BOUNDS: ArenaBounds = { left: 30, top: 140, right: 690, bottom: 980 };

describe('竞技场边界', () => {
  it('场内坐标保持不变', () => {
    expect(clampToArena(360, 560, 18, BOUNDS)).toEqual({ x: 360, y: 560 });
  });

  it('贴近四壁时按实体半径限制在场内', () => {
    expect(clampToArena(10, 560, 18, BOUNDS)).toEqual({ x: 48, y: 560 });
    expect(clampToArena(710, 560, 18, BOUNDS)).toEqual({ x: 672, y: 560 });
    expect(clampToArena(360, 100, 18, BOUNDS)).toEqual({ x: 360, y: 158 });
    expect(clampToArena(360, 1000, 18, BOUNDS)).toEqual({ x: 360, y: 962 });
  });

  it('同时越过两条边时限制到对应角落', () => {
    expect(clampToArena(-50, 1200, 20, BOUNDS)).toEqual({ x: 50, y: 960 });
  });

  it('正确判断坐标是否越出四壁边界', () => {
    expect(isOutsideArena(30, 140, BOUNDS)).toBe(false);
    expect(isOutsideArena(690, 980, BOUNDS)).toBe(false);
    expect(isOutsideArena(29.9, 500, BOUNDS)).toBe(true);
    expect(isOutsideArena(690.1, 500, BOUNDS)).toBe(true);
    expect(isOutsideArena(360, 139.9, BOUNDS)).toBe(true);
    expect(isOutsideArena(360, 980.1, BOUNDS)).toBe(true);
  });
});
