import { DOMAIN_LORD, RECKONING, SETTLEMENT } from '../data/runEnd';

export interface RunEndConfig {
  domainLord: { appearsAtMs: number; warnBeforeMs: number };
  reckoning: { atMs: number; warnBeforeMs: number };
}
const DEFAULT_CONFIG: RunEndConfig = { domainLord: DOMAIN_LORD, reckoning: RECKONING };
export interface SettlementConfig {
  perMinute: number;
  perSect: number;
  perTribulation: number;
  clearBonus: number;
}
export interface SettlementInput {
  survivedMs: number;
  sectsCleared: number;
  tribulationsPassed: number;
  cleared: boolean;
}
export interface SettlementResult { total: number; lines: { label: string; value: number }[] }

export function domainLordDue(
  elapsedMs: number, spawned: boolean, cfg: { appearsAtMs: number } = DOMAIN_LORD,
): boolean {
  return !spawned && elapsedMs >= cfg.appearsAtMs;
}

/** 时间区间左开右闭；跨过多个预告时优先清算，避免低优先级覆盖终局信息。 */
export function upcomingWarning(
  prevMs: number, nowMs: number, cfg: RunEndConfig = DEFAULT_CONFIG,
): 'domainLord' | 'reckoning' | null {
  const crossed = (at: number) => prevMs < at && nowMs >= at;
  if (crossed(cfg.reckoning.atMs - cfg.reckoning.warnBeforeMs)) return 'reckoning';
  if (crossed(cfg.domainLord.appearsAtMs - cfg.domainLord.warnBeforeMs)) return 'domainLord';
  return null;
}

export function runOutcome(
  elapsedMs: number, lordKilled: boolean, cfg: { atMs: number } = RECKONING,
): 'cleared' | 'reckoning' | null {
  if (lordKilled) return 'cleared';
  return elapsedMs >= cfg.atMs ? 'reckoning' : null;
}

function nonnegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function computeSettlement(input: SettlementInput, cfg: SettlementConfig = SETTLEMENT): SettlementResult {
  const lines = [
    { label: '存活', value: Math.floor(nonnegative(input.survivedMs) / 60000) * cfg.perMinute },
    { label: '宗门', value: nonnegative(input.sectsCleared) * cfg.perSect },
    { label: '元婴雷劫', value: nonnegative(input.tribulationsPassed) * cfg.perTribulation },
    { label: '通关', value: input.cleared ? cfg.clearBonus : 0 },
  ];
  return { total: lines.reduce((sum, line) => sum + line.value, 0), lines };
}
