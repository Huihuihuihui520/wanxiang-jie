// 波间坊市规则：固定 3 功法 + 1 心法、缺口五行倾斜、高阶直接覆盖升阶、跨五行 2 合 1 与开局三选一（纯函数）

import { ARTIFACT_BY_ID, ARTIFACTS, STARTER_GONGFA_IDS, TIER_PRICE_MUL } from '../data/artifacts';
import { ELEMENTS_ORDER } from '../data/elements';
import { PILL_DEFS, SHOP_PARAMS } from '../data/shop';
import type { ArtifactDef, ArtifactTier, Element, PillKind, SlotArtifact, XinfaDef } from '../data/types';
import { XINFA_BY_ID, XINFAS } from '../data/xinfa';
import type { Rng } from './rng';

export type ShopOfferKind = 'gongfa' | 'xinfa';

export interface ShopOffer {
  kind: ShopOfferKind;
  defId: string;
  tier: ArtifactTier;
  element?: Element;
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
  ownedXinfa: Record<string, number>;
  orbs: number;
  hp: number;
  maxHp: number;
  pills: Record<PillKind, number>;
  shop: ShopState;
}

export interface BuyResult {
  readonly ok: boolean;
  readonly kind: ShopOfferKind;
  readonly merged: boolean;
  readonly slotIndex: number;
}

export function artifactPrice(defId: string, tier: ArtifactTier): number {
  const def = ARTIFACT_BY_ID[defId];
  return def ? def.basePrice * TIER_PRICE_MUL[tier] : 15;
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

/** 开局三选一：抽取 3 本不重复的初始攻击功法 */
export function rollStarterChoices(rng: Rng): ArtifactDef[] {
  const ids = [...STARTER_GONGFA_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }
  return ids.slice(0, 3).map((id) => ARTIFACT_BY_ID[id]);
}

function rollElement(rng: Rng, slots: readonly (SlotArtifact | null)[] = []): Element {
  const present = new Set<Element>();
  for (const s of slots) {
    if (s && s.defId !== 'taiji_turn') present.add(s.element);
  }
  const missing = ELEMENTS_ORDER.filter((el) => !present.has(el));
  if (missing.length > 0 && rng() < 0.45) {
    return missing[Math.floor(rng() * missing.length)];
  }
  return ELEMENTS_ORDER[Math.floor(rng() * ELEMENTS_ORDER.length)];
}

/** 查找是否存在同名同阶且未满阶的可 2 合 1 槽位 */
export function canDirectMerge(
  slots: readonly (SlotArtifact | null)[],
  defId: string,
  tier: ArtifactTier,
): number {
  if (tier >= 4) return -1;
  return slots.findIndex((s) => s !== null && s.defId === defId && s.tier === tier);
}

/** 查找是否存在同名但低于商店高阶品阶的可直接覆盖升级槽位（优先最低阶） */
export function canUpgradeHigherTier(
  slots: readonly (SlotArtifact | null)[],
  defId: string,
  offerTier: ArtifactTier,
): number {
  let bestIdx = -1;
  let lowestTier = offerTier;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (s && s.defId === defId && s.tier < lowestTier) {
      lowestTier = s.tier;
      bestIdx = i;
    }
  }
  return bestIdx;
}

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

function pickXinfaOffer(rng: Rng, waveNumber: number, ownedXinfa: Readonly<Record<string, number>>): XinfaDef {
  const maxRarity = waveNumber >= 4 ? 3 : 2;
  const available = XINFAS.filter(
    (x) => x.rarity <= maxRarity && (!x.unique || (ownedXinfa[x.id] ?? 0) === 0),
  );
  const pool = available.length > 0 ? available : XINFAS.filter((x) => !x.unique);
  const targetRarity = waveNumber >= 7 ? (rng() < 0.3 ? 3 : rng() < 0.72 ? 2 : 1) : waveNumber >= 4 ? (rng() < 0.14 ? 3 : rng() < 0.5 ? 2 : 1) : 1;
  const tierMatched = pool.filter((x) => x.rarity === targetRarity);
  const chosenPool = tierMatched.length > 0 ? tierMatched : pool;
  return chosenPool[Math.floor(rng() * chosenPool.length)];
}

function rollGongfaOffer(rng: Rng, waveNumber: number, slots: readonly (SlotArtifact | null)[]): ShopOffer {
  const equipped = slots.filter((s): s is SlotArtifact => s !== null && s.tier < 4);
  const filledCount = slots.filter((s) => s !== null).length;
  const useBias = equipped.length > 0 && filledCount >= 3 && rng() < 0.32;
  const pickedId = useBias
    ? equipped[Math.floor(rng() * equipped.length)].defId
    : ARTIFACTS[Math.floor(rng() * ARTIFACTS.length)].id;

  let tier: ArtifactTier = 1;
  if (waveNumber >= 7) {
    const r = rng();
    tier = r < 0.12 ? 3 : r < 0.45 ? 2 : 1;
  } else if (waveNumber >= 4 && rng() < 0.25) {
    tier = 2;
  }

  return {
    kind: 'gongfa',
    defId: pickedId,
    tier,
    element: rollElement(rng, slots),
    price: artifactPrice(pickedId, tier),
    locked: false,
    sold: false,
  };
}

function hasGuardOrSustain(slots: readonly (SlotArtifact | null)[]): boolean {
  return slots.some((s) => {
    if (!s) return false;
    const role = ARTIFACT_BY_ID[s.defId]?.role;
    return role === 'guard' || role === 'sustain';
  });
}

function isDefensiveOffer(offer: ShopOffer): boolean {
  if (offer.kind === 'gongfa') {
    const role = ARTIFACT_BY_ID[offer.defId]?.role;
    return role === 'guard' || role === 'sustain';
  }
  return XINFA_BY_ID[offer.defId]?.category === 'survival';
}

/** 生成固定 3 功法 + 1 心法商店商品（含缺口五行倾斜、已装备升阶倾斜与缺保命保底） */
export function rollShopOffers(
  existing: readonly ShopOffer[],
  rng: Rng,
  waveNumber: number,
  slots: readonly (SlotArtifact | null)[] = [],
  ownedXinfa: Readonly<Record<string, number>> = {},
): ShopOffer[] {
  const offers: ShopOffer[] = [];
  for (let i = 0; i < SHOP_PARAMS.offerCount; i++) {
    const prev = existing[i];
    if (prev && prev.locked && !prev.sold) {
      offers.push({ ...prev });
      continue;
    }
    if (i < 3) {
      offers.push(rollGongfaOffer(rng, waveNumber, slots));
    } else {
      const xf = pickXinfaOffer(rng, waveNumber, ownedXinfa);
      offers.push({
        kind: 'xinfa',
        defId: xf.id,
        tier: xf.rarity,
        price: xf.price,
        locked: false,
        sold: false,
      });
    }
  }

  if (slots.length > 0 && !hasGuardOrSustain(slots) && !offers.some(isDefensiveOffer)) {
    let targetIdx = -1;
    for (let i = 2; i >= 0; i--) {
      if (!offers[i].locked) { targetIdx = i; break; }
    }
    if (targetIdx >= 0) {
      const defPool = ARTIFACTS.filter((a) => a.role === 'guard' || a.role === 'sustain');
      const def = defPool[Math.floor(rng() * defPool.length)];
      offers[targetIdx] = {
        kind: 'gongfa',
        defId: def.id,
        tier: 1,
        element: rollElement(rng, slots),
        price: artifactPrice(def.id, 1),
        locked: false,
        sold: false,
      };
    }
  }
  return offers;
}

export function createShopState(
  rng: Rng,
  waveNumber = 1,
  slots: readonly (SlotArtifact | null)[] = [],
): ShopState {
  return {
    offers: rollShopOffers([], rng, waveNumber, slots, {}),
    refreshCount: 0,
  };
}

export function openWaveShop(
  shop: ShopState,
  rng: Rng,
  waveNumber: number,
  slots: readonly (SlotArtifact | null)[] = [],
  ownedXinfa: Readonly<Record<string, number>> = {},
): void {
  shop.refreshCount = 0;
  shop.offers = rollShopOffers(shop.offers, rng, waveNumber, slots, ownedXinfa);
}

/** 购买商品：心法无限叠加；功法优先 2 合 1，其次高阶直接替代低阶，最后放入空槽 */
export function buyOffer(ctx: RunShopContext, offerIndex: number): BuyResult {
  const offer = ctx.shop.offers[offerIndex];
  if (!offer || offer.sold || ctx.orbs < offer.price) {
    return { ok: false, kind: offer?.kind ?? 'gongfa', merged: false, slotIndex: -1 };
  }

  if (offer.kind === 'xinfa') {
    const xf = XINFA_BY_ID[offer.defId];
    if (!xf) return { ok: false, kind: 'xinfa', merged: false, slotIndex: -1 };
    ctx.orbs -= offer.price;
    offer.sold = true;
    offer.locked = false;
    ctx.ownedXinfa[xf.id] = (ctx.ownedXinfa[xf.id] ?? 0) + 1;
    return { ok: true, kind: 'xinfa', merged: false, slotIndex: -1 };
  }

  const mergeIdx = canDirectMerge(ctx.slots, offer.defId, offer.tier);
  const higherIdx = mergeIdx >= 0 ? -1 : canUpgradeHigherTier(ctx.slots, offer.defId, offer.tier);
  const upgradeIdx = mergeIdx >= 0 ? mergeIdx : higherIdx;
  if (upgradeIdx >= 0) {
    const existing = ctx.slots[upgradeIdx]!;
    const nextTier = mergeIdx >= 0 ? ((existing.tier + 1) as ArtifactTier) : offer.tier;
    ctx.orbs -= offer.price;
    offer.sold = true;
    offer.locked = false;
    ctx.slots[upgradeIdx] = {
      defId: existing.defId,
      tier: nextTier,
      element: existing.element,
    };
    cascadeMergeSlots(ctx.slots);
    return { ok: true, kind: 'gongfa', merged: true, slotIndex: upgradeIdx };
  }

  const emptyIdx = ctx.slots.indexOf(null);
  if (emptyIdx < 0) return { ok: false, kind: 'gongfa', merged: false, slotIndex: -1 };

  ctx.orbs -= offer.price;
  offer.sold = true;
  offer.locked = false;
  ctx.slots[emptyIdx] = {
    defId: offer.defId,
    tier: offer.tier,
    element: offer.element ?? 'metal',
  };
  return { ok: true, kind: 'gongfa', merged: false, slotIndex: emptyIdx };
}

/** 消耗灵珠将选中槽位功法重洗为另一种不同五行（太极转不可重洗） */
export function rerollSlotElement(
  ctx: RunShopContext,
  slotIndex: number,
  rng: Rng,
): { ok: boolean; element: Element | null } {
  if (slotIndex < 0 || slotIndex >= ctx.slots.length) return { ok: false, element: null };
  const item = ctx.slots[slotIndex];
  if (!item || item.defId === 'taiji_turn' || ctx.orbs < SHOP_PARAMS.rerollElementCost) {
    return { ok: false, element: null };
  }
  const candidates = ELEMENTS_ORDER.filter((el) => el !== item.element);
  const next = candidates[Math.floor(rng() * candidates.length)];
  ctx.orbs -= SHOP_PARAMS.rerollElementCost;
  item.element = next;
  return { ok: true, element: next };
}

export function swapSlots(slots: (SlotArtifact | null)[], fromIdx: number, toIdx: number): boolean {
  if (fromIdx === toIdx) return false;
  if (fromIdx < 0 || fromIdx >= slots.length || toIdx < 0 || toIdx >= slots.length) return false;
  const tmp = slots[fromIdx];
  slots[fromIdx] = slots[toIdx];
  slots[toIdx] = tmp;
  return true;
}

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
  ctx.shop.offers = rollShopOffers(ctx.shop.offers, rng, waveNumber, ctx.slots, ctx.ownedXinfa);
  return true;
}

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
