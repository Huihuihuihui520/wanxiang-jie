// 敌人身上的状态（灼烧、中毒、麻痹、破甲），见 docs/design.md 6.2 节

import type { StatusParams } from '../data/statuses';
import type { StatusApply, StatusKind } from '../data/types';

export interface StatusState {
  swordMarkMs: number;
  swordMarkStacks: number;
  burnMs: number;
  burnDps: number;
  poisonMs: number;
  poisonStacks: number;
  paralyzeMs: number;
  armorBreakMs: number;
}

export function createStatusState(): StatusState {
  return { swordMarkMs: 0, swordMarkStacks: 0, burnMs: 0, burnDps: 0, poisonMs: 0, poisonStacks: 0, paralyzeMs: 0, armorBreakMs: 0 };
}

/** 重置为无状态（对象池复用时调用） */
export function resetStatus(s: StatusState): void {
  s.swordMarkMs = 0;
  s.swordMarkStacks = 0;
  s.burnMs = 0;
  s.burnDps = 0;
  s.poisonMs = 0;
  s.poisonStacks = 0;
  s.paralyzeMs = 0;
  s.armorBreakMs = 0;
}

/** 施加一次状态（原地修改，避免每帧分配对象） */
export function applyStatus(s: StatusState, apply: StatusApply, p: StatusParams): void {
  switch (apply.status) {
    case 'swordMark':
      s.swordMarkStacks = Math.min(p.swordMark.maxStacks, s.swordMarkStacks + apply.value);
      s.swordMarkMs = p.swordMark.durationMs;
      break;
    case 'burn':
      // 不叠层，刷新持续时间，取较高的每秒伤害
      s.burnMs = p.burn.durationMs;
      s.burnDps = Math.max(s.burnDps, apply.value);
      break;
    case 'poison':
      s.poisonStacks = Math.min(p.poison.maxStacks, s.poisonStacks + apply.value);
      s.poisonMs = p.poison.durationMs;
      break;
    case 'paralyze':
      s.paralyzeMs = Math.max(s.paralyzeMs, apply.value);
      break;
    case 'armorBreak':
      s.armorBreakMs = Math.max(s.armorBreakMs, apply.value);
      break;
  }
}

/** 推进时间，返回本段时间内的持续伤害（灼烧 + 中毒） */
export function tickStatus(s: StatusState, dtMs: number, p: StatusParams): number {
  let damage = 0;
  const dtSec = dtMs / 1000;
  if (s.burnMs > 0) {
    damage += s.burnDps * (Math.min(dtMs, s.burnMs) / 1000);
    s.burnMs -= dtMs;
    if (s.burnMs <= 0) {
      s.burnMs = 0;
      s.burnDps = 0;
    }
  }
  if (s.poisonMs > 0) {
    damage += s.poisonStacks * p.poison.dpsPerStack * Math.min(dtSec, s.poisonMs / 1000);
    s.poisonMs -= dtMs;
    if (s.poisonMs <= 0) {
      s.poisonMs = 0;
      s.poisonStacks = 0;
    }
  }
  s.swordMarkMs = Math.max(0, s.swordMarkMs - dtMs);
  if (s.swordMarkMs === 0) s.swordMarkStacks = 0;
  s.paralyzeMs = Math.max(0, s.paralyzeMs - dtMs);
  s.armorBreakMs = Math.max(0, s.armorBreakMs - dtMs);
  return damage;
}

export function isParalyzed(s: StatusState): boolean {
  return s.paralyzeMs > 0;
}

export function isArmorBroken(s: StatusState): boolean {
  return s.armorBreakMs > 0;
}

/** 是否处于某种状态 */
export function hasStatus(s: Readonly<StatusState>, kind: StatusKind): boolean {
  switch (kind) {
    case 'swordMark':
      return s.swordMarkMs > 0 && s.swordMarkStacks > 0;
    case 'burn':
      return s.burnMs > 0;
    case 'poison':
      return s.poisonStacks > 0;
    case 'paralyze':
      return s.paralyzeMs > 0;
    case 'armorBreak':
      return s.armorBreakMs > 0;
  }
}

/** 把 from 复制到 to（复用对象，避免每次命中分配） */
export function copyStatus(from: Readonly<StatusState>, to: StatusState): void {
  to.swordMarkMs = from.swordMarkMs;
  to.swordMarkStacks = from.swordMarkStacks;
  to.burnMs = from.burnMs;
  to.burnDps = from.burnDps;
  to.poisonMs = from.poisonMs;
  to.poisonStacks = from.poisonStacks;
  to.paralyzeMs = from.paralyzeMs;
  to.armorBreakMs = from.armorBreakMs;
}
