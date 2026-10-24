import type { TechniqueDef, TechniqueLevel } from './types';

// 功法（docs/techniques-v4.md）。目前只录样板：每系核心功法 + 2 部辅助功法，其余随内容任务补齐

/** 按层生成 5 层数据，i 为 0~4 */
function layers(build: (i: number) => TechniqueLevel): TechniqueLevel[] {
  return [0, 1, 2, 3, 4].map(build);
}

/** 从 5 个数里取第 i 层 */
function at(values: readonly [number, number, number, number, number], i: number): number {
  return values[i];
}

// —— 剑修 ——

export const QINGXIAO_SWORD_ART: TechniqueDef = {
  id: 'qingxiao_sword_art', name: '《青霄剑诀》', school: 'sword', role: 'core', tags: ['missile'], source: 'direct',
  desc: '向最近的敌人射出飞剑', color: 0x7ee0a0,
  levels: layers((i) => ({
    attack: {
      kind: 'projectile', damage: at([14, 17, 20, 24, 28], i), cooldownMs: at([900, 850, 800, 700, 600], i),
      count: at([1, 1, 2, 2, 3], i), pierce: at([1, 1, 2, 2, 3], i), speed: 750, range: 560, spreadRad: 0.18,
    },
  })),
};

export const LIUGUANG_SWORD_RING: TechniqueDef = {
  id: 'liuguang_sword_ring', name: '《流光剑环》', school: 'sword', role: 'aux', tags: ['orbit'], source: 'direct',
  desc: '飞剑绕身旋转', color: 0x9be7ff,
  levels: layers((i) => ({
    attack: {
      kind: 'orbit', damage: at([6, 8, 10, 13, 16], i), count: at([2, 2, 3, 4, 5], i),
      radius: at([90, 95, 105, 110, 120], i), angularSpeed: 3.2, hitIntervalMs: 500,
    },
  })),
};

export const YUJIAN_ART: TechniqueDef = {
  id: 'yujian_art', name: '《御剑术》', school: 'sword', role: 'aux', tags: ['passive'], source: 'direct',
  desc: '移动时所有攻击功法的冷却恢复加快', color: 0xbff0d0,
  levels: layers((i) => ({ stats: { movingCooldownPct: 0.08 * (i + 1) } })),
};

// —— 体修 ——

export const BENGSHAN_FIST: TechniqueDef = {
  id: 'bengshan_fist', name: '《崩山拳》', school: 'body', role: 'core', tags: ['area'], source: 'direct',
  desc: '朝最近敌人的方向打出扇形拳罡，伤害带气血系数', color: 0xe0b070,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([18, 24, 31, 40, 50], i), cooldownMs: at([1400, 1300, 1150, 1000, 900], i),
      range: 160, arcRad: (Math.PI * 2) / 3, knockback: 30,
    },
    hpDamagePct: at([0.02, 0.03, 0.04, 0.05, 0.06], i),
  })),
};

export const FUMO_QUAKE: TechniqueDef = {
  id: 'fumo_quake', name: '《伏魔震》', school: 'body', role: 'aux', tags: ['area'], source: 'direct',
  desc: '周身震荡，概率麻痹', color: 0xd9a35f,
  levels: layers((i) => ({
    attack: {
      kind: 'pulse', damage: at([10, 15, 20, 25, 30], i), cooldownMs: at([2000, 1800, 1600, 1450, 1300], i),
      radius: at([120, 130, 145, 155, 170], i),
    },
  })),
};

export const TONGPI_ART: TechniqueDef = {
  id: 'tongpi_art', name: '《铜皮铁骨》', school: 'body', role: 'aux', tags: ['passive'], source: 'counter',
  desc: '受击时反震周围 120 像素', color: 0xc8a070,
  levels: layers((i) => ({ counter: { damage: 15 * (i + 1), radius: 120, intervalMs: 600 } })),
};

// —— 毒修 ——

export const WUWEN_POISON_SCRIPTURE: TechniqueDef = {
  id: 'wuwen_poison_scripture', name: '《五瘟毒经》', school: 'poison', role: 'core', tags: ['missile', 'area'], source: 'poison',
  desc: '向最近的敌人抛出毒囊，落地爆开叠毒', color: 0x7be37b,
  levels: layers((i) => ({
    attack: {
      kind: 'projectile', damage: at([6, 8, 10, 12, 14], i), cooldownMs: at([1200, 1100, 1000, 900, 800], i),
      count: 1, pierce: 0, speed: 520, range: 480, spreadRad: 0, landRadius: at([60, 65, 75, 80, 90], i),
    },
    poison: { stacks: at([2, 2, 3, 3, 4], i) },
  })),
};

export const TOUGU_NEEDLE: TechniqueDef = {
  id: 'tougu_needle', name: '《透骨毒针》', school: 'poison', role: 'aux', tags: ['missile'], source: 'direct',
  desc: '快速射出毒针，每次命中叠 1 层毒', color: 0x9be37b,
  levels: layers((i) => ({
    attack: {
      kind: 'projectile', damage: at([3, 4, 5, 6, 7], i), cooldownMs: at([600, 550, 500, 450, 400], i),
      count: at([1, 1, 2, 2, 3], i), pierce: at([1, 1, 2, 2, 3], i), speed: 900, range: 520, spreadRad: 0.12,
    },
    poison: { stacks: 1 },
  })),
};

export const MIANDU_ART: TechniqueDef = {
  id: 'miandu_art', name: '《绵毒》', school: 'poison', role: 'aux', tags: ['passive'], source: 'poison',
  desc: '毒层持续时间延长', color: 0x5fbf5f,
  levels: layers((i) => ({ stats: { poisonDurationMs: 1000 * (i + 1) } })),
};

export const TECHNIQUES_V4: Readonly<Record<string, TechniqueDef>> = Object.fromEntries([
  QINGXIAO_SWORD_ART, LIUGUANG_SWORD_RING, YUJIAN_ART,
  BENGSHAN_FIST, FUMO_QUAKE, TONGPI_ART,
  WUWEN_POISON_SCRIPTURE, TOUGU_NEEDLE, MIANDU_ART,
].map((t) => [t.id, t]));

/** 各系核心功法 id */
export const CORE_TECHNIQUE: Readonly<Record<TechniqueDef['school'], string>> = {
  sword: QINGXIAO_SWORD_ART.id,
  body: BENGSHAN_FIST.id,
  poison: WUWEN_POISON_SCRIPTURE.id,
};

/** 副修毒的毒来源编号；功法的毒来源从 1 开始按表中顺序编号（最多 8 种，见 poison.ts） */
export const SUB_POISON_SOURCE = 0;

export const POISON_SOURCE_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  Object.values(TECHNIQUES_V4).filter((t) => t.levels.some((l) => l.poison)).map((t, i) => [t.id, i + 1]),
);
