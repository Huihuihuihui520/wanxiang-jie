// 坊市卡片文案格式化辅助（功法定位、五行词条、3/4阶质变与心法摘要）

import { ARTIFACT_BY_ID, ROLE_LABELS, TIER_NAMES } from '../data/artifacts';
import { ELEMENT_META, ELEMENT_TRAIT_DESC } from '../data/elements';
import type { SlotArtifact } from '../data/types';
import { XINFA_BY_ID, XINFA_CATEGORY_LABELS, XINFA_RARITY_META } from '../data/xinfa';
import { canDirectMerge, type ShopOffer } from '../systems/shop';
import { countOwnedXinfa } from '../systems/xinfa';

export interface FormattedOfferCard {
  readonly strokeHex: number;
  readonly strokeWidth: number;
  readonly titleText: string;
  readonly titleColor: string;
  readonly descText: string;
  readonly descColor: string;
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
      strokeHex: rMeta.hex,
      strokeWidth: 2,
      titleText: `${rMeta.label} · ${xf.name}`,
      titleColor: rMeta.css,
      descText: `${XINFA_CATEGORY_LABELS[xf.category]}类｜${xf.desc}\n价格：${offer.price} 灵珠`,
      descColor: affordable ? '#e2e8f0' : '#f87171',
      tagText: xf.unique ? '唯一心法 · 永久生效' : '可叠层 · 永久生效',
      tagColor: '#a78bfa',
    };
  }

  const def = ARTIFACT_BY_ID[offer.defId];
  const el = offer.element ?? 'metal';
  const meta = ELEMENT_META[el];
  const mergeable = canDirectMerge(slots, offer.defId, offer.tier) >= 0;
  const tierHint = offer.tier >= 4 ? ` ｜ ${def.tier4Desc}` : offer.tier >= 3 ? ` ｜ ${def.tier3Desc}` : '';
  return {
    strokeHex: mergeable ? 0xfbbf24 : meta.hex,
    strokeWidth: mergeable ? 2.5 : 1.8,
    titleText: `${meta.label}·${def.name} [${TIER_NAMES[offer.tier]}阶]`,
    titleColor: meta.css,
    descText: `${ROLE_LABELS[def.role]}·${ELEMENT_TRAIT_DESC[el]}｜${def.desc}${tierHint}\n价格：${offer.price} 灵珠`,
    descColor: affordable ? '#e2e8f0' : '#f87171',
    tagText: mergeable ? '可跨五行2合1升阶!' : `3阶质变：${def.tier3Desc.replace('3阶：', '')}`,
    tagColor: mergeable ? '#fbbf24' : '#94a3b8',
  };
}

export function formatOwnedXinfaSummary(owned: Readonly<Record<string, number>>): string {
  const total = countOwnedXinfa(owned);
  if (total === 0) return '已修心法：暂无（购买心法可无限叠加永久生效）';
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
