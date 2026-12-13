// 敌人异常状态机：减速、冰冻、定身、易伤与火系灼烧（纯函数）

export interface EnemyStatus {
  slowMs: number;
  slowFactor: number;
  freezeMs: number;
  rootMs: number;
  vulnMs: number;
  burnMs: number;
  burnTickMs: number;
  burnDps: number;
}

export interface EnemyStatusTick {
  readonly burnDamage: number;
  readonly moveScale: number;
  readonly isImmobilized: boolean;
  readonly damageTakenMul: number;
}

const BURN_TICK_INTERVAL_MS = 500;

export function createEnemyStatus(): EnemyStatus {
  return {
    slowMs: 0,
    slowFactor: 1,
    freezeMs: 0,
    rootMs: 0,
    vulnMs: 0,
    burnMs: 0,
    burnTickMs: 0,
    burnDps: 0,
  };
}

export function resetEnemyStatus(s: EnemyStatus): void {
  s.slowMs = 0;
  s.slowFactor = 1;
  s.freezeMs = 0;
  s.rootMs = 0;
  s.vulnMs = 0;
  s.burnMs = 0;
  s.burnTickMs = 0;
  s.burnDps = 0;
}

export function applySlow(s: EnemyStatus, factor: number, durationMs: number): void {
  if (s.slowMs <= 0 || factor < s.slowFactor) s.slowFactor = factor;
  s.slowMs = Math.max(s.slowMs, durationMs);
}

export function applyFreeze(s: EnemyStatus, durationMs: number): void {
  s.freezeMs = Math.max(s.freezeMs, durationMs);
}

export function applyRoot(s: EnemyStatus, durationMs: number): void {
  s.rootMs = Math.max(s.rootMs, durationMs);
}

export function applyVuln(s: EnemyStatus, durationMs: number): void {
  s.vulnMs = Math.max(s.vulnMs, durationMs);
}

export function applyBurn(s: EnemyStatus, dps: number, durationMs: number): void {
  s.burnDps = Math.max(s.burnDps, dps);
  s.burnMs = Math.max(s.burnMs, durationMs);
}

export function stepEnemyStatus(s: EnemyStatus, dtMs: number): EnemyStatusTick {
  if (s.slowMs > 0) {
    s.slowMs = Math.max(0, s.slowMs - dtMs);
    if (s.slowMs <= 0) s.slowFactor = 1;
  }
  if (s.freezeMs > 0) s.freezeMs = Math.max(0, s.freezeMs - dtMs);
  if (s.rootMs > 0) s.rootMs = Math.max(0, s.rootMs - dtMs);
  if (s.vulnMs > 0) s.vulnMs = Math.max(0, s.vulnMs - dtMs);

  let burnDamage = 0;
  if (s.burnMs > 0) {
    s.burnMs = Math.max(0, s.burnMs - dtMs);
    s.burnTickMs += dtMs;
    if (s.burnTickMs >= BURN_TICK_INTERVAL_MS) {
      s.burnTickMs -= BURN_TICK_INTERVAL_MS;
      burnDamage = Math.max(1, Math.round(s.burnDps * (BURN_TICK_INTERVAL_MS / 1000)));
    }
    if (s.burnMs <= 0) s.burnDps = 0;
  }

  const isImmobilized = s.freezeMs > 0 || s.rootMs > 0;
  const moveScale = isImmobilized ? 0 : s.slowMs > 0 ? s.slowFactor : 1;
  const damageTakenMul = s.vulnMs > 0 ? 1.3 : 1;
  return { burnDamage, moveScale, isImmobilized, damageTakenMul };
}
