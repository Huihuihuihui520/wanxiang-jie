import { LEVEL_DAMAGE_PCT } from '../data/player';
import type { RealmV4 } from '../data/progression';
import { BASE_REGEN_PER_SEC, MAIN_ROUTE_STATS, realmIndex, SUB_EFFECTS, SUB_ROUTE_RATIO, type RouteStat } from '../data/routes';
import { TIER_PARAMS } from '../data/treasures';
import type { AttributeCardDef, School, StatKeyV4, TechniqueDef, TreasureDef } from '../data/types';
import { SCHOOLS } from '../data/types';
import { subSchool, type Build } from './build';
import { poisonGuardBonuses } from './poisonAux';

// 主角属性：基础 + 路线（按境界）+ 被动功法 + 通用属性卡 + 法宝本系增幅（design.md 7.1 节）
// 减伤按乘法合并（收益递减），并受上限约束

export interface BaseStatsV4 {
  maxHp: number;
  moveSpeed: number;
  critChance: number;
  critMultiplier: number;
}

export interface StatCapsV4 {
  /** 减伤上限（design.md 7.2 节：不能叠到永久免伤） */
  damageReduction: number;
  critChance: number;
}

/** 一个受击反震来源（功法或体修副修） */
export interface CounterSource {
  id: string;
  damage: number;
  radius: number;
  intervalMs: number;
  /** 额外的“气血上限 × 比例”伤害 */
  hpPct?: number;
}

export interface PlayerStatsV4 {
  /** 厚皮：减伤结算之后的接触伤害固定减免 */
  contactDamageFlatReduction: number;
  maxHp: number;
  moveSpeed: number;
  critChance: number;
  critMultiplier: number;
  /** 受到伤害降低比例（已收益递减并封顶） */
  damageReduction: number;
  /** 移动时攻击功法冷却恢复加快比例 */
  movingCooldownPct: number;
  /** 身体接触每秒伤害 */
  contactDps: number;
  /** 主修直接攻击伤害提高比例（剑修路线） */
  directDamagePct: number;
  /** 毒伤提高比例（毒修路线） */
  poisonDpsPct: number;
  /** 体系攻击功法额外的“气血上限 × 比例”伤害 */
  bodyHpDamagePct: number;
  /** 毒层持续时间延长（毫秒） */
  poisonDurationBonusMs: number;
  /** 每层每秒毒伤（默认 2，功法可提高） */
  poisonStackDps: number;
  /** 每秒回复气血（基础回血 + 路线 + 功法；实际回复另受每秒上限约束） */
  regenPerSec: number;
  /** 染毒敌人对主角的接触伤害降低比例（毒修路线） */
  poisonedContactCutPct: number;
  /** 境界伤害倍率：按总等级，作用于主角造成的全部伤害 */
  levelDamageMul: number;
  /** 各流派法宝增幅：只作用于该流派功法的伤害 */
  schoolAmp: Readonly<Record<School, number>>;
  /** 受击反震来源 */
  counters: readonly CounterSource[];
  /** 副修毒：主修直接命中叠毒；null 表示没有 */
  subPoison: { stacks: number; perTargetIntervalMs: number } | null;
}

export interface StatsCatalog {
  techniques: Readonly<Record<string, TechniqueDef>>;
  treasures: Readonly<Record<string, TreasureDef>>;
  attributes: readonly AttributeCardDef[];
}

/** 默认每层每秒毒伤（design.md 7.3 节） */
const DEFAULT_POISON_STACK_DPS = 2;

/** 这些属性取各来源的最大值，不相加 */
const MAX_STATS: ReadonlySet<StatKeyV4> = new Set(['poisonStackDps']);

/** 路线属性：主修全额，副修按系数（专精不额外加成，design.md 5.3 节） */
export function routeStat(build: Build, realm: RealmV4, stat: RouteStat): number {
  const i = realmIndex(realm);
  let total = MAIN_ROUTE_STATS[build.main][stat]?.[i] ?? 0;
  const sub = subSchool(build);
  if (sub) total += (MAIN_ROUTE_STATS[sub][stat]?.[i] ?? 0) * SUB_ROUTE_RATIO;
  return total;
}

/** level：总等级 1~40，决定境界伤害倍率 */
export function computeStatsV4(base: BaseStatsV4, build: Build, catalog: StatsCatalog, caps: StatCapsV4, level = 1, poisonedNearby = 0): PlayerStatsV4 {
  const sum: Partial<Record<StatKeyV4, number>> = {};
  /** 取最大值而不相加的属性 */
  const maxStat: Partial<Record<StatKeyV4, number>> = {};
  const add = (stats: Readonly<Partial<Record<StatKeyV4, number>>> | undefined, times = 1) => {
    if (!stats) return;
    for (const [k, v] of Object.entries(stats) as [StatKeyV4, number][]) {
      if (MAX_STATS.has(k)) maxStat[k] = Math.max(maxStat[k] ?? 0, v);
      else sum[k] = (sum[k] ?? 0) + v * times;
    }
  };
  const reductions: number[] = [routeStat(build, build.realm, 'damageReductionPct')];
  const counters: CounterSource[] = [];
  for (const owned of build.techniques) {
    const def = catalog.techniques[owned.id];
    const level = def?.levels[Math.min(owned.level, def.levels.length) - 1];
    if (!def || !level) continue;
    const { damageReductionPct, ...rest } = level.stats ?? {};
    add(rest);
    if (damageReductionPct) reductions.push(damageReductionPct);
    if (level.poisonGuard) {
      const guard = poisonGuardBonuses(level.poisonGuard, poisonedNearby);
      reductions.push(guard.reduction);
      add({ moveSpeedPct: guard.speedPct });
    }
    if (level.counter) counters.push({ id: def.id, ...level.counter });
  }
  for (const card of catalog.attributes) {
    const picks = build.attributePicks[card.id] ?? 0;
    if (picks > 0) add(card.stats, picks);
  }
  const sub = subSchool(build);
  if (sub === 'body') counters.push({ id: 'sub_body', ...SUB_EFFECTS.body.counter });

  const schoolAmp = Object.fromEntries(SCHOOLS.map((s) => [s, 0])) as Record<School, number>;
  for (const slot of [build.treasures.main, build.treasures.sub]) {
    const def = slot ? catalog.treasures[slot.id] : undefined;
    add(def?.innate?.stats);
    if (def) schoolAmp[def.school] = Math.max(schoolAmp[def.school], TIER_PARAMS[def.tier].amp);
  }

  const taken = reductions.reduce((acc, r) => acc * (1 - r), 1);
  return {
    maxHp: (base.maxHp + routeStat(build, build.realm, 'maxHp') + (sum.maxHp ?? 0)) * (1 + (sum.maxHpPct ?? 0)),
    contactDamageFlatReduction: sum.contactDamageFlatReduction ?? 0,
    moveSpeed: base.moveSpeed * (1 + (sum.moveSpeedPct ?? 0) + routeStat(build, build.realm, 'moveSpeedPct')),
    critChance: Math.min(caps.critChance, base.critChance + (sum.critChance ?? 0)),
    critMultiplier: base.critMultiplier,
    damageReduction: Math.min(caps.damageReduction, 1 - taken),
    movingCooldownPct: sum.movingCooldownPct ?? 0,
    contactDps: sum.contactDps ?? 0,
    directDamagePct: routeStat(build, build.realm, 'directDamagePct'),
    poisonDpsPct: routeStat(build, build.realm, 'poisonDpsPct'),
    bodyHpDamagePct: sum.bodyHpDamagePct ?? 0,
    poisonDurationBonusMs: sum.poisonDurationMs ?? 0,
    poisonStackDps: Math.max(DEFAULT_POISON_STACK_DPS, maxStat.poisonStackDps ?? 0),
    regenPerSec: BASE_REGEN_PER_SEC + routeStat(build, build.realm, 'regenPerSec') + (sum.regenPerSec ?? 0),
    poisonedContactCutPct: routeStat(build, build.realm, 'poisonedContactCutPct'),
    levelDamageMul: 1 + LEVEL_DAMAGE_PCT * (Math.max(1, level) - 1),
    schoolAmp,
    counters,
    subPoison: sub === 'poison' ? { stacks: SUB_EFFECTS.poison.poisonStacks, perTargetIntervalMs: SUB_EFFECTS.poison.perTargetIntervalMs } : null,
  };
}
