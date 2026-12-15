import { describe, expect, it } from 'vitest';
import { isInJoystickZone, joystickVector, knobPosition } from '../../src/systems/joystick';

describe('浮动摇杆', () => {
  it('只在屏幕下方 2/3 生成', () => {
    expect(isInJoystickZone(400, 1200, 2 / 3)).toBe(false);
    expect(isInJoystickZone(401, 1200, 2 / 3)).toBe(true);
    expect(isInJoystickZone(1199, 1200, 2 / 3)).toBe(true);
  });

  it('竖屏 540x960 下仅下半屏 40% 区域可呼出摇杆', () => {
    expect(isInJoystickZone(575, 960, 0.4)).toBe(false);
    expect(isInJoystickZone(576, 960, 0.4)).toBe(true);
    expect(isInJoystickZone(900, 960, 0.4)).toBe(true);
  });

  it('死区内不移动', () => {
    expect(joystickVector({ x: 0, y: 0 }, { x: 5, y: 5 }, 90, 10)).toEqual({ x: 0, y: 0 });
  });

  it('推到半径一半时推力为 0.5', () => {
    const v = joystickVector({ x: 0, y: 0 }, { x: 45, y: 0 }, 90, 10);
    expect(v.x).toBeCloseTo(0.5);
    expect(v.y).toBeCloseTo(0);
  });

  it('超出半径时推力封顶为 1，方向不变', () => {
    const v = joystickVector({ x: 0, y: 0 }, { x: 0, y: -300 }, 90, 10);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(-1);
  });

  it('摇杆头限制在底盘内', () => {
    expect(knobPosition({ x: 100, y: 100 }, { x: 400, y: 100 }, 90)).toEqual({ x: 190, y: 100 });
    expect(knobPosition({ x: 100, y: 100 }, { x: 130, y: 100 }, 90)).toEqual({ x: 130, y: 100 });
  });
});
