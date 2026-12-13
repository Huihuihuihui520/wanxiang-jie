// 坊市卡片文案格式化辅助（分离价格与标签避免重叠，突出心法与高阶直接升级）

import { ARTIFACT_BY_ID, ROLE_LABELS, TIER_NAMES } from '../data/artifacts';
import { ELEMENT_META, ELEMENT_TRAIT_DESC } from '../data/elements';
import type { SlotArtifact } from '../data/types';
import { XINFA_BY_ID, XINFA_CATEGORY_LABELS, XINFA_RARITY_META } from '../data/xinfa';
import { canDirectMerge, canUpgradeHigherTier, type ShopOffer } from '../systems/shop';
import { countOwnedXinfa } from '../systems/xinfa';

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
  const def = ARTIFACT_BY_ID[item.defId];
  return `${TIER_NAMES[item.tier]}阶 · ${ROLE_LABELS[def.role]}`;
}

export function formatOfferCard(
  offer: ShopOffer,
  slots: readonly (SlotArtifact | null)[],
  orbs: number,
): FormattedOfferCard {
  const affordable = orbs >= offer.price;
  if (offer.kind === 'xinfa') {
    const xf = XINFA_BY_ID[offer.defId];
    const rMeta = XINFA_RARITY_META[xf.rarity];
    return {
      fillHex: 0x241b35,
      strokeHex: rMeta.hex,
      strokeWidth: 2,
      titleText: `[心法] ${xf.name}`,
      titleColor: rMeta.css,
      descText: `${rMeta.label}·${XINFA_CATEGORY_LABELS[xf.category]}｜${xf.desc}`,
      descColor: '#e2e8f0',
      priceText: `${offer.price} 灵珠`,
      priceColor: affordable ? '#fbbf24' : '#f87171',
      tagText: xf.unique ? '唯一被动·不占槽' : '可叠层·不占槽',
      tagColor: '#c4b5fd',
    };
  }

  const def = ARTIFACT_BY_ID[offer.defId];
  const isTaiji = def.id === 'taiji_turn';
  const el = offer.element ?? 'metal';
  const meta = ELEMENT_META[el];
  const mergeable = canDirectMerge(slots, offer.defId, offer.tier) >= 0;
  const higherUpgrade = !mergeable && canUpgradeHigherTier(slots, offer.defId, offer.tier) >= 0;
  const upgradeable = mergeable || higherUpgrade;
  const tierHint = offer.tier >= 4 ? ` ${def.tier4Desc}` : offer.tier >= 3 ? ` ${def.tier3Desc}` : '';

  const tagText = mergeable
    ? '可2合1升阶!'
    : higherUpgrade
      ? `可直接升至${TIER_NAMES[offer.tier]}阶!`
      : `3阶：${def.tier3Desc.replace('3阶：', '')}`;

  return {
    fillHex: 0x1e293b,
    strokeHex: upgradeable ? 0xfbbf24 : isTaiji ? 0xf5d061 : meta.hex,
    strokeWidth: upgradeable ? 2.5 : 1.8,
    titleText: `${isTaiji ? '太' : meta.label}·${def.name} [${TIER_NAMES[offer.tier]}阶]`,
    titleColor: isTaiji ? '#f8fafc' : meta.css,
    descText: `${ROLE_LABELS[def.role]}·${isTaiji ? '前后万能相生' : ELEMENT_TRAIT_DESC[el]}｜${def.desc}${tierHint}`,
    descColor: '#e2e8f0',
    priceText: `${offer.price} 灵珠`,
    priceColor: affordable ? '#fbbf24' : '#f87171',
    tagText,
    tagColor: upgradeable ? '#fbbf24' : '#94a3b8',
  };
}

export function formatOwnedXinfaSummary(owned: Readonly<Record<string, number>>): string {
  const total = countOwnedXinfa(owned);
  if (total === 0) return '已修心法：暂无（第4格心法购买后永久生效、无槽位上限）';
  const entries: string[] = [];
  for (const [id, count] of Object.entries(owned)) {
    if (count <= 0) continue;
    const def = XINFA_BY_ID[id];
    if (!def) continue;
    entries.push(count > 1 ? `${def.name}×${count}` : def.name);
  }
  const shown = entries.slice(0, 6).join(' · ');
  const tail = entries.length > 6 ? ` 等${entries.length}种` : '';
  return `已修心法(${total})：${shown}${tail}`;
}
