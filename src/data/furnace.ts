// 乾坤鼎丹方（见 docs/design.md 6.5 节），按顺序匹配第一条，初值待试玩确认
import type { StatKey } from './techniques/types';
import type { School } from './types';

/** 一份药引：顿悟时投入的卡片，或击杀精英、攻破宗门得到的妖丹 */
export type Ingredient =
  | { kind: 'artifact'; school: School }
  | { kind: 'technique'; school: School }
  | { kind: 'material' };

/** 丹药可提供的属性：现有属性，加上飞剑穿透与对首领伤害两项新属性 */
export type PillStat = StatKey | 'extraPierce' | 'bossDamagePct';

export type PillEffect =
  | { kind: 'addSocket' }
  | { kind: 'techniquesUp' }
  | { kind: 'stats'; stats: Readonly<Partial<Record<PillStat, number>>> };

/** 配方匹配条件 */
export type RecipeMatch =
  | { kind: 'allArtifact' }
  | { kind: 'allTechnique' }
  | { kind: 'allMaterial' }
  | { kind: 'school'; school: School; min: number }
  | { kind: 'any' };

export interface PillRecipe {
  id: string;
  name: string;
  desc: string;
  match: RecipeMatch;
  effect: PillEffect;
}

/** 每炉需要的药引份数 */
export const FURNACE_CAPACITY = 3;
/** 熬炼时长（毫秒，游戏时间） */
export const FURNACE_BREW_MS = 15_000;
/** 击杀精英获得的妖丹份数 */
export const ELITE_MATERIALS = 1;
/** 宗门覆灭获得的妖丹份数 */
export const SECT_MATERIALS = 2;

export const PILL_RECIPES: readonly PillRecipe[] = [
  {
    id: 'wanbing_sword_embryo', name: '万兵剑胎', desc: '辅孔最少的主位法宝增加 1 个辅孔',
    match: { kind: 'allArtifact' }, effect: { kind: 'addSocket' },
  },
  {
    id: 'tihu_pill', name: '醍醐灌顶丹', desc: '已有功法全部提升 1 层',
    match: { kind: 'allTechnique' }, effect: { kind: 'techniquesUp' },
  },
  {
    id: 'pozhang_pill', name: '破障丹', desc: '对宗门掌门、界域主宰的伤害 +40%',
    match: { kind: 'allMaterial' }, effect: { kind: 'stats', stats: { bossDamagePct: 0.4 } },
  },
  {
    id: 'taibai_pill', name: '太白庚金丹', desc: '飞剑与环绕物数量 +1，飞剑穿透 +1',
    match: { kind: 'school', school: 'sword', min: 2 }, effect: { kind: 'stats', stats: { extraProjectiles: 1, extraPierce: 1 } },
  },
  {
    id: 'xuanhuang_pill', name: '玄黄不灭丹', desc: '气血上限 +40，受到的伤害 -10%',
    match: { kind: 'school', school: 'body', min: 2 }, effect: { kind: 'stats', stats: { maxHp: 40, damageReductionPct: 0.1 } },
  },
  {
    id: 'peiyuan_pill', name: '培元丹', desc: '伤害 +15%',
    match: { kind: 'any' }, effect: { kind: 'stats', stats: { damagePct: 0.15 } },
  },
];
