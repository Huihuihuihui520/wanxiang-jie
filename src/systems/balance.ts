// 数值估算（纯函数）：在统一的“密集怪群”假设下比较各法宝的清怪能力。
// 只用于横向比较与护栏测试，不追求还原真实战斗。

import type { BehaviorParams, QuakeParams, SwordArrayParams } from '../data/artifacts/types';

export interface BalanceAssumptions {
  /** 怪群密度（只/平方像素），模拟被包围时主角附近的怪群 */
  crowdDensity: number;
  /** 敌人碰撞半径 */
  enemyRadius: number;
  /** 投射物碰撞半径 */
  projectileRadius: number;
  /** 环绕物碰撞半径 */
  orbitRadius: number;
  /** 主角气血上限 */
  playerMaxHp: number;
}

export interface Perf {
  /** 单次命中伤害 */
  hitDamage: number;
  /** 杀死一只敌人需要的命中次数 */
  hitsToKill: number;
  /** 对单个目标的每秒伤害 */
  singleDps: number;
  /** 密集怪群中每秒命中的目标次数 */
  targetHitsPerSec: number;
  /** 密集怪群中每秒击杀数估计 */
  killsPerSec: number;
}

/**
 * 估算一件法宝在给定等级参数下的表现。damageMul 为主角伤害倍率。
 * 尚无估算模型的行为类型返回 null。
 */
export function estimatePerf(p: BehaviorParams, enemyHp: number, damageMul: number, a: BalanceAssumptions): Perf | null {
  if (p.kind === 'swordArray') return swordArrayPerf(p, enemyHp, damageMul, a);
  if (p.kind === 'quake') return quakePerf(p, enemyHp, damageMul, a);
  if (!('damage' in p)) return null;
  const hitDamage = p.damage * damageMul;
  const hitsToKill = Math.max(1, Math.ceil(enemyHp / hitDamage));
  let singleDps: number;
  let targetHitsPerSec: number;
  switch (p.kind) {
    case 'projectile': {
      const sec = p.cooldownMs / 1000;
      // 每发投射物沿射线最多命中 pierce+1 个目标，受怪群密度限制
      const lane = 2 * (a.projectileRadius + a.enemyRadius) * p.range * a.crowdDensity;
      const perShot = Math.min(p.pierce + 1, Math.max(1, lane));
      singleDps = (hitDamage * p.count) / sec;
      targetHitsPerSec = (p.count * perShot) / sec;
      break;
    }
    case 'orbit': {
      // 每个环绕物每秒扫过一条环带；同一目标受 hitIntervalMs 限频
      const speed = p.radius * p.angularSpeed;
      const swept = speed * 2 * (a.orbitRadius + a.enemyRadius);
      singleDps = (hitDamage * 1000) / p.hitIntervalMs;
      targetHitsPerSec = p.count * swept * a.crowdDensity;
      break;
    }
    case 'sweep': {
      const sec = p.cooldownMs / 1000;
      const area = (p.arcRad / 2) * p.range * p.range;
      singleDps = hitDamage / sec;
      targetHitsPerSec = Math.max(1, area * a.crowdDensity) / sec;
      break;
    }
    case 'pulse': {
      const sec = p.cooldownMs / 1000;
      const area = Math.PI * p.radius * p.radius;
      singleDps = hitDamage / sec;
      targetHitsPerSec = Math.max(1, area * a.crowdDensity) / sec;
      break;
    }
    default:
      return null;
  }
  return { hitDamage, hitsToKill, singleDps, targetHitsPerSec, killsPerSec: targetHitsPerSec / hitsToKill };
}

/** 庚金剑阵：圆盘内所有敌人按限频受剑光切割，另有周期性单体斩击（斩击按可击杀比例计入清怪） */
function swordArrayPerf(p: SwordArrayParams, enemyHp: number, damageMul: number, a: BalanceAssumptions): Perf {
  const hitDamage = p.orbitDamage * damageMul;
  const hitsToKill = Math.max(1, Math.ceil(enemyHp / hitDamage));
  const reach = p.radius + 12 + a.enemyRadius;
  const inside = Math.PI * reach * reach * a.crowdDensity;
  const orbitHitsPerSec = (inside * 1000) / p.hitIntervalMs;
  const strikesPerSec = 1000 / p.strikeCooldownMs;
  const strikeDamage = p.strikeDamage * damageMul;
  return {
    hitDamage,
    hitsToKill,
    singleDps: (hitDamage * 1000) / p.hitIntervalMs + strikeDamage * strikesPerSec,
    targetHitsPerSec: orbitHitsPerSec + strikesPerSec,
    killsPerSec: orbitHitsPerSec / hitsToKill + strikesPerSec * Math.min(1, strikeDamage / enemyHp),
  };
}

/** 不灭崩山尺：扇形内全额伤害，扇形外的震荡波范围半额伤害 */
function quakePerf(p: QuakeParams, enemyHp: number, damageMul: number, a: BalanceAssumptions): Perf {
  const sec = p.cooldownMs / 1000;
  const hitDamage = (p.damage + a.playerMaxHp * p.maxHpRatio) * damageMul;
  const hitsToKill = Math.max(1, Math.ceil(enemyHp / hitDamage));
  const waveHits = Math.max(1, Math.ceil(enemyHp / (hitDamage / 2)));
  const sectorArea = (p.arcRad / 2) * p.range * p.range;
  const waveArea = Math.max(0, Math.PI * p.waveRadius * p.waveRadius - sectorArea);
  const inSector = Math.max(1, sectorArea * a.crowdDensity);
  const inWave = waveArea * a.crowdDensity;
  return {
    hitDamage,
    hitsToKill,
    singleDps: hitDamage / sec,
    targetHitsPerSec: (inSector + inWave) / sec,
    killsPerSec: (inSector / hitsToKill + inWave / waveHits) / sec,
  };
}

/** 第 minute 分钟时杂兵的血量（与 enemyHpMultiplier 同一公式） */
export function enemyHpAt(baseHp: number, hpGrowthPerMin: number, minute: number, hpGrowthQuadPerMin2 = 0): number {
  return baseHp * (1 + hpGrowthPerMin * minute + hpGrowthQuadPerMin2 * minute * minute);
}
