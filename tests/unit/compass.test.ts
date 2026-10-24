import { describe, expect, it } from 'vitest';
import { COMPASS_MARGIN } from '../../src/data/compass';
import { compassArrow } from '../../src/systems/compass';

const view = { x: 1000, y: 2000, width: 400, height: 600 };

describe('寻龙罗盘', () => {
  it('视野内、边界及中心隐藏', () => {
    for (const point of [{ x: 1200, y: 2300 }, { x: 1000, y: 2000 }, { x: 1400, y: 2600 }]) {
      expect(compassArrow(view, point, COMPASS_MARGIN)).toBeNull();
    }
  });
  it('正右贴右边，返回屏幕坐标与零角度', () => {
    expect(compassArrow(view, { x: 1800, y: 2300 }, 48)).toEqual({ x: 352, y: 300, angle: 0 });
  });
  it('正上贴上边，角度为负半圆周', () => {
    const result = compassArrow(view, { x: 1200, y: 1000 }, 48)!;
    expect(result.x).toBeCloseTo(200);
    expect(result.y).toBeCloseTo(48);
    expect(result.angle).toBeCloseTo(-Math.PI / 2);
  });
  it('沿左下角射线抵达内缩角，角度正确', () => {
    const dx = -152;
    const dy = 252;
    const result = compassArrow(view, { x: 1200 + dx * 10, y: 2300 + dy * 10 }, 48)!;
    expect(result.x).toBeCloseTo(48);
    expect(result.y).toBeCloseTo(552);
    expect(result.angle).toBeCloseTo(Math.atan2(dy, dx));
  });
  it('一般斜线抵达矩形边而非夹取坐标，平移镜头不改变屏幕结果', () => {
    const target = { x: 2000, y: 2700 };
    const result = compassArrow(view, target, 48)!;
    expect(result.x).toBe(352);
    expect(result.y).toBe(376);
    expect(compassArrow({ ...view, x: 0, y: 0 }, { x: 1000, y: 700 }, 48)).toEqual(result);
  });
  it('过大边距退化为中心，不产生 NaN', () => {
    expect(compassArrow(view, { x: 5000, y: 2300 }, 1000)).toEqual({ x: 200, y: 300, angle: 0 });
  });
});
