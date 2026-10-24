import type { BalanceCheckpoint } from '../data/balance';
import { LEVEL_DAMAGE_PCT, PLAYER_BASE } from '../data/player';
import { MAIN_ROUTE_STATS, realmIndex } from '../data/routes';
import { TIER_PARAMS } from '../data/treasures';
import type { TechniqueDef } from '../data/types';
import { POISON_V4 } from './poison';

// 能力估算模型（纯主修、只算核心功法、不计暴击与辅助功法，所以是保守的下限估计）
// 用来回答“某个时刻核心功法几下打死一只怪”，供平衡护栏测试使用

function levelMul(level: number): number {
  return 1 + LEVEL_DAMAGE_PCT * (level - 1);
}

function route(school: 'sword' | 'body' | 'poison', key: string, cp: BalanceCheckpoint): number {
  const values = (MAIN_ROUTE_STATS[school] as Record<string, readonly number[]>)[key];
  return values ? values[realmIndex(cp.realm)] : 0;
}

/** 剑修、体修核心功法一次命中的期望伤害 */
export function coreHitDamage(core: TechniqueDef, cp: BalanceCheckpoint): number {
  const layer = core.levels[cp.coreLayer - 1];
  const attack = layer.attack;
  if (!attack || !('damage' in attack)) throw new Error(`${core.id} 不是攻击功法`);
  const amp = 1 + TIER_PARAMS[cp.tier].amp;
  if (core.school === 'body') {
    const maxHp = PLAYER_BASE.maxHp + route('body', 'maxHp', cp);
    return (attack.damage + maxHp * (layer.hpDamagePct ?? 0)) * amp * levelMul(cp.level);
  }
  return attack.damage * amp * (1 + route(core.school, 'directDamagePct', cp)) * levelMul(cp.level);
}

/** 几击打死气血为 hp 的敌人 */
export function hitsToKill(hp: number, hit: number): number {
  return Math.ceil(hp / hit - 1e-9);
}

/**
 * 毒修核心：站在瘴气云里的敌人多少秒被毒死。
 * 涌出时受一次腐蚀并叠毒，之后每个结算间隔再叠一次（不超过 20 层），毒伤按层数持续结算
 */
export function poisonKillSec(core: TechniqueDef, cp: BalanceCheckpoint, hp: number, dtMs = 50): number {
  const layer = core.levels[cp.coreLayer - 1];
  const attack = layer.attack;
  if (!attack || attack.kind !== 'zone') throw new Error(`${core.id} 不是区域功法`);
  const mul = (1 + TIER_PARAMS[cp.tier].amp) * levelMul(cp.level);
  const dps = mul * (1 + route('poison', 'poisonDpsPct', cp)) * POISON_V4.dpsPerStack;
  const stacks = layer.poison?.stacks ?? 0;
  let left = hp - (attack.burstDamage ?? 0) * mul;
  let current = 0;
  let nextTick = 0;
  for (let t = 0; t <= 60_000; t += dtMs) {
    if (left <= 0) return t / 1000;
    if (t >= nextTick && t < attack.lifetimeMs) {
      current = Math.min(POISON_V4.maxStacks, current + stacks);
      nextTick += attack.tickMs;
    }
    left -= current * dps * (dtMs / 1000);
  }
  return Infinity;
}
