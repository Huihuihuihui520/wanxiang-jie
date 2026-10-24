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

export const POISON_TECHNIQUES: readonly TechniqueDef[] = [WANZHANG_POISON_ART, BILIN_MIST, HUAXUE_TOXIN];
