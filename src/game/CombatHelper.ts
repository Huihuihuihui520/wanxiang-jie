// v2.0 5 组相克湮灭反应、P12 撞墙震荡、P22 碰撞引雷、火死爆溅与商店回调（保持 GameScene 精简）

import { ANNIHILATION_META } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { SKILL_MECHANIC_PARAMS } from '../data/skillParams';
import type { PillKind } from '../data/types';
import { calcAnnihilationBase, resolveAnnihilationPair } from '../systems/combat';
import { triggerBatchAnnihilation, type CycleState } from '../systems/cycle';
import { applyArmorBreak, applyBurn, applyRoot, applySeed, applySlow, applyWallStun } from '../systems/enemyStatus';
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
import type { JuiceSystem } from './JuiceSystem';
import type { ShopCallbacks } from './ShopOverlay';

export interface CombatEventDeps {
  readonly cycle: CycleState;
  readonly enemies: EnemyManager;
  readonly attacks: AttackManager;
  readonly juice: JuiceSystem;
  readonly audio: AudioFx;
  readonly getHp: () => number;
  readonly getMaxHp: () => number;
  readonly onBloodSacrifice: (cost: number) => void;
  readonly onHeal: (amount: number, creditOverflow?: boolean) => void;
  readonly onAddShield: (amount: number) => void;
  readonly onBulletCleared: (x: number, y: number, count: number) => void;
  readonly onKill: EnemyKillCallback;
}

/** 触发批次相克湮灭爆 + 5 组专属相克反应 + P25 血祭玄脉 */
export function triggerBatchAnnihilationFx(
  batchId: number,
  ax: number,
  ay: number,
  spiritPower: number,
  damageMul: number,
  mods: XinfaModifiers,
  deps: CombatEventDeps,
): boolean {
  const batch = triggerBatchAnnihilation(deps.cycle, batchId);
  if (!batch) return false;

  if (mods.bloodSacrificeOn) {
    const p25 = PASSIVE_MECHANIC_PARAMS.P25;
    const cost = Math.max(1, Math.floor(deps.getHp() * p25.selfHpCostCurrentRatio));
    deps.onBloodSacrifice(cost);
    const dewHeal = Math.max(2, Math.round(deps.getMaxHp() * p25.bloodDewHealMaxHpRatio));
    deps.attacks.ground.spawnDew('blood', ax, ay, dewHeal, p25.bloodDewDurationMs);
  }

  const pair = resolveAnnihilationPair(batch.elemA, batch.elemB);
  const meta = ANNIHILATION_META[pair];
  const { radius, damage } = calcAnnihilationBase(batch.pressureSnapshot, spiritPower, damageMul, mods.bloodSacrificeOn);

  deps.audio.playAnnihilate();
  deps.juice.onAnnihilate(ax, ay, radius, damage);
  const reactVfx =
    pair === 'water_fire' ? 'fx_react_water_fire'
      : pair === 'fire_metal' ? 'fx_react_fire_metal'
        : pair === 'metal_wood' ? 'fx_react_metal_wood'
          : pair === 'wood_earth' ? 'fx_react_wood_earth' : 'fx_react_earth_water';
  deps.attacks.pixelVfx.playArea(reactVfx, ax, ay, radius);

  const targets = deps.enemies.queryCircle(ax, ay, radius);
  if (pair === 'water_fire') {
    deps.attacks.ground.spawnZone('steam', ax, ay, radius * 0.9, 3000, 450, 0, meta.colorHex);
    for (const e of targets) {
      applySlow(e.status, 0.55, 1400);
      deps.enemies.damage(e, damage, ax, ay, 140, deps.onKill, false);
    }
  } else if (pair === 'fire_metal') {
    const blastDmg = Math.round(damage * 1.45);
    for (const e of targets) {
      applyArmorBreak(e.status, 2, 4500);
      applyBurn(e.status, 2, 3500);
      deps.enemies.damage(e, blastDmg, ax, ay, 220, deps.onKill, false);
    }
  } else if (pair === 'metal_wood') {
    const cleared = deps.enemies.clearBulletsInRadius(ax, ay, radius * 1.35);
    if (cleared > 0) deps.onBulletCleared(ax, ay, cleared);
    deps.onHeal(batch.pressureSnapshot * 3 + 4, true);
    for (const e of targets) {
      applyArmorBreak(e.status, 1, 4000);
      applySeed(e.status, 4000);
      deps.enemies.damage(e, damage, ax, ay, 150, deps.onKill, false);
    }
  } else if (pair === 'wood_earth') {
    deps.onAddShield(batch.pressureSnapshot * 7 + 8);
    for (const e of targets) {
      applyRoot(e.status, 1000);
      deps.enemies.damage(e, damage, ax, ay, 120, deps.onKill, false);
    }
  } else {
    deps.attacks.ground.spawnZone('mire', ax, ay, radius * 1.05, 3200, 450, 0, meta.colorHex);
    for (const e of targets) {
      applySlow(e.status, 0.5, 1600);
      deps.enemies.damage(e, damage, ax, ay, 200, deps.onKill, false);
    }
  }
  return true;
}

/** 撞壁晕眩 + P12 震壁破军震波与单怪每波限 1 颗额外灵珠 */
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

/** P22 土克水·山崩：敌间碰撞造成灵力伤并在撞击点劈落引雷 */
export function handleEnemyCollide(
  a: EnemyInstance,
  b: EnemyInstance,
  spiritPower: number,
  mods: XinfaModifiers,
  enemies: EnemyManager,
  attacks: AttackManager,
  onKill: EnemyKillCallback,
): void {
  if (!mods.earthWallLightningOn) return;
  const dmg = Math.max(1, Math.round(spiritPower * PASSIVE_MECHANIC_PARAMS.P22.enemyCollideDmgRatio));
  enemies.damage(a, dmg, b.x, b.y, 60, onKill, false);
  enemies.damage(b, dmg, a.x, a.y, 60, onKill, false);
  const cx = (a.x + b.x) * 0.5;
  const cy = (a.y + b.y) * 0.5;
  attacks.pixelVfx.play('lightning_strike', cx, cy, { tint: 0x3cc8f5, scale: 0.72 });
  attacks.pixelVfx.playArea('fx_bagua_pulse', cx, cy, 44, { tint: 0x3cc8f5 });
  for (const e of enemies.queryCircle(cx, cy, 44)) {
    enemies.damage(e, dmg, cx, cy, 50, onKill, false);
  }
}

export function handleBurnDeathSplash(
  kx: number,
  ky: number,
  spiritPower: number,
  enemies: EnemyManager,
  attacks: AttackManager,
  onKill: EnemyKillCallback,
): void {
  const r = 68;
  const dmg = Math.max(1, Math.round(spiritPower * 0.55));
  attacks.pixelVfx.playArea('fx_react_fire_metal', kx, ky, r);
  for (const e of enemies.queryCircle(kx, ky, r)) enemies.damage(e, dmg, kx, ky, 130, onKill, false);
}

export function handleRodDeathBlast(
  enemy: EnemyInstance,
  spiritPower: number,
  enemies: EnemyManager,
  attacks: AttackManager,
  onKill: EnemyKillCallback,
): void {
  if (enemy.status.lightningRodMs <= 0) return;
  const r = SKILL_MECHANIC_PARAMS.S07.tier4DeathBlastRadiusPx;
  const dmg = Math.max(1, Math.round(spiritPower * SKILL_MECHANIC_PARAMS.S07.tier4DeathBlastDmgRatio));
  attacks.pixelVfx.playArea('fx_react_earth_water', enemy.x, enemy.y, r);
  attacks.pixelVfx.play('lightning_strike', enemy.x, enemy.y, { tint: 0x3cc8f5, scale: 0.9 });
  for (const e of enemies.queryCircle(enemy.x, enemy.y, r)) enemies.damage(e, dmg, enemy.x, enemy.y, 120, onKill, false);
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
      else deps.onRefreshOnly(ctx, '灵珠不足或功法槽已满，可拖动功法覆盖已有槽位');
    },
    onReplaceSlot: (offerIdx, slotIdx) => {
      const ctx = deps.getCtx();
      const res = replaceSlotWithOffer(ctx, offerIdx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, formatSlotBuyToast(res), res.slotIndex);
      else deps.onRefreshOnly(ctx, '灵珠不足，无法替换该槽位');
    },
    onRerollElement: (slotIdx) => {
      const ctx = deps.getCtx();
      const res = rerollSlotElement(ctx, slotIdx, deps.getRng(), deps.getRerollDiscount());
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, `已重铸 ${slotIdx + 1} 号槽五行`, slotIdx);
      else deps.onRefreshOnly(ctx, '灵珠不足，无法重铸五行');
    },
    onSwapSlots: (fromIdx, toIdx) => {
      const ctx = deps.getCtx();
      if (swapSlots(ctx.slots, fromIdx, toIdx)) {
        playTone('refresh');
        deps.onApply(ctx, `已调换 ${fromIdx + 1} 号与 ${toIdx + 1} 号槽顺序`, toIdx);
      }
    },
    onSellSlot: (slotIdx) => {
      const ctx = deps.getCtx();
      const res = sellSlot(ctx, slotIdx);
      playTone(res.ok ? 'buy' : 'fail');
      if (res.ok) deps.onApply(ctx, `已散功 ${slotIdx + 1} 号槽，返还 ${res.refunded} 灵珠`);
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
