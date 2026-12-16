// 坊市卡片文案与悬停详表格式化（适配 v3.0 招式 W01–W08 与 5 槽并发阵眼）

import { ELEMENT_META } from '../data/elements';
import { ITEM_BY_ID, ITEM_RARITY_META } from '../data/itemsData';
import { SKILL_BY_ID, SKILL_CATEGORY_LABELS, SKILL_TIER_NAMES } from '../data/skillsData';
import type { SlotArtifact } from '../data/types';
import { canDirectMerge, canUpgradeHigherTier, type ShopOffer } from '../systems/shop';
import { countOwnedItems } from '../systems/stats';
import { formatElementRelationHint } from './WuXingDiagram';

export interface FormattedOfferCard {
  readonly fillHex: number;
  readonly strokeHex: number;
  readonly strokeWidth: number;
  readonly titleText: string;
  readonly titleColor: string;
  readonly descText: string;
  readonly descColor: string;
  readonly priceText: string;
  readonly priceColor: string;
  readonly tagText: string;
  readonly tagColor: string;
}

export function formatSlotSubtitle(item: SlotArtifact): string {
  const def = SKILL_BY_ID[item.defId];
  return `${SKILL_TIER_NAMES[item.tier]}阶 · ${def ? SKILL_CATEGORY_LABELS[def.category] : '招式'}`;
}

export function formatOfferCard(
  offer: ShopOffer,
  slots: readonly (SlotArtifact | null)[],
  orbs: number,
): FormattedOfferCard {
  const affordable = orbs >= offer.price;
  if (offer.kind === 'xinfa') {
    const item = ITEM_BY_ID[offer.defId];
    const rMeta = ITEM_RARITY_META[item.rarity];
    const kindLabel = item.kind === 'rule' ? '规则心法' : '丹药秘籍';
    const stackLabel = item.maxStacks === null ? '可无限叠层' : '唯一';
    return {
      fillHex: 0x241b35,
      strokeHex: rMeta.hex,
      strokeWidth: 2,
      titleText: `[${kindLabel}] ${item.name}`,
      titleColor: rMeta.css,
      descText: `${rMeta.label}·${kindLabel}\n${item.desc}`,
      descColor: '#f1f5f9',
      priceText: `${offer.price} 灵珠`,
      priceColor: affordable ? '#fbbf24' : '#f87171',
      tagText: `${stackLabel}·不占阵眼`,
      tagColor: '#c4b5fd',
    };
  }

  const def = SKILL_BY_ID[offer.defId];
  const el = offer.element ?? 'metal';
  const meta = ELEMENT_META[el];
  const mergeable = canDirectMerge(slots, offer.defId, offer.tier) >= 0;
  const higherUpgrade = !mergeable && canUpgradeHigherTier(slots, offer.defId, offer.tier) >= 0;
  const upgradeable = mergeable || higherUpgrade;

  const tagText = mergeable
    ? '✦ 可2合1升阶!'
    : higherUpgrade
      ? `✦ 直升${SKILL_TIER_NAMES[offer.tier]}阶!`
      : `${SKILL_CATEGORY_LABELS[def.category]} · 冷却 ${(def.cooldownMs / 1000).toFixed(2)}s`;

  return {
    fillHex: 0x1e293b,
    strokeHex: upgradeable ? 0xfbbf24 : meta.hex,
    strokeWidth: upgradeable ? 2.5 : 1.8,
    titleText: `${meta.label}·${def.name} [${SKILL_TIER_NAMES[offer.tier]}阶]`,
    titleColor: meta.css,
    descText: `${def.desc}`,
    descColor: '#f1f5f9',
    priceText: `${offer.price} 灵珠`,
    priceColor: affordable ? '#fbbf24' : '#f87171',
    tagText,
    tagColor: upgradeable ? '#fbbf24' : '#93c5fd',
  };
}

export function formatOfferHoverDetail(offer: ShopOffer, reverseGen = false): string {
  if (offer.kind === 'xinfa') {
    const item = ITEM_BY_ID[offer.defId];
    const kindLabel = item.kind === 'rule' ? '规则心法' : '丹药秘籍';
    return `【${item.name}】(${ITEM_RARITY_META[item.rarity].label}·${kindLabel})：${item.desc}`;
  }
  const def = SKILL_BY_ID[offer.defId];
  const el = offer.element ?? 'metal';
  return `【${ELEMENT_META[el].label}·${def.name}】${formatElementRelationHint(el, reverseGen)} ｜ ${def.tier4PerkDesc}`;
}

export function formatSlotHoverDetail(item: SlotArtifact, reverseGen = false): string {
  const def = SKILL_BY_ID[item.defId];
  return `【${ELEMENT_META[item.element].label}·${def.name}(${SKILL_TIER_NAMES[item.tier]}阶)】${formatElementRelationHint(item.element, reverseGen)} ｜ ${def.desc}`;
}

export function formatOwnedXinfaSummary(owned: Readonly<Record<string, number>>): string {
  const total = countOwnedItems(owned);
  if (total === 0) return '已服丹药/心法：暂无（购买第4格立即生效，悬停任意招式/阵眼可查看详尽词条与五行生克）';
  const entries: string[] = [];
  for (const [id, count] of Object.entries(owned)) {
    if (count <= 0) continue;
    const def = ITEM_BY_ID[id];
    if (!def) continue;
    entries.push(count > 1 ? `${def.name}×${count}` : def.name);
  }
  const shown = entries.slice(0, 5).join(' · ');
  const tail = entries.length > 5 ? ` 等${entries.length}种` : '';
  return `已修丹药/心法(${total})：${shown}${tail}  （悬停卡片可查 4 阶福利与阵眼生克）`;
}
