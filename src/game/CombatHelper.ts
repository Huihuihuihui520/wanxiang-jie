// 五行湮灭爆附加特效、火系灼烧溅射与玄光罩碎盾震波（独立拆分，保持 GameScene 精简）

import type { Element, PillKind } from '../data/types';
import { ELEMENT_META } from '../data/elements';
import { consumeAnnihilation, type CycleState } from '../systems/cycle';
import { applyFreeze } from '../systems/enemyStatus';
import type { Rng } from '../systems/rng';
import {
  buyOffer,
  buyPill,
  refreshShop,
  rerollSlotElement,
  sellSlot,
  swapSlots,
  toggleLockOffer,
  type RunShopContext,
} from '../systems/shop';
import type { XinfaModifiers } from '../systems/xinfa';
import type { AttackManager } from './AttackManager';
import { DUMMY_CAST_TOKEN } from './AttackTypes';
import type { AudioFx } from './AudioFx';
import type { EnemyKillCallback, EnemyManager } from './EnemyManager';
import type { JuiceSystem } from './JuiceSystem';
import type { ShopCallbacks } from './ShopOverlay';

export interface CombatEventDeps {
  readonly cycle: CycleState;
  readonly enemies: EnemyManager;
  readonly attacks: AttackManager;
  readonly juice: JuiceSystem;
  readonly audio: AudioFx;
  readonly onHeal: (amount: number) => void;
  readonly onAddShield: (amount: number) => void;
  readonly onKill: EnemyKillCallback;
}

/** 触发相克五行湮灭爆 + 对应五行特效 + 心法联动 */
export function triggerElementAnnihilation(
  element: Element,
  ax: number,
  ay: number,
  damageMul: number,
  mods: XinfaModifiers,
  deps: CombatEventDeps,
): boolean {
  const res = consumeAnnihilation(deps.cycle, damageMul);
  if (!res) return false;
  deps.audio.playAnnihilate();
  deps.juice.onAnnihilate(ax, ay, res.radius, res.damage);
  deps.attacks.pixelVfx.play('mana_burst', ax, ay, { tint: ELEMENT_META[element].hex, scale: Math.max(0.9, res.radius / 140) });

  if (mods.annihilateHasteOn) deps.cycle.annihilateHasteMs = 4000;
  if (mods.annihilateClearAndHeal) {
    deps.enemies.clearBulletsInRadius(ax, ay, 240);
    deps.onHeal(Math.round(5 * mods.healMul));
  }

  for (const e of deps.enemies.queryCircle(ax, ay, res.radius)) {
    if (element === 'water') applyFreeze(e.status, 1000 * mods.controlDurationMul);
    deps.enemies.damage(e, res.damage, ax, ay, res.knockback, deps.onKill, mods.waterSlowedBonus);
  }

  if (element === 'metal') {
    deps.enemies.clearBulletsInRadius(ax, ay, res.radius * 1.45 * mods.metalClearMul);
  } else if (element === 'wood') {
    deps.onHeal(Math.round(res.consumedPressure * 2 * mods.healMul));
  } else if (element === 'fire') {
    deps.attacks.persistent.spawnDamagePool(ax, ay, res.radius * 0.72, Math.max(8, Math.round(res.damage * 0.16 * mods.fireSplashMul)), 2000, 450, {
      ...DUMMY_CAST_TOKEN,
      element: 'fire',
      colorHex: 0xef5b5b,
      colorCss: '#ef5b5b',
    });
  } else if (element === 'earth') {
    deps.onAddShield(Math.round(res.consumedPressure * 6 * mods.earthShieldMul));
  }
  return true;
}

/** 灼烧死亡时爆出小范围火焰溅射 */
export function handleBurnDeathSplash(
  kx: number,
  ky: number,
  damageMul: number,
  mods: XinfaModifiers,
  deps: Pick<CombatEventDeps, 'enemies' | 'attacks' | 'onKill'>,
): void {
  const r = 68 * mods.fireSplashMul;
  const dmg = Math.round(14 * damageMul * mods.fireSplashMul);
  deps.attacks.spawnRingVfx(kx, ky, r, 0xef5b5b, 0.26, 0xfef08a, 180);
  deps.attacks.pixelVfx.play('mana_burst', kx, ky, { tint: 0xef5b5b, scale: 0.65 });
  for (const e of deps.enemies.queryCircle(kx, ky, r)) {
    deps.enemies.damage(e, dmg, kx, ky, 140, deps.onKill, mods.waterSlowedBonus);
  }
}

/** 玄光罩 4 阶护盾破碎时清弹并震飞周围妖兽 */
export function handleShieldBreakShockwave(
  px: number,
  py: number,
  damageMul: number,
  mods: XinfaModifiers,
  deps: Pick<CombatEventDeps, 'enemies' | 'attacks' | 'juice' | 'onKill'>,
): void {
  const r = 190 * mods.metalClearMul;
  deps.enemies.clearBulletsInRadius(px, py, r);
  deps.attacks.spawnRingVfx(px, py, r, 0xf5d061, 0.35, 0xffffff, 260);
  deps.attacks.pixelVfx.play('thunderclap', px, py, { tint: 0xf5d061, scale: 1.4 });
  deps.juice.onAnnihilate(px, py, 90, 24);
  const dmg = Math.round(24 * damageMul);
  for (const e of deps.enemies.queryCircle(px, py, r)) {
    deps.enemies.damage(e, dmg, px, py, 480, deps.onKill, mods.waterSlowedBonus);
  }
}

/** 构造坊市操作回调，减少主场景样板代码 */
export function createShopCallbacks(deps: {
  readonly getCtx: () => RunShopContext;
  readonly getWave: () => number;
  readonly getRng: () => Rng;
  readonly audio: AudioFx;
  readonly onApply: (ctx: RunShopContext) => void;
  readonly onRefreshOnly: (ctx: RunShopContext) => void;
  readonly onNextWave: () => void;
}): ShopCallbacks {
  return {
    onBuyOffer: (i) => {
      const ctx = deps.getCtx();
      const res = buyOffer(ctx, i);
      if (res.ok) { deps.audio.play(res.merged ? 'merge' : 'buy'); deps.onApply(ctx); }
    },
    onToggleLock: (i) => {
      const ctx = deps.getCtx();
      if (toggleLockOffer(ctx.shop, i)) deps.onRefreshOnly(ctx);
    },
    onRefresh: () => {
      const ctx = deps.getCtx();
      if (refreshShop(ctx, deps.getRng(), deps.getWave() + 1)) { deps.audio.play('buy'); deps.onApply(ctx); }
    },
    onSwapSlots: (from, to) => {
      const ctx = deps.getCtx();
      if (swapSlots(ctx.slots, from, to)) { deps.audio.play('buy'); deps.onApply(ctx); }
    },
    onRerollElement: (i) => {
      const ctx = deps.getCtx();
      if (rerollSlotElement(ctx, i, deps.getRng()).ok) { deps.audio.play('merge'); deps.onApply(ctx); }
    },
    onSellSlot: (i) => {
      const ctx = deps.getCtx();
      if (sellSlot(ctx, i).ok) { deps.audio.playOrb(); deps.onApply(ctx); }
    },
    onBuyPill: (kind: PillKind) => {
      const ctx = deps.getCtx();
      if (buyPill(ctx, kind)) { deps.audio.play('buy'); deps.onApply(ctx); }
    },
    onNextWave: deps.onNextWave,
  };
}
