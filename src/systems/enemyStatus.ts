// 敌人扁平状态机：金裂甲、木灵籽、水滞缓/潮涌、火业火、土破韧/晕眩、引雷针与缚灵显露（零 GC 纯函数）

export interface EnemyStatus {
  armorBreakStacks: number;
  armorBreakMs: number;
  seedStacks: number;
  seedMs: number;
  slowMs: number;
  slowFactor: number;
  surgeMs: number;
  burnStacks: number;
  burnMs: number;
  burnTickMs: number;
  rootMs: number;
  stunMs: number;
  wallStunImmuneMs: number;
  earthPoiseHits: number;
  earthPoiseCdMs: number;
  lightningRodMs: number;
  lightningRodIcdMs: number;
  exposedMs: number;
  exposedBonusMult: number;
  shareDmgMs: number;
  shareGroupId: number;
  craterNoResistMs: number;
  shatterIcdMs: number;
}

export interface EnemyStatusTick {
  readonly burnTickCount: number;
  readonly burnStacksSnapshot: number;
  readonly moveScale: number;
  readonly isImmobilized: boolean;
}

const BURN_TICK_INTERVAL_MS = 500;

export function createEnemyStatus(): EnemyStatus {
  return {
    armorBreakStacks: 0, armorBreakMs: 0,
    seedStacks: 0, seedMs: 0,
    slowMs: 0, slowFactor: 1,
    surgeMs: 0,
    burnStacks: 0, burnMs: 0, burnTickMs: 0,
    rootMs: 0, stunMs: 0, wallStunImmuneMs: 0,
    earthPoiseHits: 0, earthPoiseCdMs: 0,
    lightningRodMs: 0, lightningRodIcdMs: 0,
    exposedMs: 0, exposedBonusMult: 0,
    shareDmgMs: 0, shareGroupId: 0,
    craterNoResistMs: 0, shatterIcdMs: 0,
  };
}

export function resetEnemyStatus(s: EnemyStatus): void {
  s.armorBreakStacks = 0; s.armorBreakMs = 0;
  s.seedStacks = 0; s.seedMs = 0;
  s.slowMs = 0; s.slowFactor = 1;
  s.surgeMs = 0;
  s.burnStacks = 0; s.burnMs = 0; s.burnTickMs = 0;
  s.rootMs = 0; s.stunMs = 0; s.wallStunImmuneMs = 0;
  s.earthPoiseHits = 0; s.earthPoiseCdMs = 0;
  s.lightningRodMs = 0; s.lightningRodIcdMs = 0;
  s.exposedMs = 0; s.exposedBonusMult = 0;
  s.shareDmgMs = 0; s.shareGroupId = 0;
  s.craterNoResistMs = 0; s.shatterIcdMs = 0;
}

export function applyArmorBreak(s: EnemyStatus, stacks = 1, durationMs = 4000): void {
  s.armorBreakStacks = Math.min(5, s.armorBreakStacks + stacks);
  s.armorBreakMs = Math.max(s.armorBreakMs, durationMs);
}

/** 叠加木灵籽，返回是否刚好叠满 3 层需要爆籽 */
export function applySeed(s: EnemyStatus, durationMs = 4000): boolean {
  s.seedMs = Math.max(s.seedMs, durationMs);
  s.seedStacks = Math.min(3, s.seedStacks + 1);
  return s.seedStacks >= 3;
}

export function applySlow(s: EnemyStatus, factor: number, durationMs: number): void {
  if (s.slowMs <= 0 || factor < s.slowFactor) s.slowFactor = factor;
  s.slowMs = Math.max(s.slowMs, durationMs);
}

export function applySurge(s: EnemyStatus, durationMs = 3000): void {
  s.surgeMs = Math.max(s.surgeMs, durationMs);
}

export function applyBurn(s: EnemyStatus, stacks = 1, durationMs = 3000): void {
  s.burnStacks = Math.min(5, s.burnStacks + stacks);
  s.burnMs = Math.max(s.burnMs, durationMs);
}

export function applyRoot(s: EnemyStatus, durationMs: number): void {
  s.rootMs = Math.max(s.rootMs, durationMs);
}

export function applyWallStun(s: EnemyStatus, durationMs = 500, immuneMs = 1500): boolean {
  if (s.wallStunImmuneMs > 0) return false;
  s.stunMs = Math.max(s.stunMs, durationMs);
  s.wallStunImmuneMs = immuneMs;
  return true;
}

/** A06: 免击退目标累计受 3 次土系重压时触发破韧 */
export function tickEarthPoise(s: EnemyStatus): boolean {
  if (s.earthPoiseCdMs > 0) return false;
  s.earthPoiseHits += 1;
  if (s.earthPoiseHits >= 3) {
    s.earthPoiseHits = 0;
    s.earthPoiseCdMs = 2000;
    return true;
  }
  return false;
}

export function applyLightningRod(s: EnemyStatus, durationMs: number): void {
  s.lightningRodMs = Math.max(s.lightningRodMs, durationMs);
}

export function applyExposed(s: EnemyStatus, bonusMult: number, durationMs = 2000): void {
  s.exposedMs = Math.max(s.exposedMs, durationMs);
  s.exposedBonusMult = Math.max(s.exposedBonusMult, bonusMult);
}

export function stepEnemyStatus(s: EnemyStatus, dtMs: number): EnemyStatusTick {
  if (s.armorBreakMs > 0 && (s.armorBreakMs -= dtMs) <= 0) { s.armorBreakMs = 0; s.armorBreakStacks = 0; }
  if (s.seedMs > 0 && (s.seedMs -= dtMs) <= 0) { s.seedMs = 0; s.seedStacks = 0; }
  if (s.slowMs > 0 && (s.slowMs -= dtMs) <= 0) { s.slowMs = 0; s.slowFactor = 1; }
  if (s.surgeMs > 0) s.surgeMs = Math.max(0, s.surgeMs - dtMs);
  if (s.rootMs > 0) s.rootMs = Math.max(0, s.rootMs - dtMs);
  if (s.stunMs > 0) s.stunMs = Math.max(0, s.stunMs - dtMs);
  if (s.wallStunImmuneMs > 0) s.wallStunImmuneMs = Math.max(0, s.wallStunImmuneMs - dtMs);
  if (s.earthPoiseCdMs > 0) s.earthPoiseCdMs = Math.max(0, s.earthPoiseCdMs - dtMs);
  if (s.lightningRodMs > 0) s.lightningRodMs = Math.max(0, s.lightningRodMs - dtMs);
  if (s.lightningRodIcdMs > 0) s.lightningRodIcdMs = Math.max(0, s.lightningRodIcdMs - dtMs);
  if (s.exposedMs > 0 && (s.exposedMs -= dtMs) <= 0) { s.exposedMs = 0; s.exposedBonusMult = 0; }
  if (s.shareDmgMs > 0 && (s.shareDmgMs -= dtMs) <= 0) { s.shareDmgMs = 0; s.shareGroupId = 0; }
  if (s.craterNoResistMs > 0) s.craterNoResistMs = Math.max(0, s.craterNoResistMs - dtMs);
  if (s.shatterIcdMs > 0) s.shatterIcdMs = Math.max(0, s.shatterIcdMs - dtMs);

  let burnTickCount = 0;
  const burnStacksSnapshot = s.burnStacks;
  if (s.burnMs > 0 && s.burnStacks > 0) {
    s.burnMs -= dtMs;
    s.burnTickMs += dtMs;
    while (s.burnTickMs >= BURN_TICK_INTERVAL_MS) {
      s.burnTickMs -= BURN_TICK_INTERVAL_MS;
      burnTickCount += 1;
    }
    if (s.burnMs <= 0) {
      s.burnMs = 0;
      s.burnStacks = 0;
      s.burnTickMs = 0;
    }
  }

  const isImmobilized = s.rootMs > 0 || s.stunMs > 0;
  const moveScale = isImmobilized ? 0 : s.slowMs > 0 ? s.slowFactor : 1;
  return { burnTickCount, burnStacksSnapshot, moveScale, isImmobilized };
}
