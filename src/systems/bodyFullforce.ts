import { LIMITS } from '../config/limits';
import { BRANCH_PARAMS } from '../data/branches';

export function gainFistPower(power: number, dtMs: number, hurt = false): number {
  const b = BRANCH_PARAMS.body_fullforce;
  return Math.min(LIMITS.maxFistPower, Math.max(0, power) + Math.max(0, dtMs) * b.powerPerSec / 1000 + (hurt ? b.powerOnHurt : 0));
}

export function releaseFistPower(power: number, readyAtMs: number, nowMs: number, nascent: boolean): {
  released: boolean; power: number; readyAtMs: number;
} {
  if (power < LIMITS.maxFistPower || nowMs < readyAtMs) return { released: false, power, readyAtMs };
  return { released: true, power: nascent ? BRANCH_PARAMS.body_fullforce.refund : 0,
    readyAtMs: nowMs + BRANCH_PARAMS.body_fullforce.intervalMs };
}

/** 第三处焦土到来时归还最旧区域，活动区域始终不超过两处。 */
export function reserveScorchedEarth<T>(zones: T[]): T | undefined {
  return zones.length >= LIMITS.maxScorchedEarth ? zones.shift() : undefined;
}
