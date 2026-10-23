// 浮动摇杆规则（纯函数）

import type { Vec2 } from './vec';

/** 触点是否落在可生成摇杆的屏幕下方区域 */
export function isInJoystickZone(y: number, screenHeight: number, zoneRatio: number): boolean {
  return y >= screenHeight * (1 - zoneRatio);
}

/**
 * 根据摇杆原点与当前触点计算移动向量：方向为单位向量，长度为 0~1 的推力。
 * 位移小于死区时返回零向量。
 */
export function joystickVector(origin: Vec2, current: Vec2, radius: number, deadZone: number): Vec2 {
  const dx = current.x - origin.x;
  const dy = current.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (len <= deadZone) {
    return { x: 0, y: 0 };
  }
  const strength = Math.min(len, radius) / radius;
  return { x: (dx / len) * strength, y: (dy / len) * strength };
}

/** 摇杆头的位置：限制在底盘半径之内 */
export function knobPosition(origin: Vec2, current: Vec2, radius: number): Vec2 {
  const dx = current.x - origin.x;
  const dy = current.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (len <= radius) {
    return { x: current.x, y: current.y };
  }
  return { x: origin.x + (dx / len) * radius, y: origin.y + (dy / len) * radius };
}
