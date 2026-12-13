// 创伤震屏（trauma²）与阻尼击退速度数学（纯函数）

import type { Vec2 } from './vec';

export interface TraumaState {
  trauma: number;
  time: number;
  readonly decay: number;
  readonly maxOffsetX: number;
  readonly maxOffsetY: number;
}

export function createTraumaState(decay = 2.4, maxOffsetX = 11, maxOffsetY = 9): TraumaState {
  return { trauma: 0, time: 0, decay, maxOffsetX, maxOffsetY };
}

/** 叠加创伤值并封顶到 1 */
export function addTrauma(state: TraumaState, amount: number): void {
  if (amount <= 0) return;
  state.trauma = Math.min(1, state.trauma + amount);
}

/** 使用真实时间衰减 trauma 并计算平滑正弦抖动偏移 */
export function stepTrauma(state: TraumaState, realDt: number): Vec2 {
  if (state.trauma <= 0) return { x: 0, y: 0 };
  const dt = Math.max(0, realDt);
  state.trauma = Math.max(0, state.trauma - state.decay * dt);
  if (state.trauma <= 0) return { x: 0, y: 0 };

  state.time += dt * 36;
  const shake = state.trauma * state.trauma;
  return {
    x: state.maxOffsetX * shake * Math.sin(state.time * 1.7),
    y: state.maxOffsetY * shake * Math.sin(state.time * 2.3),
  };
}

/** 计算远离击中源方向的初始击退速度向量 */
export function computeKnockbackVelocity(
  x: number,
  y: number,
  fromX: number,
  fromY: number,
  impulse: number,
): Vec2 {
  if (impulse <= 0) return { x: 0, y: 0 };
  const dx = x - fromX;
  const dy = y - fromY;
  const len = Math.hypot(dx, dy);
  const nx = len > 1e-4 ? dx / len : 1;
  const ny = len > 1e-4 ? dy / len : 0;
  return { x: nx * impulse, y: ny * impulse };
}

/** 按指数阻尼衰减速度向量，低速自动归零 */
export function decayVelocity(vx: number, vy: number, damping: number, dt: number): Vec2 {
  if (vx === 0 && vy === 0) return { x: 0, y: 0 };
  const factor = Math.exp(-Math.max(0, damping) * Math.max(0, dt));
  const nx = vx * factor;
  const ny = vy * factor;
  if (nx * nx + ny * ny < 16) return { x: 0, y: 0 };
  return { x: nx, y: ny };
}
