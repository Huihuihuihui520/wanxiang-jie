// v3.0 全部 8 个无属性基础招式（W01–W08）与 1–4 阶升阶倍率（唯一真相来源：docs/v3-spec.md）

import type { ArtifactTier, Element, SkillCategory, SkillDef, SkillId, SlotArtifact } from './types';

export const SKILL_TIER_NAMES: Record<ArtifactTier, string> = {
  1: '凡',
  2: '灵',
  3: '仙',
  4: '神',
};

/** 1–4 阶基伤统一倍率 */
export const SKILL_TIER_BASE_MUL: Record<ArtifactTier, number> = {
  1: 1.0,
  2: 1.5,
  3: 2.2,
  4: 3.2,
};

/** 1–4 阶属性缩放统一倍率 */
export const SKILL_TIER_SCALE_MUL: Record<ArtifactTier, number> = {
  1: 1.0,
  2: 1.2,
  3: 1.45,
  4: 1.75,
};

/** 1–4 阶商店统一定价 */
export const SKILL_TIER_PRICES: Record<ArtifactTier, number> = {
  1: 12,
  2: 24,
  3: 44,
  4: 76,
};

export const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  melee: '近战',
  ranged: '远程',
  magic: '术法',
};

/** 开局默认 5 阵眼五行顺序：0:金, 1:水, 2:木, 3:火, 4:土 */
export const DEFAULT_SLOT_ELEMENTS: readonly [Element, Element, Element, Element, Element] = [
  'metal',
  'water',
  'wood',
  'fire',
  'earth',
];

export const SKILLS: readonly SkillDef[] = [
  {
    id: 'W01',
    name: '断玉短匕',
    category: 'melee',
    shape: 'line_stab',
    baseDamage: 8,
    strScale: 0.65,
    sprScale: 0,
    hpScale: 0,
    cooldownMs: 380,
    range: 130,
    widthOrRadius: 26,
    arcDeg: 0,
    projectileCount: 1,
    projectileSpeed: 0,
    basePierce: 999,
    knockback: 60,
    critMult: 2.2,
    tier4PerkDesc: '4阶：攻击范围 +20%',
    desc: '近战·直线快刺（宽26px全穿透），基础8伤+65%力道，暴击2.2×',
    vfxId: 'double_slash',
    tags: ['OVERCOMING', 'GENERIC'],
  },
  {
    id: 'W02',
    name: '玄铁重剑',
    category: 'melee',
    shape: 'sector_sweep',
    baseDamage: 18,
    strScale: 0.95,
    sprScale: 0,
    hpScale: 0,
    cooldownMs: 950,
    range: 175,
    widthOrRadius: 175,
    arcDeg: 110,
    projectileCount: 1,
    projectileSpeed: 0,
    basePierce: 999,
    knockback: 150,
    critMult: 1.8,
    tier4PerkDesc: '4阶：攻击范围 +20%',
    desc: '近战·110°扇面横扫（全穿透），基础18伤+95%力道，暴击1.8×',
    vfxId: 'fx_whisk_sweep',
    tags: ['OVERCOMING', 'GENERIC'],
  },
  {
    id: 'W03',
    name: '镇岳重锤',
    category: 'melee',
    shape: 'sector_sweep',
    baseDamage: 26,
    strScale: 1.1,
    sprScale: 0,
    hpScale: 0.15,
    cooldownMs: 1550,
    range: 205,
    widthOrRadius: 205,
    arcDeg: 140,
    projectileCount: 1,
    projectileSpeed: 0,
    basePierce: 999,
    knockback: 260,
    critMult: 1.6,
    tier4PerkDesc: '4阶：攻击范围 +20%',
    desc: '近战·140°大扇面重砸（全穿透），基础26伤+110%力道+15%气血',
    vfxId: 'fx_star_impact',
    tags: ['EARTH', 'OVERCOMING'],
  },
  {
    id: 'W04',
    name: '连珠飞针',
    category: 'ranged',
    shape: 'proj_single',
    baseDamage: 7,
    strScale: 0,
    sprScale: 0.55,
    hpScale: 0,
    cooldownMs: 300,
    range: 420,
    widthOrRadius: 5,
    arcDeg: 0,
    projectileCount: 1,
    projectileSpeed: 760,
    basePierce: 0,
    knockback: 40,
    critMult: 1.6,
    tier4PerkDesc: '4阶：基础穿透 +1',
    desc: '远程·极速单点小圆弹（r=5px），基础7伤+55%灵力，0.30s极快冷却',
    vfxId: 'proj_needle',
    tags: ['PROJECTILE', 'GRAND_CYCLE'],
  },
  {
    id: 'W05',
    name: '穿云重矢',
    category: 'ranged',
    shape: 'proj_pierce',
    baseDamage: 24,
    strScale: 0,
    sprScale: 1.2,
    hpScale: 0,
    cooldownMs: 1300,
    range: 580,
    widthOrRadius: 7,
    arcDeg: 0,
    projectileCount: 1,
    projectileSpeed: 820,
    basePierce: 3,
    knockback: 110,
    critMult: 2.0,
    tier4PerkDesc: '4阶：基础穿透 +2（共5穿）',
    desc: '远程·高速直线长箭（3穿透），基础24伤+120%灵力，暴击2.0×',
    vfxId: 'proj_flying_sword',
    tags: ['PROJECTILE', 'SNIPER'],
  },
  {
    id: 'W06',
    name: '散花镖',
    category: 'ranged',
    shape: 'proj_fan',
    baseDamage: 6,
    strScale: 0,
    sprScale: 0.4,
    hpScale: 0,
    cooldownMs: 850,
    range: 360,
    widthOrRadius: 5,
    arcDeg: 40,
    projectileCount: 5,
    projectileSpeed: 700,
    basePierce: 0,
    knockback: 50,
    critMult: 1.6,
    tier4PerkDesc: '4阶：齐射数量增至 7 发',
    desc: '远程·40°扇形齐射5发，每发6伤+40%灵力',
    vfxId: 'proj_needle',
    tags: ['PROJECTILE', 'SHOTGUN'],
  },
  {
    id: 'W07',
    name: '烈风符扇',
    category: 'magic',
    shape: 'proj_wave',
    baseDamage: 15,
    strScale: 0,
    sprScale: 0.95,
    hpScale: 0,
    cooldownMs: 900,
    range: 320,
    widthOrRadius: 56,
    arcDeg: 0,
    projectileCount: 1,
    projectileSpeed: 480,
    basePierce: 999,
    knockback: 110,
    critMult: 1.5,
    tier4PerkDesc: '4阶：月牙波宽度 +25%',
    desc: '术法·宽56px穿透月牙波，基础15伤+95%灵力',
    vfxId: 'proj_qi_blade',
    tags: ['PROJECTILE', 'OVERCOMING'],
  },
  {
    id: 'W08',
    name: '落雷法印',
    category: 'magic',
    shape: 'aoe_lightning',
    baseDamage: 22,
    strScale: 0,
    sprScale: 1.15,
    hpScale: 0,
    cooldownMs: 1250,
    range: 480,
    widthOrRadius: 72,
    arcDeg: 0,
    projectileCount: 1,
    projectileSpeed: 0,
    basePierce: 999,
    knockback: 80,
    critMult: 1.8,
    tier4PerkDesc: '4阶：落雷半径 +25%',
    desc: '术法·锁定怪群正圆瞬发落雷（r=72px），基础22伤+115%灵力',
    vfxId: 'lightning_strike',
    tags: ['LIGHTNING', 'OVERCOMING'],
  },
];

export const SKILL_BY_ID: Record<string, SkillDef> = Object.fromEntries(
  SKILLS.map((s) => [s.id, s]),
);

/** 开局 3 选 1 候选池：全部 8 个无属性基础招式 */
export const STARTER_SKILL_IDS: readonly SkillId[] = ['W01', 'W02', 'W03', 'W04', 'W05', 'W06', 'W07', 'W08'];

export function createDefaultSlotElements(): Element[] {
  return [...DEFAULT_SLOT_ELEMENTS];
}

export function createStartingSlots(
  defId = 'W01',
  element: Element = DEFAULT_SLOT_ELEMENTS[0],
): (SlotArtifact | null)[] {
  return [{ defId, tier: 1, element }, null, null, null, null];
}

export interface EffectiveSkillParams {
  readonly range: number;
  readonly widthOrRadius: number;
  readonly projectileCount: number;
  readonly basePierce: number;
}

/** 计算招式在当前品阶（含 4 阶轻量福利）下的基础几何与弹道参数 */
export function getEffectiveSkillParams(skill: SkillDef, tier: ArtifactTier): EffectiveSkillParams {
  if (tier < 4) {
    return {
      range: skill.range,
      widthOrRadius: skill.widthOrRadius,
      projectileCount: skill.projectileCount,
      basePierce: skill.basePierce,
    };
  }
  switch (skill.id) {
    case 'W01':
    case 'W02':
    case 'W03':
      return {
        range: Math.round(skill.range * 1.2),
        widthOrRadius: skill.category === 'melee' && skill.shape === 'sector_sweep'
          ? Math.round(skill.widthOrRadius * 1.2)
          : skill.widthOrRadius,
        projectileCount: skill.projectileCount,
        basePierce: skill.basePierce,
      };
    case 'W04':
      return {
        range: skill.range,
        widthOrRadius: skill.widthOrRadius,
        projectileCount: skill.projectileCount,
        basePierce: skill.basePierce + 1,
      };
    case 'W05':
      return {
        range: skill.range,
        widthOrRadius: skill.widthOrRadius,
        projectileCount: skill.projectileCount,
        basePierce: skill.basePierce + 2,
      };
    case 'W06':
      return {
        range: skill.range,
        widthOrRadius: skill.widthOrRadius,
        projectileCount: 7,
        basePierce: skill.basePierce,
      };
    case 'W07':
    case 'W08':
      return {
        range: skill.range,
        widthOrRadius: Math.round(skill.widthOrRadius * 1.25),
        projectileCount: skill.projectileCount,
        basePierce: skill.basePierce,
      };
  }
}
