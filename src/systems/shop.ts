// v3.0 波间坊市与阵眼编排纯逻辑（2×2 防卡手发牌、扫空免刷、6 灵珠改五行、拖拽换序与 2 合 1 升阶）

import { ELEMENT_META } from '../data/elements';
import { ITEM_BY_ID, ITEMS } from '../data/itemsData';
import { SHOP_PARAMS } from '../data/shop';
import { SKILL_BY_ID, SKILL_TIER_NAMES, SKILL_TIER_PRICES, SKILLS, STARTER_SKILL_IDS } from '../data/skillsData';
import type { ArtifactTier, Element, ItemDef, PillKind, SkillDef, SlotArtifact } from '../data/types';
import { V3_WAVES } from '../data/wavesData';
import type { Rng } from './rng';

export type ShopOfferKind = 'gongfa' | 'xinfa';

export interface ShopOffer {
  kind: ShopOfferKind;
  defId: string;
  tier: ArtifactTier;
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
  slotElements: Element[];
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
  readonly grantedFreeRefresh: boolean;
}

export interface SlotInteractResult {
  readonly ok: boolean;
  readonly action: 'merge' | 'swap' | 'none';
  readonly fromSlot: number;
  readonly toSlot: number;
  readonly defName: string;
  readonly newTier: ArtifactTier;
}

const FAIL_BUY: BuyResult = {
  ok: false, kind: 'gongfa', merged: false, slotIndex: -1, defName: '', newTier: 1, refunded: 0, grantedFreeRefresh: false,
};

export function artifactPrice(_defId: string, tier: ArtifactTier): number { return SKILL_TIER_PRICES[tier]; }

export function artifactSellValue(defId: string, tier: ArtifactTier): number {
  return Math.max(1, Math.floor(artifactPrice(defId, tier) * SHOP_PARAMS.sellRefundRatio));
}

export function changeElementCost(): number { return SHOP_PARAMS.changeElementCost; }

/** 坊市刷新费：4 + Math.floor(wave * 0.5) + 同波刷新次数 * 3；存在免费刷新时为 0 */
export function refreshCost(refreshCount: number, waveNumber = 1, freeLeft = 0): number {
  if (freeLeft > 0) return 0;
  return SHOP_PARAMS.baseRefreshCost + Math.floor(Math.max(1, waveNumber) * 0.5) + Math.max(0, refreshCount) * SHOP_PARAMS.refreshCostStep;
}

/** 开局从 W01–W08 全池随机抽 3 个直伤招式 */
export function rollStarterChoices(rng: Rng): SkillDef[] {
  const ids = [...STARTER_SKILL_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, 3).map((id) => SKILL_BY_ID[id]);
}

export function canDirectMerge(slots: readonly (SlotArtifact | null)[], defId: string, tier: ArtifactTier): number {
  if (tier >= 4) return -1;
  return slots.findIndex((s) => s !== null && s.defId === defId && s.tier === tier);
}

export function findMergePartner(slots: readonly (SlotArtifact | null)[], slotIndex: number): number {
  const item = slots[slotIndex];
  if (!item || item.tier >= 4) return -1;
  return slots.findIndex((other, i) => i !== slotIndex && other !== null && other.defId === item.defId && other.tier === item.tier);
}

export function isItemEligible(def: ItemDef, ownedItems: Readonly<Record<string, number>>): boolean {
  return def.maxStacks === null || (ownedItems[def.id] ?? 0) < def.maxStacks;
}

function rollTierByWave(rng: Rng, waveNumber: number): ArtifactTier {
  const weights = V3_WAVES[Math.max(0, Math.min(V3_WAVES.length - 1, waveNumber - 1))]?.tierWeights ?? [100, 0, 0, 0];
  let roll = rng() * (weights[0] + weights[1] + weights[2] + weights[3]);
  for (let i = 0; i < 4; i++) {
    roll -= weights[i];
    if (roll <= 0) return (i + 1) as ArtifactTier;
  }
  return 1;
}

function pickItemOffer(rng: Rng, waveNumber: number, ownedItems: Readonly<Record<string, number>>, excludeIds: Set<string>): ItemDef {
  const maxRarity = waveNumber >= 4 ? 3 : 2;
  const notDupUnique = (x: ItemDef): boolean => !(x.maxStacks === 1 && excludeIds.has(x.id));
  const eligible = ITEMS.filter((x) => isItemEligible(x, ownedItems) && notDupUnique(x));
  const bounded = eligible.filter((x) => x.rarity <= maxRarity);
  const pool = bounded.length > 0 ? bounded : eligible.length > 0 ? eligible : ITEMS.filter((x) => notDupUnique(x));
  const finalPool = pool.length > 0 ? pool : ITEMS;
  const targetRarity = waveNumber >= 7
    ? (rng() < 0.3 ? 3 : rng() < 0.72 ? 2 : 1)
    : waveNumber >= 4 ? (rng() < 0.14 ? 3 : rng() < 0.5 ? 2 : 1) : 1;
  const tierMatched = finalPool.filter((x) => x.rarity === targetRarity);
  const chosenPool = tierMatched.length > 0 ? tierMatched : finalPool;
  const picked = chosenPool[Math.floor(rng() * chosenPool.length)];
  if (picked.maxStacks === 1) excludeIds.add(picked.id);
  return picked;
}

function rollSkillOffer(rng: Rng, waveNumber: number, slots: readonly (SlotArtifact | null)[]): ShopOffer {
  const equipped = slots.filter((s): s is SlotArtifact => s !== null && s.tier < 4);
  const useBias = equipped.length > 0 && rng() < 0.2;
  const pickedId = useBias ? equipped[Math.floor(rng() * equipped.length)].defId : SKILLS[Math.floor(rng() * SKILLS.length)].id;
  const tier = rollTierByWave(rng, waveNumber);
  return { kind: 'gongfa', defId: pickedId, tier, price: artifactPrice(pickedId, tier), locked: false, sold: false };
}

function planOfferKinds(existing: readonly ShopOffer[], rng: Rng, waveNumber: number): ShopOfferKind[] {
  const kinds: (ShopOfferKind | null)[] = new Array(SHOP_PARAMS.offerCount).fill(null);
  let lockedSkills = 0;
  let lockedItems = 0;
  const unlocked: number[] = [];
  for (let i = 0; i < SHOP_PARAMS.offerCount; i++) {
    const prev = existing[i];
    if (prev && prev.locked && !prev.sold) {
      kinds[i] = prev.kind;
      if (prev.kind === 'gongfa') lockedSkills += 1;
      else lockedItems += 1;
    } else unlocked.push(i);
  }
  if (waveNumber <= 2) {
    let needSkills = Math.max(0, 2 - lockedSkills);
    let needItems = Math.max(0, 2 - lockedItems);
    for (const idx of unlocked) {
      if (needSkills > 0 && (idx < 2 || needItems === 0)) { kinds[idx] = 'gongfa'; needSkills -= 1; }
      else if (needItems > 0) { kinds[idx] = 'xinfa'; needItems -= 1; }
      else kinds[idx] = 'gongfa';
    }
  } else {
    const skillProb = waveNumber <= 5 ? 0.5 : 0.45;
    for (const idx of unlocked) kinds[idx] = rng() < skillProb ? 'gongfa' : 'xinfa';
    if (waveNumber <= 5 && unlocked.length > 0 && kinds.every((k) => k !== 'gongfa')) kinds[unlocked[0]] = 'gongfa';
  }
  return kinds as ShopOfferKind[];
}

export function rollShopOffers(
  existing: readonly ShopOffer[],
  rng: Rng,
  waveNumber: number,
  slots: readonly (SlotArtifact | null)[] = [],
  ownedXinfa: Readonly<Record<string, number>> = {},
): ShopOffer[] {
  const kinds = planOfferKinds(existing, rng, waveNumber);
  const excludeUnique = new Set<string>();
  for (const prev of existing) if (prev?.locked && !prev.sold && prev.kind === 'xinfa') excludeUnique.add(prev.defId);
  return kinds.map((kind, i) => {
    const prev = existing[i];
    if (prev && prev.locked && !prev.sold) return { ...prev };
    if (kind === 'gongfa') return rollSkillOffer(rng, waveNumber, slots);
    const item = pickItemOffer(rng, waveNumber, ownedXinfa, excludeUnique);
    return { kind: 'xinfa', defId: item.id, tier: item.rarity, price: item.price, locked: false, sold: false };
  });
}

export function createShopState(rng: Rng, waveNumber = 1, slots: readonly (SlotArtifact | null)[] = [], freeRefreshLeft = 0): ShopState {
  return { offers: rollShopOffers([], rng, waveNumber, slots, {}), refreshCount: 0, freeRefreshLeft };
}

export function openWaveShop(
  shop: ShopState,
  rng: Rng,
  waveNumber: number,
  slots: readonly (SlotArtifact | null)[] = [],
  ownedXinfa: Readonly<Record<string, number>> = {},
  freeRefreshLeft = 0,
): void {
  shop.refreshCount = 0;
  shop.freeRefreshLeft = freeRefreshLeft;
  shop.offers = rollShopOffers(shop.offers, rng, waveNumber, slots, ownedXinfa);
}

/** 第 4/9/14 波破境赐法三选一（Step 5 替换为大境界破境） */
export function rollBreakthroughChoices(rng: Rng, _slots: readonly (SlotArtifact | null)[], ownedItems: Readonly<Record<string, number>>): ItemDef[] {
  const eligible = ITEMS.filter((x) => isItemEligible(x, ownedItems));
  const picks: ItemDef[] = [];
  for (const rarity of [3, 2, 1] as const) {
    const bucket = eligible.filter((x) => x.rarity === rarity && !picks.includes(x));
    while (picks.length < 3 && bucket.length > 0) picks.push(bucket.splice(Math.floor(rng() * bucket.length), 1)[0]);
    if (picks.length >= 3) break;
  }
  return picks;
}

function checkShelfClearedBonus(shop: ShopState): boolean {
  if (shop.offers.length > 0 && shop.offers.every((o) => o.sold)) {
    shop.freeRefreshLeft += 1;
    return true;
  }
  return false;
}

function commitSkillBuy(
  ctx: RunShopContext,
  offer: ShopOffer,
  slotIndex: number,
  nextTier: ArtifactTier,
  merged: boolean,
  refunded: number,
): BuyResult {
  ctx.orbs = ctx.orbs + refunded - offer.price;
  offer.sold = true;
  offer.locked = false;
  ctx.slots[slotIndex] = { defId: offer.defId, tier: nextTier, element: ctx.slotElements[slotIndex] ?? 'metal' };
  return {
    ok: true, kind: 'gongfa', merged, slotIndex,
    defName: SKILL_BY_ID[offer.defId]?.name ?? offer.defId,
    newTier: nextTier, refunded, grantedFreeRefresh: checkShelfClearedBonus(ctx.shop),
  };
}

export function buyOffer(ctx: RunShopContext, offerIndex: number): BuyResult {
  const offer = ctx.shop.offers[offerIndex];
  if (!offer || offer.sold || ctx.orbs < offer.price) return FAIL_BUY;
  if (offer.kind === 'xinfa') {
    const item = ITEM_BY_ID[offer.defId];
    if (!item || !isItemEligible(item, ctx.ownedXinfa)) return FAIL_BUY;
    ctx.orbs -= offer.price;
    offer.sold = true;
    offer.locked = false;
    ctx.ownedXinfa[item.id] = (ctx.ownedXinfa[item.id] ?? 0) + 1;
    return { ok: true, kind: 'xinfa', merged: false, slotIndex: -1, defName: item.name, newTier: offer.tier, refunded: 0, grantedFreeRefresh: checkShelfClearedBonus(ctx.shop) };
  }
  const emptyIdx = ctx.slots.indexOf(null);
  if (emptyIdx >= 0) return commitSkillBuy(ctx, offer, emptyIdx, offer.tier, false, 0);
  const mergeIdx = canDirectMerge(ctx.slots, offer.defId, offer.tier);
  if (mergeIdx < 0) return FAIL_BUY;
  return commitSkillBuy(ctx, offer, mergeIdx, (ctx.slots[mergeIdx]!.tier + 1) as ArtifactTier, true, 0);
}

export function buyOfferIntoSlot(ctx: RunShopContext, offerIndex: number, targetSlotIdx: number): BuyResult {
  const offer = ctx.shop.offers[offerIndex];
  if (!offer || offer.sold || offer.kind !== 'gongfa' || targetSlotIdx < 0 || targetSlotIdx >= ctx.slots.length) return FAIL_BUY;
  const prev = ctx.slots[targetSlotIdx];
  if (!prev) return ctx.orbs >= offer.price ? commitSkillBuy(ctx, offer, targetSlotIdx, offer.tier, false, 0) : FAIL_BUY;
  if (prev.defId === offer.defId && prev.tier === offer.tier && prev.tier < 4) {
    return ctx.orbs >= offer.price ? commitSkillBuy(ctx, offer, targetSlotIdx, (prev.tier + 1) as ArtifactTier, true, 0) : FAIL_BUY;
  }
  const refund = artifactSellValue(prev.defId, prev.tier);
  if (ctx.orbs + refund < offer.price) return FAIL_BUY;
  return commitSkillBuy(ctx, offer, targetSlotIdx, offer.tier, false, refund);
}

export function interactSlots(slots: (SlotArtifact | null)[], slotElements: readonly Element[], fromIdx: number, toIdx: number): SlotInteractResult {
  if (fromIdx === toIdx || fromIdx < 0 || fromIdx >= slots.length || toIdx < 0 || toIdx >= slots.length) {
    return { ok: false, action: 'none', fromSlot: fromIdx, toSlot: toIdx, defName: '', newTier: 1 };
  }
  const a = slots[fromIdx];
  const b = slots[toIdx];
  if (!a && !b) return { ok: false, action: 'none', fromSlot: fromIdx, toSlot: toIdx, defName: '', newTier: 1 };
  if (a && b && a.defId === b.defId && a.tier === b.tier && a.tier < 4) {
    const nextTier = (b.tier + 1) as ArtifactTier;
    slots[toIdx] = { defId: b.defId, tier: nextTier, element: slotElements[toIdx] ?? b.element };
    slots[fromIdx] = null;
    return { ok: true, action: 'merge', fromSlot: fromIdx, toSlot: toIdx, defName: SKILL_BY_ID[b.defId]?.name ?? b.defId, newTier: nextTier };
  }
  slots[fromIdx] = b ? { ...b, element: slotElements[fromIdx] ?? b.element } : null;
  slots[toIdx] = a ? { ...a, element: slotElements[toIdx] ?? a.element } : null;
  return { ok: true, action: 'swap', fromSlot: fromIdx, toSlot: toIdx, defName: '', newTier: 1 };
}

export function setSlotElement(ctx: RunShopContext, slotIndex: number, targetElement: Element): { ok: boolean; element: Element | null } {
  const cost = changeElementCost();
  if (slotIndex < 0 || slotIndex >= ctx.slotElements.length) return { ok: false, element: null };
  if (ctx.slotElements[slotIndex] === targetElement || ctx.orbs < cost) return { ok: false, element: null };
  ctx.orbs -= cost;
  ctx.slotElements[slotIndex] = targetElement;
  if (ctx.slots[slotIndex]) ctx.slots[slotIndex]!.element = targetElement;
  return { ok: true, element: targetElement };
}

export function sellSlot(ctx: RunShopContext, slotIndex: number): { ok: boolean; refunded: number } {
  const item = ctx.slots[slotIndex];
  if (slotIndex < 0 || slotIndex >= ctx.slots.length || !item) return { ok: false, refunded: 0 };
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
  const cost = refreshCost(ctx.shop.refreshCount, waveNumber, ctx.shop.freeRefreshLeft);
  if (ctx.orbs < cost) return false;
  ctx.orbs -= cost;
  if (ctx.shop.freeRefreshLeft > 0) ctx.shop.freeRefreshLeft -= 1;
  else ctx.shop.refreshCount += 1;
  ctx.shop.offers = rollShopOffers(ctx.shop.offers, rng, waveNumber, ctx.slots, ctx.ownedXinfa);
  return true;
}

export function formatSlotBuyToast(res: BuyResult): string {
  if (!res.ok) return '';
  const tail = res.grantedFreeRefresh ? ' · 扫空4格送免刷!' : '';
  if (res.kind === 'xinfa') return `已购「${res.defName}」（生效）${tail}`;
  const tierTxt = `${SKILL_TIER_NAMES[res.newTier]}阶`;
  if (res.merged) return `「${res.defName}」并入 ${res.slotIndex + 1} 号阵眼，升至【${tierTxt}】！${tail}`;
  if (res.refunded > 0) return `「${res.defName}(${tierTxt})」装入 ${res.slotIndex + 1} 号阵眼（旧招退+${res.refunded}珠）${tail}`;
  return `「${res.defName}(${tierTxt})」已装入 ${res.slotIndex + 1} 号阵眼${tail}`;
}

export function formatSlotInteractToast(res: SlotInteractResult): string {
  if (!res.ok) return '';
  return res.action === 'merge'
    ? `「${res.defName}」2合1升至【${SKILL_TIER_NAMES[res.newTier]}阶】！`
    : `已调换 ${res.fromSlot + 1} 号与 ${res.toSlot + 1} 号阵眼招式`;
}

export function formatElementChangeToast(slotIndex: number, element: Element): string {
  return `已将 ${slotIndex + 1} 号阵眼改为【${ELEMENT_META[element].label}】`;
}
