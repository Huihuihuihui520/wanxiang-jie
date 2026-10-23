// 敌人状态染色逻辑（纯函数，见 docs/design.md 6.2 节）

import { STATUS_COLORS, type StatusColors } from '../data/statuses';
import type { StatusState } from './status';

export interface StatusTintColors {
  readonly paralyze: number;
  readonly poison: number;
  readonly burn: number;
  readonly armorBreak: number;
}

/**
 * 按优先级 麻痹 > 中毒 > 灼烧 > 破甲 返回第一个生效状态的颜色。
 * 都不生效时返回 null。
 */
export function statusTint(
  s: StatusState,
  colors: StatusTintColors | StatusColors = STATUS_COLORS,
): number | null {
  if (s.paralyzeMs > 0) return colors.paralyze;
  if (s.poisonStacks > 0) return colors.poison;
  if (s.burnMs > 0) return colors.burn;
  if (s.armorBreakMs > 0) return colors.armorBreak;
  return null;
}
