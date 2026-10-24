import type { TechniqueDef, TechniqueLevel } from './types';

// 功法（docs/techniques-v4.md 第 2 版）。目前只录样板：每系核心功法 + 2 部辅助功法，其余随内容任务补齐

/** 按层生成 5 层数据，i 为 0~4 */
function layers(build: (i: number) => TechniqueLevel): TechniqueLevel[] {
  return [0, 1, 2, 3, 4].map(build);
}

/** 从 5 个数里取第 i 层 */
function at(values: readonly [number, number, number, number, number], i: number): number {
  return values[i];
}

// —— 剑修（线与穿刺） ——

const DEG = Math.PI / 180;

export const TAIBAI_SWORD_ART: TechniqueDef = {
  id: 'taibai_sword_art', name: '《太白剑诀》', school: 'sword', role: 'core', tags: ['missile'], source: 'direct',
  desc: '朝最近的敌人射出高速直线剑气，穿透成串的敌人', color: 0x00e5ff,
  levels: layers((i) => ({
    attack: {
      // 可命中数 2/3/3/4/5，pierce 表示命中后还能继续穿透的个数
      kind: 'projectile', damage: at([14, 19, 25, 33, 44], i), cooldownMs: at([1100, 1050, 1000, 900, 800], i),
      count: at([1, 1, 2, 2, 3], i), pierce: at([1, 2, 2, 3, 4], i), speed: 900, range: 420,
      spreadRad: at([0, 0, 12, 13, 15], i) * DEG,
    },
  })),
};

export const YOULONG_SWORD_GUARD: TechniqueDef = {
  id: 'youlong_sword_guard', name: '《游龙剑护》', school: 'sword', role: 'aux', tags: ['orbit'], source: 'direct',
  desc: '短剑绕身高速旋转，把贴身的普通敌人推开', color: 0x7fe9ff,
  levels: layers((i) => ({
    attack: {
      kind: 'orbit', damage: at([8, 11, 15, 20, 26], i), count: at([2, 3, 3, 4, 5], i),
      radius: at([75, 75, 85, 85, 95], i), angularSpeed: (i >= 3 ? 220 : 180) * DEG, hitIntervalMs: 350,
      knockback: 40, knockbackIntervalMs: 1000,
    },
  })),
};

export const YUEHUA_SLASH: TechniqueDef = {
  id: 'yuehua_slash', name: '《月华横斩》', school: 'sword', role: 'aux', tags: ['area'], source: 'direct',
  desc: '朝最近的敌人挥出 120° 新月剑弧', color: 0xe0f7fa,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([16, 22, 30, 40, 52], i), cooldownMs: at([2200, 2000, 1800, 1600, 1400], i),
      range: at([130, 145, 160, 175, 190], i), arcRad: 120 * DEG, knockback: 0,
    },
  })),
};

// —— 体修（近身与冲击） ——

export const BENGSHAN_FIST: TechniqueDef = {
  id: 'bengshan_fist', name: '《崩山拳》', school: 'body', role: 'core', tags: ['area'], source: 'direct',
  desc: '朝最近的敌人打出扇形拳罡，击退后撞到的敌人也会受伤', color: 0xffb300,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([10, 15, 21, 28, 38], i), cooldownMs: at([1200, 1150, 1100, 1050, 1000], i),
      range: at([115, 125, 135, 145, 160], i), arcRad: 90 * DEG, knockback: 45,
      collide: { radius: 30, damageMul: 0.25 },
    },
    hpDamagePct: at([0.08, 0.09, 0.1, 0.11, 0.12], i),
  })),
};

export const HANDI_STOMP: TechniqueDef = {
  id: 'handi_stomp', name: '《撼地践踏》', school: 'body', role: 'aux', tags: ['area'], source: 'direct',
  desc: '重踏地面向四周冲击，命中的敌人减速 50%', color: 0xd84315,
  levels: layers((i) => ({
    attack: {
      kind: 'pulse', damage: at([12, 17, 23, 31, 42], i), cooldownMs: at([2800, 2600, 2400, 2200, 2000], i),
      radius: at([120, 135, 150, 165, 185], i),
    },
    debuff: { slowPct: 0.5, slowMs: 1500 },
  })),
};

export const JINGJI_ARMOR: TechniqueDef = {
  id: 'jingji_armor', name: '《荆棘铁衣》', school: 'body', role: 'aux', tags: ['passive'], source: 'counter',
  desc: '每次受到伤害，对周围敌人反震（带气血系数）', color: 0xd84315,
  levels: layers((i) => ({
    counter: { damage: at([10, 15, 22, 30, 40], i), radius: at([105, 115, 125, 135, 150], i), intervalMs: 350, hpPct: 0.1 },
  })),
};

// —— 毒修（铺场与蔓延） ——

export const WANZHANG_POISON_ART: TechniqueDef = {
  id: 'wanzhang_poison_art', name: '《万瘴毒经》', school: 'poison', role: 'core', tags: ['zone'], source: 'poison',
  desc: '走过的路留下毒径，并定时在敌群中涌出瘴气云', color: 0x00e676,
  levels: layers((i) => ({
    attack: {
      kind: 'zone', damage: 0, cooldownMs: at([1800, 1650, 1500, 1350, 1200], i), radius: at([75, 85, 95, 105, 120], i),
      lifetimeMs: 3500, tickMs: 500, placement: 'densest', searchRadius: 160, burstDamage: at([4, 6, 9, 13, 18], i),
      maxActive: 8, trail: { spacing: 35, radius: 20, lifetimeMs: 3500, maxActive: 15 },
    },
    poison: { stacks: at([2, 3, 3, 4, 5], i) },
  })),
};

export const BILIN_MIST: TechniqueDef = {
  id: 'bilin_mist', name: '《碧磷毒雾》', school: 'poison', role: 'aux', tags: ['area'], source: 'poison',
  desc: '朝最近的敌人喷出扇形毒雾，瞬间叠毒并降低其接触伤害', color: 0x00c853,
  levels: layers((i) => ({
    attack: {
      kind: 'sweep', damage: at([8, 12, 16, 22, 30], i), cooldownMs: at([2400, 2200, 2000, 1800, 1600], i),
      range: at([135, 145, 155, 165, 180], i), arcRad: 110 * DEG, knockback: 0,
    },
    poison: { stacks: at([3, 4, 5, 6, 8], i) },
    debuff: { contactCutPct: 0.2, contactCutMs: 3000 },
  })),
};

export const HUAXUE_TOXIN: TechniqueDef = {
  id: 'huaxue_toxin', name: '《化血奇毒》', school: 'poison', role: 'aux', tags: ['passive'], source: 'poison',
  desc: '提高每层每秒毒伤', color: 0xaa00ff,
  levels: layers((i) => ({ stats: { poisonStackDps: at([2.4, 2.8, 3.3, 3.9, 4.6], i) } })),
};

export const TECHNIQUES_V4: Readonly<Record<string, TechniqueDef>> = Object.fromEntries([
  TAIBAI_SWORD_ART, YOULONG_SWORD_GUARD, YUEHUA_SLASH,
  BENGSHAN_FIST, HANDI_STOMP, JINGJI_ARMOR,
  WANZHANG_POISON_ART, BILIN_MIST, HUAXUE_TOXIN,
].map((t) => [t.id, t]));

/** 各系核心功法 id */
export const CORE_TECHNIQUE: Readonly<Record<TechniqueDef['school'], string>> = {
  sword: TAIBAI_SWORD_ART.id,
  body: BENGSHAN_FIST.id,
  poison: WANZHANG_POISON_ART.id,
};

/** 副修毒的毒来源编号；功法的毒来源从 1 开始按表中顺序编号（最多 8 种，见 poison.ts） */
export const SUB_POISON_SOURCE = 0;

export const POISON_SOURCE_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  Object.values(TECHNIQUES_V4).filter((t) => t.levels.some((l) => l.poison)).map((t, i) => [t.id, i + 1]),
);
