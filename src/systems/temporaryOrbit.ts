import { LIMITS } from '../config/limits';

/** 满容量时先回收最旧实体；同一场景所有周天功法共用此队列。 */
export function orbitRetirement<T>(entities: readonly T[], count = 1): T[] {
  return entities.slice(0, Math.max(0, entities.length + count - LIMITS.maxZhoutianEntities));
}

export function orbitExpired(now: number, createdAt: number, lifetimeMs: number): boolean {
  return now - createdAt >= lifetimeMs;
}
