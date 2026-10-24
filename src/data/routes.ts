import type { RealmV4 } from './progression';
import type { School } from './types';

// 主修、副修的基础属性与副修附加效果（design.md 5.1、5.2 节，docs/techniques-v4.md 0.7 节）。全部为首轮测试初值

/** 所有角色的基础回血（每秒） */
export const BASE_REGEN_PER_SEC = 0.5;

/** 路线属性：按境界取值，[炼气, 筑基, 金丹, 元婴] */
export type RouteStat =
  | 'directDamagePct' | 'maxHp' | 'damageReductionPct' | 'poisonDpsPct'
  | 'moveSpeedPct' | 'regenPerSec' | 'poisonedContactCutPct';

type PerRealm = readonly [number, number, number, number];

/** 主修各境界的基础属性 */
export const MAIN_ROUTE_STATS: Readonly<Record<School, Readonly<Partial<Record<RouteStat, PerRealm>>>>> = {
  sword: { directDamagePct: [0.1, 0.2, 0.3, 0.4], moveSpeedPct: [0.03, 0.06, 0.09, 0.12] },
  body: { maxHp: [20, 50, 90, 140], damageReductionPct: [0.03, 0.06, 0.09, 0.12], regenPerSec: [0.5, 1, 1.5, 2] },
  poison: { poisonDpsPct: [0.1, 0.2, 0.3, 0.4], poisonedContactCutPct: [0.1, 0.15, 0.2, 0.25] },
};

/** 副修基础属性 = 同境界主修 × 该系数（低于主修，实测确定） */
export const SUB_ROUTE_RATIO = 0.5;

/** 副修附加效果：主修直接命中触发，触发产生的伤害不再触发（design.md 7.2 节） */
export const SUB_EFFECTS = {
  /** 剑：只提高主修直接攻击，不额外释放飞剑（由 directDamagePct 承担） */
  sword: {},
  /** 体：受击反震（反震伤害，独立间隔） */
  body: { counter: { damage: 10, radius: 100, intervalMs: 800 } },
  /** 毒：主修直接命中叠毒，同一目标间隔 */
  poison: { poisonStacks: 1, perTargetIntervalMs: 1000 },
} as const;

export function realmIndex(realm: RealmV4): number {
  return ['lianqi', 'zhuji', 'jindan', 'yuanying'].indexOf(realm);
}

export const SCHOOL_NAMES: Readonly<Record<School, string>> = { sword: '剑修', body: '体修', poison: '毒修' };

/** 选择副修时卡面上的说明 */
export const SUB_DESC: Readonly<Record<School, string>> = {
  sword: '主修的直接攻击伤害与移速提高（主修的一半）',
  body: '气血、减伤、回血提高（主修的一半），受击时反震周围',
  poison: '主修的直接命中附毒（同一目标间隔 1 秒），毒伤提高，染毒敌人接触伤害降低',
};

export const SPECIALIST_DESC = '不增加第二件法宝；只有专精能获得专精器灵，金丹时多一个专精分支';
