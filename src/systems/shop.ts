// v2.0 波间坊市与第 4/9/14 波破境赐法规则（3+1商店、互斥过滤、拖拽换装与智能标签保底）

import { ARTIFACT_BY_ID, ARTIFACTS, STARTER_GONGFA_IDS, TIER_NAMES } from '../data/artifacts';
import { ELEMENTS_ORDER } from '../data/elements';
import { PILL_DEFS, PILL_EFFECTS, SHOP_PARAMS, SKILL_TIER_PRICE } from '../data/shop';
import type { ArtifactDef, ArtifactTier, BuildTag, Element, PillKind, SlotArtifact, XinfaDef } from '../data/types';
import { MVP_WAVES } from '../data/waves';
import { BREAKTHROUGH_IMMORTAL_IDS, XINFA_BY_ID, XINFAS } from '../data/xinfa';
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
  freeRefreshLeft: number;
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
  readonly defName: string;
  readonly newTier: ArtifactTier;
  readonly refunded: number;
}

export function artifactPrice(_defId: string, tier: ArtifactTier): number {
  return SKILL_TIER_PRICE[tier];
}

export function artifactSellValue(defId: string, tier: ArtifactTier): number {
  return Math.max(1, Math.floor(artifactPrice(defId, tier) * SHOP_PARAMS.sellRefundRatio));
}

export function refreshCost(refreshCount: number, freeLeft = 0): number {
  if (freeLeft > 0) return 0;
  return SHOP_PARAMS.baseRefreshCost + refreshCount * SHOP_PARAMS.refreshCostStep;
}

export function rerollElementCost(rerollDiscount = 0): number {
  return Math.max(1, SHOP_PARAMS.rerollElementCost - rerollDiscount);
}

export function pillPrice(kind: PillKind, boughtCount: number): number {
  const def = PILL_DEFS[kind];
  return def.basePrice + boughtCount * def.priceStep;
}

export function rollStarterChoices(rng: Rng): ArtifactDef[] {
  const ids = [...STARTER_GONGFA_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, 3).map((id) => ARTIFACT_BY_ID[id]);
}

function rollElement(rng: Rng, slots: readonly (SlotArtifact | null)[] = []): Element {
  const present = new Set<Element>();
  for (const s of slots) if (s) present.add(s.element);
  const missing = ELEMENTS_ORDER.filter((el) => !present.has(el));
  if (missing.length > 0 && rng() < 0.45) return missing[Math.floor(rng() * missing.length)];
  return ELEMENTS_ORDER[Math.floor(rng() * ELEMENTS_ORDER.length)];
}

export function canDirectMerge(slots: readonly (SlotArtifact | null)[], defId: string, tier: ArtifactTier): number {
  if (tier >= 4) return -1;
  return slots.findIndex((s) => s !== null && s.defId === defId && s.tier === tier);
}

export function canUpgradeHigherTier(slots: readonly (SlotArtifact | null)[], defId: string, offerTier: ArtifactTier): number {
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

export function isXinfaEligible(def: XinfaDef, ownedXinfa: Readonly<Record<string, number>>): boolean {
  if ((ownedXinfa[def.id] ?? 0) >= def.maxStacks) return false;
  if (def.mutuallyExclusiveIds) {
    for (const exId of def.mutuallyExclusiveIds) {
      if ((ownedXinfa[exId] ?? 0) > 0) return false;
    }
  }
  return true;
}

function rollTierByWave(rng: Rng, waveNumber: number): ArtifactTier {
  const weights = MVP_WAVES[Math.max(0, Math.min(MVP_WAVES.length - 1, waveNumber - 1))]?.tierWeights ?? [100, 0, 0, 0];
  const total = weights[0] + weights[1] + weights[2] + weights[3];
  let roll = rng() * total;
  for (let i = 0; i < 4; i++) {
    roll -= weights[i];
    if (roll <= 0) return (i + 1) as ArtifactTier;
  }
  return 1;
}

function pickXinfaOffer(rng: Rng, waveNumber: number, ownedXinfa: Readonly<Record<string, number>>): XinfaDef {
  const maxRarity = waveNumber >= 4 ? 3 : 2;
  const available = XINFAS.filter((x) => x.rarity <= maxRarity && isXinfaEligible(x, ownedXinfa));
  const pool = available.length > 0 ? available : XINFAS.filter((x) => isXinfaEligible(x, ownedXinfa));
  const finalPool = pool.length > 0 ? pool : XINFAS;
  const targetRarity = waveNumber >= 7 ? (rng() < 0.3 ? 3 : rng() < 0.72 ? 2 : 1) : waveNumber >= 4 ? (rng() < 0.14 ? 3 : rng() < 0.5 ? 2 : 1) : 1;
  const tierMatched = finalPool.filter((x) => x.rarity === targetRarity);
  const chosenPool = tierMatched.length > 0 ? tierMatched : finalPool;
  return chosenPool[Math.floor(rng() * chosenPool.length)];
}

function rollGongfaOffer(rng: Rng, waveNumber: number, slots: readonly (SlotArtifact | null)[]): ShopOffer {
  const equipped = slots.filter((s): s is SlotArtifact => s !== null && s.tier < 4);
  const filledCount = slots.filter((s) => s !== null).length;
  const useBias = equipped.length > 0 && filledCount >= 3 && rng() < 0.32;
  const pickedId = useBias ? equipped[Math.floor(rng() * equipped.length)].defId : ARTIFACTS[Math.floor(rng() * ARTIFACTS.length)].id;
  const tier = rollTierByWave(rng, waveNumber);
  return { kind: 'gongfa', defId: pickedId, tier, element: rollElement(rng, slots), price: artifactPrice(pickedId, tier), locked: false, sold: false };
}

function hasGuardOrSustain(slots: readonly (SlotArtifact | null)[]): boolean {
  return slots.some((s) => {
    const role = s ? ARTIFACT_BY_ID[s.defId]?.role : undefined;
    return role === 'guard' || role === 'sustain';
  });
}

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
    if (prev && prev.locked && !prev.sold) { offers.push({ ...prev }); continue; }
    if (i < 3) offers.push(rollGongfaOffer(rng, waveNumber, slots));
    else {
      const xf = pickXinfaOffer(rng, waveNumber, ownedXinfa);
      offers.push({ kind: 'xinfa', defId: xf.id, tier: xf.rarity, price: xf.price, locked: false, sold: false });
    }
  }
  const hasDef = offers.some((o) =>
    o.kind === 'gongfa' ? ['guard', 'sustain'].includes(ARTIFACT_BY_ID[o.defId]?.role ?? '') : ['P17', 'P18', 'P24'].includes(o.defId),
  );
  if (slots.length > 0 && !hasGuardOrSustain(slots) && !hasDef) {
    const idx = [2, 1, 0].find((i) => !offers[i].locked) ?? -1;
    if (idx >= 0) {
      const defPool = ARTIFACTS.filter((a) => a.role === 'guard' || a.role === 'sustain');
      const def = defPool[Math.floor(rng() * defPool.length)];
      offers[idx] = { kind: 'gongfa', defId: def.id, tier: 1, element: rollElement(rng, slots), price: artifactPrice(def.id, 1), locked: false, sold: false };
    }
  }
  return offers;
}

export function createShopState(rng: Rng, waveNumber = 1, slots: readonly (SlotArtifact | null)[] = [], freeRefreshLeft = 0): ShopState {
  return { offers: rollShopOffers([], rng, waveNumber, slots, {}), refreshCount: 0, freeRefreshLeft };
}

export function openWaveShop(shop: ShopState, rng: Rng, waveNumber: number, slots: readonly (SlotArtifact | null)[] = [], ownedXinfa: Readonly<Record<string, number>> = {}, freeRefreshLeft = 0): void {
  shop.refreshCount = 0;
  shop.freeRefreshLeft = freeRefreshLeft;
  shop.offers = rollShopOffers(shop.offers, rng, waveNumber, slots, ownedXinfa);
}

/** A08: 第 4/9/14 波破境赐法三选一（智能匹配当前 5 槽标签保底 1 本） */
export function rollBreakthroughChoices(
  rng: Rng,
  slots: readonly (SlotArtifact | null)[],
  ownedXinfa: Readonly<Record<string, number>>,
): XinfaDef[] {
  const activeTags = new Set<BuildTag>();
  for (const s of slots) {
    if (!s) continue;
    for (const tag of ARTIFACT_BY_ID[s.defId]?.tags ?? []) activeTags.add(tag);
    activeTags.add(s.element.toUpperCase() as BuildTag);
  }
  const immortals = BREAKTHROUGH_IMMORTAL_IDS.map((id) => XINFA_BY_ID[id]).filter((x) => x && isXinfaEligible(x, ownedXinfa));
  const spirits = XINFAS.filter((x) => x.rarity === 2 && isXinfaEligible(x, ownedXinfa));
  const pool = [...immortals];
  while (pool.length < 3 && spirits.length > 0) {
    const idx = Math.floor(rng() * spirits.length);
    pool.push(spirits.splice(idx, 1)[0]);
  }
  if (pool.length <= 3) return pool;

  const matched = pool.filter((x) => x.weightTags.some((t) => activeTags.has(t)));
  const picks: XinfaDef[] = [];
  if (matched.length > 0) picks.push(matched[Math.floor(rng() * matched.length)]);
  const rest = pool.filter((x) => !picks.includes(x));
  while (picks.length < 3 && rest.length > 0) {
    picks.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
  }
  return picks;
}

export function buyOffer(ctx: RunShopContext, offerIndex: number): BuyResult {
  const offer = ctx.shop.offers[offerIndex];
  if (!offer || offer.sold || ctx.orbs < offer.price) {
    return { ok: false, kind: offer?.kind ?? 'gongfa', merged: false, slotIndex: -1, defName: '', newTier: 1, refunded: 0 };
  }
  if (offer.kind === 'xinfa') {
    const xf = XINFA_BY_ID[offer.defId];
    if (!xf || !isXinfaEligible(xf, ctx.ownedXinfa)) return { ok: false, kind: 'xinfa', merged: false, slotIndex: -1, defName: '', newTier: 1, refunded: 0 };
    ctx.orbs -= offer.price; offer.sold = true; offer.locked = false;
    ctx.ownedXinfa[xf.id] = (ctx.ownedXinfa[xf.id] ?? 0) + 1;
    return { ok: true, kind: 'xinfa', merged: false, slotIndex: -1, defName: xf.name, newTier: offer.tier, refunded: 0 };
  }

  const def = ARTIFACT_BY_ID[offer.defId];
  const mergeIdx = canDirectMerge(ctx.slots, offer.defId, offer.tier);
  const higherIdx = mergeIdx >= 0 ? -1 : canUpgradeHigherTier(ctx.slots, offer.defId, offer.tier);
  const upgradeIdx = mergeIdx >= 0 ? mergeIdx : higherIdx;
  if (upgradeIdx >= 0) {
    const existing = ctx.slots[upgradeIdx]!;
    const nextTier = mergeIdx >= 0 ? ((existing.tier + 1) as ArtifactTier) : offer.tier;
    ctx.orbs -= offer.price; offer.sold = true; offer.locked = false;
    ctx.slots[upgradeIdx] = { defId: existing.defId, tier: nextTier, element: existing.element };
    cascadeMergeSlots(ctx.slots);
    const finalSlotIdx = ctx.slots.findIndex((s) => s?.defId === existing.defId && s.tier >= nextTier);
    const showIdx = finalSlotIdx >= 0 ? finalSlotIdx : upgradeIdx;
    const finalTier = ctx.slots[showIdx]?.tier ?? nextTier;
    return { ok: true, kind: 'gongfa', merged: true, slotIndex: showIdx, defName: def?.name ?? offer.defId, newTier: finalTier, refunded: 0 };
  }

  const emptyIdx = ctx.slots.indexOf(null);
  if (emptyIdx < 0) return { ok: false, kind: 'gongfa', merged: false, slotIndex: -1, defName: '', newTier: 1, refunded: 0 };
  ctx.orbs -= offer.price; offer.sold = true; offer.locked = false;
  ctx.slots[emptyIdx] = { defId: offer.defId, tier: offer.tier, element: offer.element ?? 'metal' };
  return { ok: true, kind: 'gongfa', merged: false, slotIndex: emptyIdx, defName: def?.name ?? offer.defId, newTier: offer.tier, refunded: 0 };
}

/** A09: 拖拽商店功法直接覆盖指定槽位（自动散功退珠，方便空槽流保空位） */
export function replaceSlotWithOffer(ctx: RunShopContext, offerIndex: number, targetSlotIdx: number): BuyResult {
  const offer = ctx.shop.offers[offerIndex];
  if (!offer || offer.sold || offer.kind !== 'gongfa' || targetSlotIdx < 0 || targetSlotIdx >= ctx.slots.length) {
    return { ok: false, kind: 'gongfa', merged: false, slotIndex: -1, defName: '', newTier: 1, refunded: 0 };
  }
  const prev = ctx.slots[targetSlotIdx];
  const refund = prev ? artifactSellValue(prev.defId, prev.tier) : 0;
  if (ctx.orbs + refund < offer.price) return { ok: false, kind: 'gongfa', merged: false, slotIndex: -1, defName: '', newTier: 1, refunded: 0 };
  if (prev && prev.defId === offer.defId) return buyOffer(ctx, offerIndex);

  ctx.orbs = ctx.orbs + refund - offer.price;
  offer.sold = true; offer.locked = false;
  ctx.slots[targetSlotIdx] = { defId: offer.defId, tier: offer.tier, element: offer.element ?? 'metal' };
  const def = ARTIFACT_BY_ID[offer.defId];
  return { ok: true, kind: 'gongfa', merged: false, slotIndex: targetSlotIdx, defName: def?.name ?? offer.defId, newTier: offer.tier, refunded: refund };
}

export function rerollSlotElement(ctx: RunShopContext, slotIndex: number, rng: Rng, rerollDiscount = 0): { ok: boolean; element: Element | null } {
  const cost = rerollElementCost(rerollDiscount);
  const item = ctx.slots[slotIndex];
  if (slotIndex < 0 || slotIndex >= ctx.slots.length || !item || ctx.orbs < cost) return { ok: false, element: null };
  const candidates = ELEMENTS_ORDER.filter((el) => el !== item.element);
  const next = candidates[Math.floor(rng() * candidates.length)];
  ctx.orbs -= cost; item.element = next;
  return { ok: true, element: next };
}

export function swapSlots(slots: (SlotArtifact | null)[], fromIdx: number, toIdx: number): boolean {
  if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= slots.length || toIdx < 0 || toIdx >= slots.length) return false;
  [slots[fromIdx], slots[toIdx]] = [slots[toIdx], slots[fromIdx]];
  return true;
}

export function sellSlot(ctx: RunShopContext, slotIndex: number): { ok: boolean; refunded: number } {
  const item = ctx.slots[slotIndex];
  if (slotIndex < 0 || slotIndex >= ctx.slots.length || !item) return { ok: false, refunded: 0 };
  const refunded = artifactSellValue(item.defId, item.tier);
  ctx.slots[slotIndex] = null; ctx.orbs += refunded;
  return { ok: true, refunded };
}

export function toggleLockOffer(shop: ShopState, offerIndex: number): boolean {
  const offer = shop.offers[offerIndex];
  if (!offer || offer.sold) return false;
  offer.locked = !offer.locked;
  return true;
}

export function refreshShop(ctx: RunShopContext, rng: Rng, waveNumber: number): boolean {
  const cost = refreshCost(ctx.shop.refreshCount, ctx.shop.freeRefreshLeft);
  if (ctx.orbs < cost) return false;
  ctx.orbs -= cost;
  if (ctx.shop.freeRefreshLeft > 0) ctx.shop.freeRefreshLeft -= 1;
  else ctx.shop.refreshCount += 1;
  ctx.shop.offers = rollShopOffers(ctx.shop.offers, rng, waveNumber, ctx.slots, ctx.ownedXinfa);
  return true;
}

export function buyPill(ctx: RunShopContext, kind: PillKind): boolean {
  const cost = pillPrice(kind, ctx.pills[kind]);
  if (ctx.orbs < cost) return false;
  ctx.orbs -= cost; ctx.pills[kind] += 1;
  if (kind === 'physique') { ctx.maxHp += PILL_EFFECTS.physiqueMaxHp; ctx.hp = Math.min(ctx.maxHp, ctx.hp + PILL_EFFECTS.physiqueMaxHp); }
  return true;
}

export function formatSlotBuyToast(res: BuyResult): string {
  if (!res.ok) return '';
  if (res.kind === 'xinfa') return `已修习被动心法「${res.defName}」（永久生效，不占功法槽）`;
  const tierTxt = `${TIER_NAMES[res.newTier]}阶`;
  if (res.merged) return `「${res.defName}」已并入 ${res.slotIndex + 1} 号槽，升至【${tierTxt}】！`;
  if (res.refunded > 0) return `「${res.defName} (${tierTxt})」已替换装入 ${res.slotIndex + 1} 号槽（原功法退珠 +${res.refunded}）`;
  return `「${res.defName} (${tierTxt})」已装入 ${res.slotIndex + 1} 号槽`;
}
