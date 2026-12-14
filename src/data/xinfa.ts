// v2.0 全部 32 本心法配置表（凡 10 / 灵 14 / 仙 8，含 P17<->P26 互斥组与破境权重标签）

import type { XinfaCategory, XinfaDef, XinfaRarity } from './types';

export const XINFA_CATEGORY_LABELS: Record<XinfaCategory, string> = {
  cycle: '周天',
  physics: '物理',
  reaction: '转化',
  forbidden: '禁术',
};

export const XINFA_RARITY_META: Record<XinfaRarity, { label: string; hex: number; css: string }> = {
  1: { label: '凡品心法', hex: 0x38bdf8, css: '#7dd3fc' },
  2: { label: '灵品心法', hex: 0xa78bfa, css: '#c4b5fd' },
  3: { label: '仙品心法', hex: 0xf59e0b, css: '#fcd34d' },
};

/** 凡品 / 灵品 / 仙品 心法基础定价 */
export const XINFA_RARITY_PRICE: Record<XinfaRarity, number> = {
  1: 16,
  2: 28,
  3: 46,
};

export const XINFAS: readonly XinfaDef[] = [
  // 一、排槽与周天规则改写类（9 本）
  { id: 'P01', name: '逆周天诀', category: 'cycle', rarity: 3, price: 46, maxStacks: 1, weightTags: ['GRAND_CYCLE'], desc: '相生方向逆转；大周天满圈轮转加速翻倍（+12%/圈）' },
  { id: 'P02', name: '混元一气', category: 'cycle', rarity: 3, price: 46, maxStacks: 1, weightTags: ['GRAND_CYCLE', 'FIRST_SLOT'], desc: '5→1跨圈强制相生且+1灵压；原已相生则1号槽+1主投射物' },
  { id: 'P03', name: '溢压化锋', category: 'cycle', rarity: 3, price: 46, maxStacks: 1, weightTags: ['GRAND_CYCLE'], desc: '满5层灵压每溢出1层，射出2枚当前槽五行穿云箭（单拍限4）' },
  { id: 'P04', name: '双克连环', category: 'cycle', rarity: 3, price: 46, maxStacks: 1, weightTags: ['OVERCOMING'], desc: '相克湮灭后不清空灵压，改为保留至多2层传给下一槽' },
  { id: 'P05', name: '虚室生白', category: 'cycle', rarity: 2, price: 28, maxStacks: 1, weightTags: ['EMPTY_SLOT'], desc: '装备≥3功法时，每空1槽（限2）非空槽+1主投射物或+20%范围，空槽缩至0.2s' },
  { id: 'P06', name: '双生同契', category: 'cycle', rarity: 2, price: 28, maxStacks: 1, weightTags: ['SAME_ELEM'], desc: '相邻同五行保留前槽灵压，后槽暴击率+25%、弹速+15%' },
  { id: 'P07', name: '顺逆无常', category: 'cycle', rarity: 2, price: 28, maxStacks: 1, weightTags: ['GENERIC'], icdMs: 1500, desc: '每满1圈反转轮转与相生方向，清110px敌弹并使随后2拍加速30%' },
  { id: 'P08', name: '借势而行', category: 'cycle', rarity: 2, price: 28, maxStacks: 1, weightTags: ['SNIPER'], desc: '功法空挥0命中时，下拍冷却-35%，弹速+35%并带强追踪' },
  { id: 'P09', name: '首尾相衔', category: 'cycle', rarity: 1, price: 16, maxStacks: 2, weightTags: ['FIRST_SLOT'], desc: '满圈进入1号槽时，1号槽结算额外视为+1层灵压（可叠加）' },

  // 二、弹道几何与四壁物理联动类（7 本）
  { id: 'P10', name: '镜壁折光', category: 'physics', rarity: 3, price: 46, maxStacks: 1, weightTags: ['PROJECTILE', 'WALL'], desc: '直线弹撞壁改为从对侧墙穿出（限1次），穿出后伤+35%、体积+20%' },
  { id: 'P11', name: '借壁回旋', category: 'physics', rarity: 2, price: 28, maxStacks: 1, weightTags: ['WALL', 'PROJECTILE'], desc: '无反弹直线弹获1次撞壁反弹；自带反弹功法反弹上限+2次' },
  { id: 'P12', name: '撞壁崩山', category: 'physics', rarity: 2, price: 28, maxStacks: 2, weightTags: ['EARTH', 'WALL'], desc: '敌撞壁或土系破韧时引爆75px震波并额外掉1灵珠（每怪每波限1）' },
  { id: 'P13', name: '碎弹生锋', category: 'physics', rarity: 2, price: 28, maxStacks: 1, weightTags: ['BULLET_CLEAR', 'METAL'], desc: '每斩碎或吞噬3发普通敌弹，朝最近远程怪反射1枚穿透气刃' },
  { id: 'P14', name: '御风牵引', category: 'physics', rarity: 2, price: 28, maxStacks: 1, weightTags: ['PROJECTILE'], desc: '持续移动>0.4s时，直线弹速+20%并轻度追踪，回旋折返提速25%' },
  { id: 'P15', name: '近矢破甲', category: 'physics', rarity: 1, price: 16, maxStacks: 2, weightTags: ['SHOTGUN', 'SHIELD'], desc: '距主角180px内命中目标时，伤害+25%、击退+25%' },
  { id: 'P16', name: '长风贯远', category: 'physics', rarity: 1, price: 16, maxStacks: 2, weightTags: ['SNIPER', 'WALL'], desc: '弹道每飞行200px伤害+15%（每层上限+60%）' },

  // 三、五行反应与跨系统转化桥接类（8 本）
  { id: 'P17', name: '灵盾化炮', category: 'reaction', rarity: 3, price: 46, maxStacks: 1, mutuallyExclusiveIds: ['P26'], weightTags: ['SHIELD', 'EARTH'], desc: '有盾时主出招耗20%护盾（低4点），消耗值×3.5均摊为伤害并+1穿透' },
  { id: 'P18', name: '满溢化箭', category: 'reaction', rarity: 3, price: 46, maxStacks: 1, weightTags: ['HEAL', 'WOOD'], desc: '每累计10点溢出治疗，周身齐射3枚追踪木灵追魂矢（每秒限9枚）' },
  { id: 'P19', name: '拾珠鸣弦', category: 'reaction', rarity: 2, price: 28, maxStacks: 1, weightTags: ['GENERIC'], desc: '局内每拾5颗灵珠，指针推进30%并补射1发当前槽轻弹（波末不触发）' },
  { id: 'P20', name: '冰火相激', category: 'reaction', rarity: 2, price: 28, maxStacks: 1, weightTags: ['WATER', 'FIRE'], icdMs: 600, desc: '火击滞缓或水击业火时引爆60px脆裂爆炸（单怪0.6s冷却）' },
  { id: 'P21', name: '金木交荣', category: 'reaction', rarity: 2, price: 28, maxStacks: 1, weightTags: ['METAL', 'WOOD'], desc: '金弹引爆灵籽飞籽翻倍并挂裂甲；木飞籽命中裂甲怪回1血' },
  { id: 'P22', name: '镇岳引雷', category: 'reaction', rarity: 2, price: 28, maxStacks: 1, weightTags: ['EARTH', 'LIGHTNING'], icdMs: 150, desc: '土击退令敌互撞造碰撞伤，任一方插有引雷针立即免费落雷（破韧亦触）' },
  { id: 'P23', name: '丹田蓄势', category: 'reaction', rarity: 1, price: 16, maxStacks: 2, weightTags: ['SHOTGUN', 'SNIPER'], desc: '原地站定>0.35s进入站桩：轮转速+25%、散射角收窄30%，移动即解' },
  { id: 'P24', name: '残血化罡', category: 'reaction', rarity: 1, price: 16, maxStacks: 1, weightTags: ['GENERIC'], icdMs: 2000, desc: '每损10%最大气血轮转速+6%；每次掉血震碎100px普通敌弹（2s冷却）' },

  // 四、高风险禁术与精炼基础类（8 本）
  { id: 'P25', name: '燃血祭剑', category: 'forbidden', rarity: 3, price: 46, maxStacks: 1, weightTags: ['OVERCOMING'], desc: '相克湮灭扣4%当前血（留1血），换范围+35%、伤+65%并掉回6%血血灵露' },
  { id: 'P26', name: '绝盾疯魔', category: 'forbidden', rarity: 2, price: 28, maxStacks: 1, mutuallyExclusiveIds: ['P17'], weightTags: ['EARTH', 'SHIELD'], desc: '护盾上限归0，每应获1点护盾转为本波+1.5%全局伤（上限+120%）' },
  { id: 'P27', name: '独行断道', category: 'forbidden', rarity: 2, price: 28, maxStacks: 1, weightTags: ['PROJECTILE'], desc: '直线弹取消自动索敌，改为沿主角移动方向直射；伤+55%、弹速+30%' },
  { id: 'P28', name: '贪珠引劫', category: 'forbidden', rarity: 1, price: 16, maxStacks: 1, weightTags: ['GENERIC'], desc: '敌怪移速+15%、血量+10%；灵珠掉落+30%、磁吸半径+45%' },
  { id: 'P29', name: '疾行步', category: 'cycle', rarity: 1, price: 16, maxStacks: 3, weightTags: ['GENERIC'], desc: '基础移速+10%，拾珠后1.5秒内移速额外+12%（总移速上限+80%）' },
  { id: 'P30', name: '聚灵诀', category: 'cycle', rarity: 1, price: 16, maxStacks: 3, weightTags: ['GRAND_CYCLE'], desc: '每层灵压提供的功法增伤额外+6%、范围/体积增幅额外+4%' },
  { id: 'P31', name: '多宝囊', category: 'physics', rarity: 1, price: 16, maxStacks: 2, weightTags: ['GENERIC'], desc: '每波坊市首刷免费，重洗五行花费-2灵珠（最低1珠）' },
  { id: 'P32', name: '破阵矢', category: 'physics', rarity: 1, price: 16, maxStacks: 3, weightTags: ['PROJECTILE'], desc: '非激光类弹道基础穿透+1（穿怪衰减12%/次，叠满3层取消衰减）' },
];

export const XINFA_BY_ID: Record<string, XinfaDef> = Object.fromEntries(
  XINFAS.map((item) => [item.id, item]),
);

/** 第 4 / 9 / 14 波「破境赐法」仙品心法池（8 本仙品） */
export const BREAKTHROUGH_IMMORTAL_IDS: readonly string[] = XINFAS
  .filter((x) => x.rarity === 3)
  .map((x) => x.id);
