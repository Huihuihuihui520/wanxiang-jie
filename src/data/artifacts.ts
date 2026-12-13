// 首版 10 件基础法宝数据表（5 属性 × 2 件，阶段 1.5 校准首波两下清兵与 15–18 灵珠定价）

import type { ArtifactDef, ArtifactTier, SlotArtifact } from './types';

export const TIER_NAMES: Record<ArtifactTier, string> = {
  1: '凡',
  2: '灵',
  3: '仙',
  4: '神',
};

/** 各品阶伤害倍率 */
export const TIER_DAMAGE_MUL: Record<ArtifactTier, number> = {
  1: 1,
  2: 1.7,
  3: 2.75,
  4: 4.3,
};

/** 各品阶商店价格倍率 */
export const TIER_PRICE_MUL: Record<ArtifactTier, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 8,
};

export const ARTIFACTS: readonly ArtifactDef[] = [
  {
    id: 'gengjin_needle',
    name: '庚金飞针',
    element: 'metal',
    form: 'projectile',
    baseDamage: 22,
    range: 560,
    arcOrRadius: 12,
    projectileCount: 1,
    projectileSpeed: 560,
    projectileRadius: 7,
    spreadRad: 0,
    knockback: 200,
    basePrice: 15,
    desc: '高速单发金针，点杀近敌',
  },
  {
    id: 'xuanfeng_blade',
    name: '玄铁斩轮',
    element: 'metal',
    form: 'melee',
    baseDamage: 26,
    range: 135,
    arcOrRadius: Math.PI * 0.75,
    knockback: 380,
    basePrice: 17,
    desc: '前方宽幅斩击并击退',
  },
  {
    id: 'hanquan_orb',
    name: '寒泉灵珠',
    element: 'water',
    form: 'projectile',
    baseDamage: 15,
    range: 520,
    arcOrRadius: 12,
    projectileCount: 2,
    projectileSpeed: 430,
    projectileRadius: 8,
    spreadRad: 0.24,
    knockback: 220,
    basePrice: 15,
    desc: '双发水弹，稳健清杂',
  },
  {
    id: 'canglan_wave',
    name: '沧澜水环',
    element: 'water',
    form: 'area',
    baseDamage: 24,
    range: 440,
    arcOrRadius: 88,
    knockback: 400,
    basePrice: 17,
    desc: '在最近敌群炸开水环冲击',
  },
  {
    id: 'qingmu_thorn',
    name: '青木飞刺',
    element: 'wood',
    form: 'projectile',
    baseDamage: 12,
    range: 500,
    arcOrRadius: 10,
    projectileCount: 3,
    projectileSpeed: 470,
    projectileRadius: 6,
    spreadRad: 0.2,
    knockback: 170,
    basePrice: 16,
    desc: '三枚散射木刺覆盖面广',
  },
  {
    id: 'guteng_bind',
    name: '古藤震环',
    element: 'wood',
    form: 'melee',
    baseDamage: 21,
    range: 125,
    arcOrRadius: Math.PI * 2,
    knockback: 360,
    basePrice: 16,
    desc: '周身环形藤鞭震开贴身怪',
  },
  {
    id: 'chiyan_seal',
    name: '赤炎火印',
    element: 'fire',
    form: 'area',
    baseDamage: 30,
    range: 450,
    arcOrRadius: 96,
    knockback: 300,
    basePrice: 18,
    desc: '锁定敌群降下高伤爆炎印',
  },
  {
    id: 'liuhuo_dart',
    name: '流火灵梭',
    element: 'fire',
    form: 'projectile',
    baseDamage: 26,
    range: 560,
    arcOrRadius: 14,
    projectileCount: 1,
    projectileSpeed: 520,
    projectileRadius: 10,
    spreadRad: 0,
    knockback: 340,
    basePrice: 17,
    desc: '炽烈火梭，高伤兼重击退',
  },
  {
    id: 'houtu_stamp',
    name: '厚土方印',
    element: 'earth',
    form: 'area',
    baseDamage: 26,
    range: 420,
    arcOrRadius: 108,
    knockback: 460,
    basePrice: 17,
    desc: '大范围镇压震击，强力推怪',
  },
  {
    id: 'shanyan_shield',
    name: '山岩震盾',
    element: 'earth',
    form: 'melee',
    baseDamage: 23,
    range: 140,
    arcOrRadius: Math.PI * 2,
    knockback: 520,
    basePrice: 16,
    desc: '贴身山岩冲击波，超强击退',
  },
];

export const ARTIFACT_BY_ID: Record<string, ArtifactDef> = Object.fromEntries(
  ARTIFACTS.map((item) => [item.id, item]),
);

/** 开局自带 2 件初始法宝（金→水 构成首个相生链） */
export function createStartingSlots(): (SlotArtifact | null)[] {
  return [
    { defId: 'gengjin_needle', tier: 1 },
    { defId: 'hanquan_orb', tier: 1 },
    null,
    null,
    null,
  ];
}
