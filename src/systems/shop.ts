// 波间坊市规则：刷新、锁定、随机五行、跨属性2合1升阶、重洗五行、拖拽重排、卖出与属性丹（纯函数）

import { ARTIFACT_BY_ID, ARTIFACTS, TIER_PRICE_MUL } from '../data/artifacts';
import { ELEMENTS_ORDER } from '../data/elements';
import { PILL_DEFS, SHOP_PARAMS } from '../data/shop';
import type { ArtifactTier, Element, PillKind, SlotArtifact } from '../data/types';
import type { Rng } from './rng';

export interface ShopOffer {
  defId: string;
  tier: ArtifactTier;
  element: Element;
  price: number;
  locked: boolean;
  sold: boolean;
}

export interface ShopState {
  offers: ShopOffer[];
  refreshCount: number;
}

export interface RunShopContext {
  slots: (SlotArtifact | null)[];
  orbs: number;
  hp: number;
  maxHp: number;
  pills: Record<PillKind, number>;
  shop: ShopState;
}

export interface BuyResult {
  readonly ok: boolean;
  readonly merged: boolean;
  readonly slotIndex: number;
}

export function artifactPrice(defId: string, tier: ArtifactTier): number {
  const def = ARTIFACT_BY_ID[defId];
  return def ? def.basePrice * TIER_PRICE_MUL[tier] : 10;
}

export function artifactSellValue(defId: string, tier: ArtifactTier): number {
  return Math.max(1, Math.floor(artifactPrice(defId, tier) * SHOP_PARAMS.sellRefundRatio));
}

export function refreshCost(refreshCount: number): number {
  return SHOP_PARAMS.baseRefreshCost + refreshCount * SHOP_PARAMS.refreshCostStep;
}

export function pillPrice(kind: PillKind, boughtCount: number): number {
  const def = PILL_DEFS[kind];
  return def.basePrice + boughtCount * def.priceStep;
}

function rollElement(rng: Rng): Element {
  return ELEMENTS_ORDER[Math.floor(rng() * ELEMENTS_ORDER.length)];
}

/** 查找是否存在同名同阶且未满阶的可直接合成槽位（忽略五行差异）；没有返回 -1 */
export function canDirectMerge(
  slots: readonly (SlotArtifact | null)[],
  defId: string,
  tier: ArtifactTier,
): number {
  if (tier >= 4) return -1;
  return slots.findIndex((s) => s !== null && s.defId === defId && s.tier === tier);
}

/** 扫描并合并槽内所有同名同阶法宝（保留靠前槽位的五行属性） */
function cascadeMergeSlots(slots: (SlotArtifact | null)[]): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < slots.length; i++) {
      const a = slots[i];
      if (!a || a.tier >= 4) continue;
      for (let j = i + 1; j < slots.length; j++) {
        const b = slots[j];
        if (b && b.defId === a.defId && b.tier === a.tier) {
          slots[i] = { defId: a.defId, tier: (a.tier + 1) as ArtifactTier, element: a.element };
          slots[j] = null;
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
}

/** 生成新一轮 4 格商品（每件随机分配五行，保留已锁定且未售出的商品） */
export function rollShopOffers(
  existing: readonly ShopOffer[],
  rng: Rng,
  waveNumber: number,
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  const tier2Chance = waveNumber >= 7 ? 0.38 : waveNumber >= 4 ? 0.22 : 0;
  for (let i = 0; i < SHOP_PARAMS.offerCount; i++) {
    const prev = existing[i];
    if (prev && prev.locked && !prev.sold) {
      offers.push({ ...prev });
      continue;
    }
    const def = ARTIFACTS[Math.floor(rng() * ARTIFACTS.length)];
    const tier: ArtifactTier = rng() < tier2Chance ? 2 : 1;
    offers.push({
      defId: def.id,
      tier,
      element: rollElement(rng),
      price: artifactPrice(def.id, tier),
      locked: false,
      sold: false,
    });
  }
  return offers;
}

export function createShopState(rng: Rng, waveNumber = 1): ShopState {
  return {
    offers: rollShopOffers([], rng, waveNumber),
    refreshCount: 0,
  };
}

/** 进入新一波坊市：重置刷新计数并刷新未锁定格 */
export function openWaveShop(shop: ShopState, rng: Rng, waveNumber: number): void {
  shop.refreshCount = 0;
  shop.offers = rollShopOffers(shop.offers, rng, waveNumber);
}

/** 购买商品：优先触发同名同阶跨属性 2 合 1（保留原槽五行），否则放入首个空槽 */
export function buyOffer(ctx: RunShopContext, offerIndex: number): BuyResult {
  const offer = ctx.shop.offers[offerIndex];
  if (!offer || offer.sold || ctx.orbs < offer.price) {
    return { ok: false, merged: false, slotIndex: -1 };
  }

  const mergeIdx = canDirectMerge(ctx.slots, offer.defId, offer.tier);
  if (mergeIdx >= 0) {
    const existing = ctx.slots[mergeIdx]!;
    ctx.orbs -= offer.price;
    offer.sold = true;
    offer.locked = false;
    ctx.slots[mergeIdx] = {
      defId: existing.defId,
      tier: (existing.tier + 1) as ArtifactTier,
      element: existing.element,
    };
    cascadeMergeSlots(ctx.slots);
    return { ok: true, merged: true, slotIndex: mergeIdx };
  }

  const emptyIdx = ctx.slots.indexOf(null);
  if (emptyIdx < 0) {
    return { ok: false, merged: false, slotIndex: -1 };
  }

  ctx.orbs -= offer.price;
  offer.sold = true;
  offer.locked = false;
  ctx.slots[emptyIdx] = { defId: offer.defId, tier: offer.tier, element: offer.element };
  return { ok: true, merged: false, slotIndex: emptyIdx };
}

/** 消耗少量灵珠将指定槽位法宝重洗为另一种不同五行属性 */
export function rerollSlotElement(
  ctx: RunShopContext,
  slotIndex: number,
  rng: Rng,
): { ok: boolean; element: Element | null } {
  if (slotIndex < 0 || slotIndex >= ctx.slots.length) return { ok: false, element: null };
  const item = ctx.slots[slotIndex];
  if (!item || ctx.orbs < SHOP_PARAMS.rerollElementCost) return { ok: false, element: null };
  const candidates = ELEMENTS_ORDER.filter((el) => el !== item.element);
  const next = candidates[Math.floor(rng() * candidates.length)];
  ctx.orbs -= SHOP_PARAMS.rerollElementCost;
  item.element = next;
  return { ok: true, element: next };
}

/** 交换两个法宝槽位（支持拖拽到空槽或已有槽位） */
export function swapSlots(slots: (SlotArtifact | null)[], fromIdx: number, toIdx: number): boolean {
  if (fromIdx === toIdx) return false;
  if (fromIdx < 0 || fromIdx >= slots.length || toIdx < 0 || toIdx >= slots.length) return false;
  const tmp = slots[fromIdx];
  slots[fromIdx] = slots[toIdx];
  slots[toIdx] = tmp;
  return true;
}

/** 卖出槽位内的法宝并返还部分灵珠 */
export function sellSlot(ctx: RunShopContext, slotIndex: number): { ok: boolean; refunded: number } {
  if (slotIndex < 0 || slotIndex >= ctx.slots.length) return { ok: false, refunded: 0 };
  const item = ctx.slots[slotIndex];
  if (!item) return { ok: false, refunded: 0 };
  const refunded = artifactSellValue(item.defId, item.tier);
  ctx.slots[slotIndex] = null;
  ctx.orbs += refunded;
  return { ok: true, refunded };
}

export function toggleLockOffer(shop: ShopState, offerIndex: number): boolean {
  const offer = shop.offers[offerIndex];
  if (!offer || offer.sold) return false;
  offer.locked = !offer.locked;
  return true;
}

export function refreshShop(ctx: RunShopContext, rng: Rng, waveNumber: number): boolean {
  const cost = refreshCost(ctx.shop.refreshCount);
  if (ctx.orbs < cost) return false;
  ctx.orbs -= cost;
  ctx.shop.refreshCount += 1;
  ctx.shop.offers = rollShopOffers(ctx.shop.offers, rng, waveNumber);
  return true;
}

/** 购买属性丹并即时结算（体魄丹同步提升当前气血与上限） */
export function buyPill(ctx: RunShopContext, kind: PillKind): boolean {
  const cost = pillPrice(kind, ctx.pills[kind]);
  if (ctx.orbs < cost) return false;
  ctx.orbs -= cost;
  ctx.pills[kind] += 1;
  if (kind === 'physique') {
    ctx.maxHp += 20;
    ctx.hp = Math.min(ctx.maxHp, ctx.hp + 20);
  }
  return true;
}
