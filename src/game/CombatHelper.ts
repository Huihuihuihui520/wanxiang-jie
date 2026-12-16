// v3.0 撞墙晕眩与竖屏坊市回调辅助（保持 GameScene 精简）

import { applyWallStun } from '../systems/enemyStatus';
import type { Rng } from '../systems/rng';
import { releaseAnnihilationBatch, tryConsumeAnnihilation, type FiveElementEngineState } from '../systems/fiveElementEngine';
import type { PlayerStats, RuleModifiers } from '../systems/stats';
import {
  buyOffer,
  buyOfferIntoSlot,
  changeElementCost,
  formatElementChangeToast,
  formatSlotBuyToast,
  formatSlotInteractToast,
  interactSlots,
  refreshShop,
  sellSlot,
  setSlotElement,
  toggleLockOffer,
  type RunShopContext,
} from '../systems/shop';
import type { AttackManager } from './AttackManager';
import type { AttackCallbacks } from './AttackTypes';
import type { AudioFx } from './AudioFx';
import type { EnemyInstance, EnemyKillCallback, EnemyManager } from './EnemyManager';
import type { JuiceSystem } from './JuiceSystem';
import type { ShopCallbacks } from './ShopOverlay';

/** 撞壁晕眩（500ms 晕眩，1500ms 单怪冷却） */
export function handleWallCrash(enemy: EnemyInstance): void {
  applyWallStun(enemy.status, 500, 1500);
}

export interface ShopCallbackDeps {
  readonly getCtx: () => RunShopContext;
  readonly getWave: () => number;
  readonly getRng: () => Rng;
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
      else deps.onRefreshOnly(ctx, '灵珠不足或 5 槽已满，可拖至阵眼 2合1 升阶或替换');
    },
    onBuyOfferToSlot: (offerIdx, slotIdx) => {
      const ctx = deps.getCtx();
      const res = buyOfferIntoSlot(ctx, offerIdx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, formatSlotBuyToast(res), res.slotIndex);
      else deps.onRefreshOnly(ctx, '灵珠不足，无法装入/替换该阵眼');
    },
    onInteractSlots: (fromIdx, toIdx) => {
      const ctx = deps.getCtx();
      const res = interactSlots(ctx.slots, ctx.slotElements, fromIdx, toIdx);
      if (!res.ok) return;
      playTone(res.action === 'merge' ? 'buy' : 'refresh');
      deps.onApply(ctx, formatSlotInteractToast(res), res.toSlot);
    },
    onSetSlotElement: (slotIdx, element) => {
      const ctx = deps.getCtx();
      if (ctx.slotElements[slotIdx] === element) return;
      const res = setSlotElement(ctx, slotIdx, element);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok && res.element) deps.onApply(ctx, formatElementChangeToast(slotIdx, res.element), slotIdx);
      else deps.onRefreshOnly(ctx, `灵珠不足（修改五行需 ${changeElementCost()} 灵珠）`);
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
    onNextWave: deps.onNextWave,
    onOpenCodex: deps.onOpenCodex,
  };
}

export interface SceneAttackCallbackDeps {
  readonly getPlayerPos: () => { x: number; y: number };
  readonly stats: PlayerStats;
  readonly rules: RuleModifiers;
  readonly rng: Rng;
  readonly engine: FiveElementEngineState;
  readonly attacks: AttackManager;
  readonly enemies: EnemyManager;
  readonly juice: JuiceSystem;
  readonly audio: AudioFx;
  readonly onLifesteal: (rate: number) => void;
  readonly onAnnihilate: () => void;
  readonly onKill: EnemyKillCallback;
}

export function createSceneAttackCallbacks(d: SceneAttackCallbackDeps): AttackCallbacks {
  return {
    getPlayerPos: d.getPlayerPos,
    closeRangeMul: d.rules.closeRangeDamageMul,
    closeRangePx: d.rules.closeRangePx,
    onHit: (hit) => {
      d.onLifesteal(d.stats.lifestealRate);
      d.audio.playHit(hit.pressure);
      d.juice.onHit(hit.x, hit.y, hit.dirX, hit.dirY, hit.colorHex, hit.colorCss, hit.damage, hit.pressure);
    },
    onKill: d.onKill,
    onTryAnnihilate: (batchId, hx, hy) => {
      const res = tryConsumeAnnihilation(d.engine, batchId, false);
      if (!res) return;
      d.onAnnihilate();
      d.attacks.triggerAnnihilationBlast(
        hx, hy, res.element, res.partnerElement, d.stats.spirit, d.stats.critRate, d.rng(),
        d.enemies, d.juice, d.audio, d.onKill, d.rules.annihilationRadiusMul, d.rules.annihilationDamageMul,
        () => d.onLifesteal(d.stats.lifestealRate),
      );
    },
    onReleaseBatch: (batchId) => releaseAnnihilationBatch(d.engine, batchId),
  };
}
