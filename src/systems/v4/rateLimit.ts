// 触发限频（design.md 7.2、7.3 节）：按目标的触发间隔、全场每秒次数预算
// 防止攻击频率、多弹丸、虫群让附加效果无上限增长

/** 按目标的间隔表：外层键为敌人编号，内层键为效果；敌人回收时整组清除 */
export type TargetGates = Map<number, Map<string, number>>;

export function createTargetGates(): TargetGates {
  return new Map();
}

/** 同一目标、同一效果距上次通过不足 intervalMs 时返回 false；通过时记录本次时间 */
export function passTargetGate(gates: TargetGates, targetId: number, key: string, nowMs: number, intervalMs: number): boolean {
  let perTarget = gates.get(targetId);
  if (!perTarget) {
    perTarget = new Map();
    gates.set(targetId, perTarget);
  }
  const last = perTarget.get(key);
  if (last !== undefined && nowMs - last < intervalMs) return false;
  perTarget.set(key, nowMs);
  return true;
}

/** 敌人死亡或回收时清除它的全部间隔记录，避免对象池复用后继承旧记录 */
export function clearTargetGates(gates: TargetGates, targetId: number): void {
  gates.delete(targetId);
}

/** 全场每秒次数预算（固定 1 秒窗口） */
export interface Budget {
  windowStartMs: number;
  used: number;
}

export function createBudget(): Budget {
  return { windowStartMs: 0, used: 0 };
}

/** 本秒还有余量时消耗 1 次并返回 true */
export function consumeBudget(budget: Budget, nowMs: number, perSecond: number): boolean {
  if (nowMs - budget.windowStartMs >= 1000) {
    budget.windowStartMs = nowMs;
    budget.used = 0;
  }
  if (budget.used >= perSecond) return false;
  budget.used += 1;
  return true;
}

/** 全局间隔（例如逆鳞、反震）：距上次不足 intervalMs 时返回 false */
export interface Cooldown {
  readyAtMs: number;
}

export function passCooldown(cd: Cooldown, nowMs: number, intervalMs: number): boolean {
  if (nowMs < cd.readyAtMs) return false;
  cd.readyAtMs = nowMs + intervalMs;
  return true;
}
