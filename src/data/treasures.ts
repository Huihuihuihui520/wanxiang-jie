import type { School, Tier, TreasureDef } from './types';

// 斗法法宝（docs/techniques-v4.md 1.5、2.5、3.5 节）。三系 18 件法宝；本命神通目前只有文字，运行时效果随后续任务接入

/** 品阶参数：本系伤害增幅、器灵孔数（凡 1、灵 1、仙 2、神 3） */
export const TIER_PARAMS: Readonly<Record<Tier, { amp: number; sockets: number; name: string }>> = {
  fan: { amp: 0.1, sockets: 1, name: '凡品' },
  ling: { amp: 0.2, sockets: 1, name: '灵品' },
  xian: { amp: 0.35, sockets: 2, name: '仙品' },
  shen: { amp: 0.55, sockets: 3, name: '神品' },
};

export const TREASURES_V4: readonly TreasureDef[] = [
  // —— 剑修（docs/techniques-v4.md 1.5 节） ——
  {
    id: 'qingfeng_sword', name: '青锋铁剑', school: 'sword', tier: 'fan', desc: '开荒清杂',
    innate: { name: '锋锐', desc: '剑修功法对满血敌人的第一次伤害 +20%' },
  },
  {
    id: 'liuyun_sword', name: '流云飞剑', school: 'sword', tier: 'ling', desc: '游走机动',
    innate: { name: '疾风', desc: '每发射 4 次剑修飞行物，移速 +20%，持续 2 秒' },
  },
  {
    id: 'baihong_sword', name: '白虹贯日剑', school: 'sword', tier: 'ling', desc: '猎杀精英',
    innate: { name: '破甲锋', desc: '剑修功法命中精英或首领时，使其受到的直接伤害 +12%，持续 3 秒（不叠加）' },
  },
  {
    id: 'taixu_sword', name: '太虚星辰剑', school: 'sword', tier: 'xian', desc: '群怪清场',
    innate: { name: '星落', desc: '剑修功法每击杀 12 名敌人，在随机敌群处降下星辰剑柱（半径 80，80 点触发伤害）；星落冷却 1.5 秒' },
  },
  {
    id: 'zidian_sword', name: '紫电绝影剑', school: 'sword', tier: 'xian', desc: '暴击单点',
    innate: { name: '雷光连斩', desc: '暴击时 50% 概率追加一道瞬发剑气（45 点触发伤害）；雷光连斩对同一目标间隔 0.6 秒' },
  },
  {
    id: 'xuanyuan_sword', name: '轩辕昊天剑', school: 'sword', tier: 'shen', desc: '终局统御',
    innate: { name: '剑域', desc: '每 8 秒展开 3 秒、半径 200 的剑域，域内敌人减速 35%，受到的剑修直接伤害 +25%' },
  },

  // —— 体修（docs/techniques-v4.md 2.5 节） ——
  {
    id: 'iron_gauntlet', name: '精铁拳套', school: 'body', tier: 'fan', desc: '前期抗压',
    innate: { name: '厚皮', desc: '气血上限 +20；每次接触伤害固定减 1（最少 1）', stats: { maxHp: 20, contactDamageFlatReduction: 1 } },
  },
  {
    id: 'chitong_seal', name: '赤铜镇山印', school: 'body', tier: 'ling', desc: '控场推怪',
    innate: { name: '重压', desc: '体修击退距离 +30%，被击退的敌人减速 25%，持续 1.5 秒' },
  },
  {
    id: 'qixue_drum', name: '泣血战鼓', school: 'body', tier: 'ling', desc: '残血反击',
    innate: { name: '战意', desc: '每损失 10% 气血，体修伤害 +6%（最多 +36%）' },
  },
  {
    id: 'xuanwu_armor', name: '玄武镇海甲', school: 'body', tier: 'xian', desc: '护盾反震',
    innate: { name: '玄武吐息', desc: '护盾存在期间，每秒向周围 130 像素打出 35 点反震；护盾刷新冷却 −1 秒' },
  },
  {
    id: 'xingtian_axe', name: '刑天破军斧', school: 'body', tier: 'xian', desc: '攻坚首领',
    innate: { name: '破军', desc: '崩山拳对精英、首领伤害 +30%，每第 4 拳必暴击' },
  },
  {
    id: 'pangu_seal', name: '盘古开天印', school: 'body', tier: 'shen', desc: '终局肉霸',
    innate: { name: '不周山倾', desc: '气血上限 +30%；每 6 秒打出半径 220 的震波，伤害 = 当前气血 × 25% + 100（不扣自身气血）', stats: { maxHpPct: 0.3 } },
  },

  // —— 毒修（docs/techniques-v4.md 3.5 节） ——
  {
    id: 'qingmu_gourd', name: '青木毒葫芦', school: 'poison', tier: 'fan', desc: '稳定叠毒',
    innate: { name: '余毒', desc: '毒层持续时间 4 → 5.5 秒', stats: { poisonDurationMs: 1500 } },
  },
  {
    id: 'wucai_banner', name: '五彩千蛛幡', school: 'poison', tier: 'ling', desc: '风筝拉扯',
    innate: { name: '蛛网缠足', desc: '10 层以上的敌人额外减速 20%（受全局上限）' },
  },
  {
    id: 'chixie_hook', name: '赤蝎尾钩', school: 'poison', tier: 'ling', desc: '快速起手',
    innate: { name: '见血封喉', desc: '第一次给未染毒的敌人上毒时，多叠 3 层，并造成 15 点直接伤害' },
  },
  {
    id: 'wangu_cauldron', name: '万蛊蚀天鼎', school: 'poison', tier: 'xian', desc: '怪潮收割',
    innate: { name: '炼蛊', desc: '每有 15 名染毒敌人死亡，喷出一股毒泉（半径 130，瞬间叠 8 层、70 点毒伤）；炼蛊毒泉冷却 2 秒' },
  },
  {
    id: 'youming_lamp', name: '幽冥腐骨灯', school: 'poison', tier: 'xian', desc: '首领磨血',
    innate: { name: '冥火引', desc: '精英与首领受到的毒伤 +20%；首领身上的毒层不会自然消退' },
  },
  {
    id: 'shennong_whip', name: '神农百草鞭', school: 'poison', tier: 'shen', desc: '终局毒尊',
    innate: { name: '万毒归源', desc: '毒修毒伤与引爆伤害 +30%；每 6 秒把自身 250 像素内毒层最高的 10 名敌人补满到 20 层' },
  },
];

export const TREASURES_BY_ID: Readonly<Record<string, TreasureDef>> = Object.fromEntries(TREASURES_V4.map((t) => [t.id, t]));

/** 各系开局（或选为副修时）赠送的凡品法宝 */
export const STARTING_TREASURE: Readonly<Record<School, string>> = {
  sword: 'qingfeng_sword',
  body: 'iron_gauntlet',
  poison: 'qingmu_gourd',
};
