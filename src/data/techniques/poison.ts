import type { TechniqueDef } from '../types';
import { at, DEG, layers } from './levels';

// 毒修功法（铺场与蔓延）（docs/techniques-v4.md）。新增功法写在本文件，并加入文件末尾的数组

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

export const BAIZU_POISON_RING: TechniqueDef = {
  id: 'baizu_poison_ring', name: '《百足毒环》', school: 'poison', role: 'aux', tags: ['orbit'], source: 'poison',
  desc: '毒虫虚影绕身游走，触碰叠毒并减速', color: 0xaa00ff,
  levels: layers((i) => ({
    attack: {
      kind: 'orbit', damage: at([4, 6, 8, 11, 15], i), count: at([3, 3, 4, 4, 5], i),
      radius: 90, angularSpeed: 150 * DEG, hitIntervalMs: 400,
    },
    poison: { stacks: at([2, 2, 3, 3, 4], i) },
    debuff: { slowPct: at([0.10, 0.13, 0.16, 0.20, 0.25], i), slowMs: 2000 },
  })),
};

export const FUGU_POISON_SWAMP: TechniqueDef = {
  id: 'fugu_poison_swamp', name: '《腐骨毒沼》', school: 'poison', role: 'aux', tags: ['zone'], source: 'poison',
  desc: '在敌群处开启毒沼，减速并持续叠毒，提高目标受到的毒伤', color: 0x6a1b9a,
  levels: layers((i) => ({
    attack: {
      kind: 'zone', damage: 0, cooldownMs: at([4500, 4200, 4000, 3800, 3500], i),
      lifetimeMs: 4000, radius: at([95, 105, 115, 130, 145], i),
      tickMs: 500, placement: 'densest', searchRadius: 300, maxActive: 3, maxTargets: 35,
    },
    poison: { stacks: at([1, 2, 2, 3, 3], i) },
    debuff: { slowPct: 0.35, slowMs: 600, poisonVulnPct: at([0.12, 0.18, 0.24, 0.32, 0.4], i), poisonVulnMs: 600 },
  })),
};

export const DUANCHANG_CURSE: TechniqueDef = {
  id: 'duanchang_curse', name: '《断肠蚀心咒》', school: 'poison', role: 'aux', tags: ['area'], source: 'trigger',
  desc: '额外结算周围染毒敌人的当前每秒毒伤，十层起多结算一半，不消耗毒层；最多五十目标', color: 0xaa00ff,
  levels: layers((i) => ({
    attack: { kind: 'pulse', damage: 0, cooldownMs: at([3000, 2800, 2600, 2400, 2200], i), radius: at([180, 195, 210, 225, 250], i) },
    poisonBurst: { multiplier: at([1, 1.2, 1.4, 1.65, 2], i), threshold: 10, bonusMul: 1.5, maxTargets: 50 },
  })),
};

export const JINCAN_GU: TechniqueDef = {
  id: 'jincan_gu', name: '《金蚕蛊影》', school: 'poison', role: 'aux', tags: ['missile'], source: 'poison',
  desc: '蛊虫追踪毒层最高的强敌，附着三秒，每半秒噬咬叠两层毒，期满炸裂；最多三只，每目标最多两只', color: 0xffd54f,
  levels: layers((i) => ({
    attack: { kind: 'projectile', damage: at([10, 15, 21, 28, 38], i), cooldownMs: at([3500, 3300, 3100, 2900, 2700], i),
      count: at([1, 1, 2, 2, 3], i), pierce: 0, speed: 120, range: 600, spreadRad: 0,
      gu: { attachedMs: 3000, biteIntervalMs: 500, burstDamage: at([30, 45, 60, 80, 110], i), burstRadius: 65,
        maxActive: 3, maxAttached: 2, flightLifetimeMs: 6000 } },
    poison: { stacks: 2 },
  })),
};

export const FUSHI_PLAGUE: TechniqueDef = {
  id: 'fushi_plague', name: '《腐尸瘟疫》', school: 'poison', role: 'aux', tags: ['passive'], source: 'trigger',
  desc: '染毒敌人死亡时尸爆、传毒并留下两秒毒水；每秒尸爆十次、传染四十次，连锁深度二', color: 0x6a1b9a,
  levels: layers((i) => ({
    plague: { damage: at([8, 12, 17, 23, 32], i), perStack: at([1.5, 2, 2.5, 3, 4], i),
      spreadRatio: at([0.5, 0.5, 0.6, 0.75, 1], i), radius: 80, waterRadius: 55, waterLifetimeMs: 2000,
      waterTickMs: 500, maxWater: 20 },
    // 用户确认：毒水每0.5秒叠1层，也计入全场每秒40次传染预算。
    poison: { stacks: 1 },
  })),
};

export const BAIDU_GUARD: TechniqueDef = {
  id: 'baidu_guard', name: '《百毒护体》', school: 'poison', role: 'aux', tags: ['passive'], source: 'trigger',
  desc: '附近染毒敌人提供减伤与移速，最多十五名；十层以上敌人死亡时回复气血，间隔一秒', color: 0x00e676,
  levels: layers((i) => ({ poisonGuard: { radius: 180, maxCount: 15, reductionPerEnemy: at([0.012, 0.015, 0.018, 0.021, 0.025], i),
    maxSpeedPct: at([0.10, 0.12, 0.15, 0.18, 0.22], i), heal: at([1, 1.5, 2, 2.5, 3], i), healThreshold: 10, healIntervalMs: 1000 } })),
};

export const QIANJI_BONE_NEEDLE: TechniqueDef = {
  id: 'qianji_bone_needle', name: '《千机蚀骨针》', school: 'poison', role: 'link', tags: ['passive'], source: 'direct',
  desc: '敌人毒层达到或刷新到十五层以上时，射出紫金毒骨针造成直接伤害（可暴击）并提高受到的毒伤', color: 0xba68c8,
  link: { main: 'poison', sub: 'sword' },
  levels: layers((i) => ({
    qianji: {
      damage: at([20, 28, 38, 50, 65], i),
      count: at([2, 2, 3, 3, 4], i),
      poisonVulnPct: at([0.20, 0.25, 0.30, 0.35, 0.40], i),
      poisonVulnMs: 3000,
      thresholdStacks: 15,
      intervalMs: 400,
      targetIntervalMs: 1200,
    },
  })),
};

export const WENSHEN_BUHUAI_BODY: TechniqueDef = {
  id: 'wenshen_buhuai_body', name: '《瘟神不坏体》', school: 'poison', role: 'link', tags: ['passive'], source: 'trigger',
  desc: '站在自己的任意毒修持续区域内减伤提高；每次受击引燃周围140像素毒雾，造成基础加气血上限8%毒爆并叠4层', color: 0x8e24aa,
  link: { main: 'poison', sub: 'body' },
  levels: layers((i) => ({
    poison: { stacks: 4 },
    wenshen: {
      damageReductionPct: at([0.12, 0.15, 0.18, 0.22, 0.26], i),
      burstDamage: at([12, 18, 25, 34, 45], i),
      hpRatio: 0.08,
      burstRadius: 140,
      burstPoisonStacks: 4,
      burstIntervalMs: 500,
    },
  })),
};

export const POISON_TECHNIQUES: readonly TechniqueDef[] = [
  WANZHANG_POISON_ART, BILIN_MIST, HUAXUE_TOXIN, BAIZU_POISON_RING, FUGU_POISON_SWAMP,
  DUANCHANG_CURSE, JINCAN_GU, FUSHI_PLAGUE, BAIDU_GUARD, QIANJI_BONE_NEEDLE,
  WENSHEN_BUHUAI_BODY,
];
