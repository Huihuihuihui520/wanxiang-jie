// 回复上限与护盾（design.md 7.4 节）：回血丹以外的所有回复每秒合计不超过气血上限的 4%；护盾总量不超过气血上限的 25%

export const RECOVERY_CAP_PER_SEC = 0.04;
export const SHIELD_CAP = 0.25;

export interface RecoveryBudget {
  windowStartMs: number;
  used: number;
}

export function createRecoveryBudget(): RecoveryBudget {
  return { windowStartMs: 0, used: 0 };
}

/** 申请回复 amount，返回实际可以回复的量（固定 1 秒窗口） */
export function grantRecovery(b: RecoveryBudget, amount: number, nowMs: number, maxHp: number): number {
  if (!(amount > 0)) return 0;
  if (nowMs - b.windowStartMs >= 1000) {
    b.windowStartMs = nowMs;
    b.used = 0;
  }
  const granted = Math.min(amount, Math.max(0, maxHp * RECOVERY_CAP_PER_SEC - b.used));
  b.used += granted;
  return granted;
}

/** 增加护盾，不超过上限；返回新的护盾值 */
export function addShield(current: number, amount: number, maxHp: number): number {
  return Math.min(maxHp * SHIELD_CAP, current + Math.max(0, amount));
}

/** 护盾先吸收伤害：返回剩余护盾、穿透到气血的伤害、本次是否打破护盾 */
export function absorbDamage(shield: number, damage: number): { shield: number; damage: number; broke: boolean } {
  if (shield <= 0) return { shield: 0, damage, broke: false };
  const absorbed = Math.min(shield, damage);
  const left = shield - absorbed;
  return { shield: left, damage: damage - absorbed, broke: left === 0 };
}
