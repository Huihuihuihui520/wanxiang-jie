// 阻尼弹簧振子（参考 a327ex/SNKRX spring.lua，MIT）：驱动受击挤压回弹、节点脉冲与弹性弹出

export interface SpringState {
  x: number;
  target: number;
  v: number;
  k: number;
  d: number;
}

export function createSpring(initial = 1, k = 220, d = 14): SpringState {
  return { x: initial, target: initial, v: 0, k, d };
}

/** 对弹簧施加瞬时拉力（改变当前值以触发回弹震荡） */
export function pullSpring(spring: SpringState, force: number, k?: number, d?: number): void {
  if (k !== undefined) spring.k = k;
  if (d !== undefined) spring.d = d;
  spring.x += force;
}

/** 步进弹簧状态，内部钳制单步 dt 防止切后台数值发散 */
export function stepSpring(spring: SpringState, dt: number): number {
  const step = Math.min(Math.max(dt, 0), 0.05);
  if (step <= 0) return spring.x;
  const accel = -spring.k * (spring.x - spring.target) - spring.d * spring.v;
  spring.v += accel * step;
  spring.x += spring.v * step;
  return spring.x;
}
