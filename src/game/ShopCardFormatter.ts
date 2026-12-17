// 竖屏 2×2 坊市卡片、8 维速览条与红绿正负词条格式化（适配 v3.0 招式 W01–W08 与 24 道具）

import { ITEM_BY_ID, ITEM_RARITY_META } from '../data/itemsData';
import {
  SKILL_BY_ID,
  SKILL_CATEGORY_LABELS,
  SKILL_TIER_BASE_MUL,
  SKILL_TIER_NAMES,
  SKILL_TIER_SCALE_MUL,
} from '../data/skillsData';
import type { ArtifactTier, SkillDef, SlotArtifact } from '../data/types';
import { canDirectMerge, type ShopOffer } from '../systems/shop';
import type { PlayerStats } from '../systems/stats';

export interface FormattedOfferCard {
  readonly fillHex: number;
  readonly strokeHex: number;
  readonly strokeWidth: number;
  readonly badgeText: string;
  readonly badgeColor: string;
  readonly titleText: string;
  readonly titleColor: string;
  readonly prosText: string;
  readonly prosColor: string;
  readonly consText: string;
  readonly consColor: string;
  readonly priceText: string;
  readonly priceColor: string;
  readonly tagText: string;
  readonly tagColor: string;
}

const TIER_BORDER_COLORS: Record<ArtifactTier, number> = {
  1: 0x38bdf8,
  2: 0xa78bfa,
  3: 0xf59e0b,
  4: 0xf43f5e,
};

const TIER_TITLE_COLORS: Record<ArtifactTier, string> = {
  1: '#e2e8f0',
  2: '#c4b5fd',
  3: '#fcd34d',
  4: '#fda4af',
};

function formatSkillScaleFormula(def: SkillDef, tier: ArtifactTier): string {
  const sMul = SKILL_TIER_SCALE_MUL[tier];
  const parts: string[] = [];
  if (def.strScale > 0) parts.push(`${Math.round(def.strScale * sMul * 100)}%力道`);
  if (def.sprScale > 0) parts.push(`${Math.round(def.sprScale * sMul * 100)}%灵力`);
  if (def.hpScale > 0) parts.push(`${Math.round(def.hpScale * sMul * 100)}%气血`);
  return parts.join('+');
}

export function formatSlotSubtitle(item: SlotArtifact): string {
  const def = SKILL_BY_ID[item.defId];
  return `${SKILL_TIER_NAMES[item.tier]}阶·${def ? SKILL_CATEGORY_LABELS[def.category] : '招式'}`;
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
    const hasCons = item.consText.length > 0;
    return {
      fillHex: 0x1e1830,
      strokeHex: rMeta.hex,
      strokeWidth: 2,
      badgeText: `${rMeta.label}·${kindLabel}`,
      badgeColor: rMeta.css,
      titleText: item.name,
      titleColor: '#f8fafc',
      prosText: item.kind === 'rule'
        ? (item.ruleDesc ?? item.prosText.join('、'))
        : item.prosText.map((s) => `▲ ${s}`).join('  '),
      prosColor: '#4ade80',
      consText: hasCons ? item.consText.map((s) => `▼ ${s}`).join('  ') : '✓ 纯正增益（无负面）',
      consColor: hasCons ? '#f87171' : '#94a3b8',
      priceText: `${offer.price} 珠`,
      priceColor: affordable ? '#fbbf24' : '#f87171',
      tagText: item.maxStacks === null ? '可叠层' : item.maxStacks === 1 ? '唯一心法' : `限叠${item.maxStacks}层`,
      tagColor: '#c4b5fd',
    };
  }

  const def = SKILL_BY_ID[offer.defId];
  const mergeable = canDirectMerge(slots, offer.defId, offer.tier) >= 0;
  const hasEmpty = slots.some((s) => s === null);
  const scaledDmg = Math.round(def.baseDamage * SKILL_TIER_BASE_MUL[offer.tier]);
  const scaleStr = formatSkillScaleFormula(def, offer.tier);

  return {
    fillHex: 0x162033,
    strokeHex: mergeable ? 0xfbbf24 : TIER_BORDER_COLORS[offer.tier],
    strokeWidth: mergeable ? 2.5 : 1.8,
    badgeText: `${SKILL_TIER_NAMES[offer.tier]}阶·${SKILL_CATEGORY_LABELS[def.category]}`,
    badgeColor: TIER_TITLE_COLORS[offer.tier],
    titleText: def.name,
    titleColor: '#f8fafc',
    prosText: `伤 ${scaledDmg} (+${scaleStr})\n冷却 ${(def.cooldownMs / 1000).toFixed(2)}s · 暴 ${def.critMult}×`,
    prosColor: '#e2e8f0',
    consText: def.tier4PerkDesc,
    consColor: '#94a3b8',
    priceText: `${offer.price} 珠`,
    priceColor: affordable ? '#fbbf24' : '#f87171',
    tagText: mergeable ? '✦ 可2合1升阶!' : hasEmpty ? '点买或拖入阵眼' : '拖至阵眼替换',
    tagColor: mergeable ? '#fbbf24' : '#7dd3fc',
  };
}

export function formatCompactStatsBar(stats: PlayerStats, hp: number): string {
  const atk = Math.round(stats.atkSpeedPct * 100);
  const crit = Math.round(stats.critRate * 100);
  const ls = Math.round(stats.lifestealRate * 100);
  return `血${Math.ceil(hp)}/${stats.maxHp} 护${stats.armor} 速${Math.round(stats.moveSpeed)} 力${stats.strength} 灵${stats.spirit} 攻速${atk >= 0 ? '+' : ''}${atk}% 暴${crit}% 吸${ls}%`;
}
