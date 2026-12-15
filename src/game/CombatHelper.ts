// v3.0 撞墙晕眩与商店回调辅助（保持 GameScene 精简）

import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import type { PillKind } from '../data/types';
import { applyWallStun } from '../systems/enemyStatus';
import type { Rng } from '../systems/rng';
import {
  buyOffer,
  buyPill,
  formatSlotBuyToast,
  refreshShop,
  replaceSlotWithOffer,
  rerollSlotElement,
  sellSlot,
  swapSlots,
  toggleLockOffer,
  type RunShopContext,
} from '../systems/shop';
import type { XinfaModifiers } from '../systems/xinfa';
import type { AttackManager } from './AttackManager';
import type { AudioFx } from './AudioFx';
import type { EnemyInstance, EnemyKillCallback, EnemyManager } from './EnemyManager';
import type { ShopCallbacks } from './ShopOverlay';

/** 撞壁晕眩与心法震壁震波 */
export function handleWallCrash(
  enemy: EnemyInstance,
  spiritPower: number,
  mods: XinfaModifiers,
  enemies: EnemyManager,
  attacks: AttackManager,
  onKill: EnemyKillCallback,
  onSpawnOrb: (x: number, y: number, val: number) => void,
): void {
  if (!applyWallStun(enemy.status, 500, 1500)) return;
  if (mods.wallCrashStacks <= 0) return;
  const p12 = PASSIVE_MECHANIC_PARAMS.P12;
  const pct = enemy.def.isBoss ? p12.bossMaxHpPctPerStack : p12.normalMaxHpPctPerStack;
  const shockDmg = Math.round((enemy.maxHp * pct + spiritPower * p12.spiritRatioPerStack) * mods.wallCrashStacks);
  attacks.pixelVfx.playArea('fx_react_earth_water', enemy.x, enemy.y, p12.shockRadiusPx);
  for (const near of enemies.queryCircle(enemy.x, enemy.y, p12.shockRadiusPx)) {
    enemies.damage(near, shockDmg, enemy.x, enemy.y, 130, onKill, false);
  }
  if (!enemy.bonusOrbDroppedThisWave) {
    enemy.bonusOrbDroppedThisWave = true;
    onSpawnOrb(enemy.x, enemy.y, p12.bonusOrbsPerEnemyPerWave);
  }
}

export interface ShopCallbackDeps {
  readonly getCtx: () => RunShopContext;
  readonly getWave: () => number;
  readonly getRng: () => Rng;
  readonly getRerollDiscount: () => number;
  readonly audio: AudioFx;
  readonly onApply: (ctx: RunShopContext, toast?: string, pulseSlotIdx?: number) => void;
  readonly onRefreshOnly: (ctx: RunShopContext, toast?: string, pulseSlotIdx?: number) => void;
  readonly onNextWave: () => void;
  readonly onOpenCodex?: (tab: 'gongfa' | 'xinfa' | 'wuxing') => void;
}

export function createShopCallbacks(deps: ShopCallbackDeps): ShopCallbacks {
  const playTone = (t: 'buy' | 'fail' | 'refresh'): void => {
    if (t === 'buy') deps.audio.play('buy');
    else if (t === 'refresh') deps.audio.play('merge');
  };
  return {
    onBuyOffer: (idx) => {
      const ctx = deps.getCtx();
      const res = buyOffer(ctx, idx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, formatSlotBuyToast(res), res.slotIndex >= 0 ? res.slotIndex : undefined);
      else deps.onRefreshOnly(ctx, '灵珠不足或阵眼已满，可拖动招式覆盖已有阵眼');
    },
    onReplaceSlot: (offerIdx, slotIdx) => {
      const ctx = deps.getCtx();
      const res = replaceSlotWithOffer(ctx, offerIdx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, formatSlotBuyToast(res), res.slotIndex);
      else deps.onRefreshOnly(ctx, '灵珠不足，无法替换该阵眼');
    },
    onRerollElement: (slotIdx) => {
      const ctx = deps.getCtx();
      const res = rerollSlotElement(ctx, slotIdx, deps.getRng(), deps.getRerollDiscount());
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, `已重铸 ${slotIdx + 1} 号阵眼五行`, slotIdx);
      else deps.onRefreshOnly(ctx, '灵珠不足，无法重铸五行');
    },
    onSwapSlots: (fromIdx, toIdx) => {
      const ctx = deps.getCtx();
      if (swapSlots(ctx.slots, fromIdx, toIdx)) {
        playTone('refresh');
        deps.onApply(ctx, `已调换 ${fromIdx + 1} 号与 ${toIdx + 1} 号阵眼招式`, toIdx);
      }
    },
    onSellSlot: (slotIdx) => {
      const ctx = deps.getCtx();
      const res = sellSlot(ctx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, `已散功 ${slotIdx + 1} 号阵眼，返还 ${res.refunded} 灵珠`);
    },
    onToggleLock: (idx) => {
      const ctx = deps.getCtx();
      if (toggleLockOffer(ctx.shop, idx)) { playTone('refresh'); deps.onRefreshOnly(ctx); }
    },
    onRefresh: () => {
      const ctx = deps.getCtx();
      const ok = refreshShop(ctx, deps.getRng(), deps.getWave());
      playTone(ok ? 'refresh' : 'fail');
      deps.onApply(ctx, ok ? '已刷新坊市货架' : '灵珠不足，无法刷新');
    },
    onBuyPill: (kind: PillKind) => {
      const ctx = deps.getCtx();
      const ok = buyPill(ctx, kind);
      playTone(ok ? 'buy' : 'fail');
      deps.onApply(ctx, ok ? `已服用 ${kind === 'physique' ? '固本丹' : kind === 'agility' ? '轻身丹' : '聚灵丹'}` : '灵珠不足');
    },
    onNextWave: deps.onNextWave,
    onOpenCodex: deps.onOpenCodex,
  };
}
