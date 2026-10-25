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
  desc: '在敌群处开启毒沼，沼内敌人减速并持续叠毒', color: 0x6a1b9a,
  levels: layers((i) => ({
    attack: {
      kind: 'zone', damage: 0, cooldownMs: at([4500, 4200, 4000, 3800, 3500], i),
      lifetimeMs: 4000, radius: at([95, 105, 115, 130, 145], i),
      tickMs: 500, placement: 'densest', searchRadius: 300, maxActive: 3,
    },
    poison: { stacks: at([1, 2, 2, 3, 3], i) },
    debuff: { slowPct: 0.35, slowMs: 600 },
  })),
};

export const POISON_TECHNIQUES: readonly TechniqueDef[] = [
  WANZHANG_POISON_ART, BILIN_MIST, HUAXUE_TOXIN, BAIZU_POISON_RING, FUGU_POISON_SWAMP,
];
