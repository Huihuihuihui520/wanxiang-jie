// v3.1 27 个冻结商店道具表（I01–I23 正负/防御道具 + R01–R04 极简规则心法，唯一真相来源：docs/v3-spec.md）

import type { ItemDef, ItemRarity, StatDelta } from './types';

export const ITEM_RARITY_META: Record<ItemRarity, { label: string; hex: number; css: string }> = {
  1: { label: '凡品', hex: 0x38bdf8, css: '#7dd3fc' },
  2: { label: '灵品', hex: 0xa78bfa, css: '#c4b5fd' },
  3: { label: '仙品', hex: 0xf59e0b, css: '#fcd34d' },
};

/** 4 本规则心法机制参数 */
export const RULE_ITEM_PARAMS = {
  R01: { boltSpiritRatio: 0.6, boltSpeedPx: 740, boltRadiusPx: 6, boltLifeMs: 950 },
  R02: { annihilationRadiusBonus: 0.3, annihilationDamageBonus: 0.25 },
  R03: { closeRangePx: 180, nonDerivedDamageBonus: 0.25 },
  R04: { enemySpeedBonus: 0.1, orbDropBonus: 0.3, pickupRadiusBonus: 0.4 },
} as const;

function makeStatItem(
  id: ItemDef['id'],
  name: string,
  rarity: ItemRarity,
  price: number,
  stats: StatDelta,
  prosText: readonly string[],
  consText: readonly string[],
  maxStacks: number | null = null,
): ItemDef {
  return {
    id,
    name,
    kind: 'stat',
    rarity,
    price,
    maxStacks,
    stats,
    prosText,
    consText,
    desc: consText.length > 0 ? `${prosText.join('、')} ｜ ${consText.join('、')}` : `${prosText.join('、')} ｜ 无负面`,
  };
}

/** A. 23 个纯数值正负/防御交易道具（I16 上限 3 层，其余可无限叠层） */
export const STAT_ITEMS: readonly ItemDef[] = [
  makeStatItem('I01', '虎骨淬体丹', 1, 14, { strength: 8, maxHp: 10, spirit: -5 }, ['+8 力道', '+10 气血'], ['-5 灵力']),
  makeStatItem('I02', '聚灵散', 1, 14, { spirit: 8, atkSpeedPct: 0.06, strength: -5 }, ['+8 灵力', '+6% 攻速'], ['-5 力道']),
  makeStatItem('I03', '蛮牛筋丸', 1, 15, { strength: 12, atkSpeedPct: -0.05 }, ['+12 力道'], ['-5% 攻速']),
  makeStatItem('I04', '清心引气丹', 1, 15, { spirit: 12, maxHp: -10 }, ['+12 灵力'], ['-10 气血']),
  makeStatItem('I05', '玄武炼骨丹', 1, 16, { maxHp: 20, armor: 3, moveSpeedPct: -0.06 }, ['+20 气血', '+3 护体'], ['-6% 身法']),
  makeStatItem('I06', '轻身散', 1, 14, { moveSpeedPct: 0.1, atkSpeedPct: 0.06, armor: -1 }, ['+10% 身法', '+6% 攻速'], ['-1 护体']),
  makeStatItem('I07', '鹰眼灵丹', 1, 15, { critRatePct: 0.1, spirit: 5, maxHp: -8 }, ['+10% 会心', '+5 灵力'], ['-8 气血']),
  makeStatItem('I08', '铁布衫残卷', 1, 16, { armor: 4, atkSpeedPct: -0.06 }, ['+4 护体'], ['-6% 攻速']),
  makeStatItem('I09', '噬魂血丹', 2, 24, { lifestealPct: 0.05, atkSpeedPct: 0.08, maxHp: -12 }, ['+5% 噬灵', '+8% 攻速'], ['-12 气血']),
  makeStatItem('I10', '疾风符箓', 2, 22, { moveSpeedPct: 0.12, critRatePct: 0.08, lifestealPct: -0.03 }, ['+12% 身法', '+8% 会心'], ['-3% 噬灵']),
  makeStatItem('I11', '狂狮战意诀', 2, 26, { strength: 16, atkSpeedPct: 0.1, armor: -2, spirit: -8 }, ['+16 力道', '+10% 攻速'], ['-2 护体', '-8 灵力']),
  makeStatItem('I12', '青莲聚元录', 2, 26, { spirit: 16, critRatePct: 0.08, armor: -2, strength: -8 }, ['+16 灵力', '+8% 会心'], ['-2 护体', '-8 力道']),
  makeStatItem('I13', '血魔汲灵功', 2, 28, { lifestealPct: 0.08, maxHp: 15, moveSpeedPct: -0.1 }, ['+8% 噬灵', '+15 气血'], ['-10% 身法']),
  makeStatItem('I14', '金刚不坏身', 2, 28, { maxHp: 35, armor: 5, atkSpeedPct: -0.1 }, ['+35 气血', '+5 护体'], ['-10% 攻速']),
  makeStatItem('I15', '凌波微步诀', 2, 24, { moveSpeedPct: 0.15, atkSpeedPct: 0.12, maxHp: -15 }, ['+15% 身法', '+12% 攻速'], ['-15 气血']),
  makeStatItem('I16', '聚宝残卷', 2, 22, { orbDropPct: 0.2, maxHp: 10, strength: -4, spirit: -4 }, ['灵珠掉落 +20%', '+10 气血'], ['-4 力道', '-4 灵力'], 3),
  makeStatItem('I17', '天魔燃血诀', 3, 40, { atkSpeedPct: 0.22, critRatePct: 0.12, armor: -3, maxHp: -15 }, ['+22% 攻速', '+12% 会心'], ['-3 护体', '-15 气血']),
  makeStatItem('I18', '焚元魔功', 3, 42, { spirit: 26, critRatePct: 0.12, armor: -4 }, ['+26 灵力', '+12% 会心'], ['-4 护体']),
  makeStatItem('I19', '霸王卸甲诀', 3, 42, { strength: 26, maxHp: 25, moveSpeedPct: -0.12, spirit: -10 }, ['+26 力道', '+25 气血'], ['-12% 身法', '-10 灵力']),
  makeStatItem('I20', '枯荣换命丹', 3, 40, { lifestealPct: 0.1, atkSpeedPct: 0.15, critRatePct: 0.12, maxHp: -25 }, ['+10% 噬灵', '+15% 攻速', '+12% 会心'], ['-25 气血']),
  makeStatItem('I21', '固本培元丹', 1, 16, { maxHp: 22, armor: 2 }, ['+22 气血', '+2 护体'], []),
  makeStatItem('I22', '护心玉露', 2, 26, { maxHp: 30, armor: 4, atkSpeedPct: -0.03 }, ['+30 气血', '+4 护体'], ['-3% 攻速']),
  makeStatItem('I23', '龟息归元丹', 3, 40, { maxHp: 45, armor: 6, lifestealPct: 0.04, moveSpeedPct: -0.05 }, ['+45 气血', '+6 护体', '+4% 噬灵'], ['-5% 身法']),
];

/** B. 4 本极简规则心法（全部唯一，不可叠层） */
export const RULE_ITEMS: readonly ItemDef[] = [
  {
    id: 'R01',
    name: '溢压成锋',
    kind: 'rule',
    rarity: 3,
    price: 44,
    maxStacks: 1,
    stats: {},
    prosText: ['溢出灵压射出 60% 灵力派生灵弹'],
    consText: [],
    ruleDesc: '相生灵压满上限后每溢出 1 层，向最近敌射出 1 发基础灵弹（60% 灵力，isDerived=true）。',
    desc: '相生灵压满上限后每溢出 1 层，向最近敌射出 1 发基础灵弹（60% 灵力，isDerived=true）。',
  },
  {
    id: 'R02',
    name: '连爆余震',
    kind: 'rule',
    rarity: 2,
    price: 28,
    maxStacks: 1,
    stats: {},
    prosText: ['湮灭爆半径 +30%', '湮灭爆伤害 +25%'],
    consText: [],
    ruleDesc: '相克「五行湮灭爆」半径 +30%，最终伤害 +25%。',
    desc: '相克「五行湮灭爆」半径 +30%，最终伤害 +25%。',
  },
  {
    id: 'R03',
    name: '近身破甲',
    kind: 'rule',
    rarity: 2,
    price: 26,
    maxStacks: 1,
    stats: {},
    prosText: ['180px 内非派生伤害 +25%'],
    consText: [],
    ruleDesc: '距玩家 180px 内造成的非派生伤害 +25%。',
    desc: '距玩家 180px 内造成的非派生伤害 +25%。',
  },
  {
    id: 'R04',
    name: '贪珠引劫',
    kind: 'rule',
    rarity: 1,
    price: 18,
    maxStacks: 1,
    stats: {},
    prosText: ['灵珠掉落 +30%', '拾珠磁吸半径 +40%'],
    consText: ['敌怪移速 +10%'],
    ruleDesc: '敌怪移速 +10%，灵珠掉落 +30%，拾珠磁吸半径 +40%。',
    desc: '灵珠掉落 +30%、磁吸半径 +40% ｜ 敌怪移速 +10%',
  },
];

export const ITEMS: readonly ItemDef[] = [...STAT_ITEMS, ...RULE_ITEMS];

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(
  ITEMS.map((item) => [item.id, item]),
);
