// 可设种子的随机数（mulberry32）及动态/URL 种子解析

export type Rng = () => number;

export interface ResolveRunSeedOptions {
  readonly explicitSeed?: number;
  readonly search?: string;
  readonly previousSeed?: number;
  readonly nowMs?: number;
  readonly randomUnit?: number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(seed: number): number {
  return Math.trunc(seed) >>> 0;
}

export function parseSeedFromSearch(search: string): number | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('seed')?.trim() ?? '';
  if (!/^-?\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return null;
  return normalizeSeed(parsed);
}

export function generateDynamicSeed(
  previousSeed?: number,
  nowMs = Date.now(),
  randomUnit = Math.random(),
): number {
  const clampedUnit = Math.max(0, Math.min(0.999999999, randomUnit));
  const next = ((Math.trunc(nowMs) >>> 0) ^ (Math.floor(clampedUnit * 0xffffffff) >>> 0)) >>> 0;
  if (previousSeed !== undefined && next === (previousSeed >>> 0)) {
    return (next + 0x9e3779b9) >>> 0;
  }
  return next;
}

export function resolveRunSeed(opts: ResolveRunSeedOptions = {}): number {
  if (opts.explicitSeed !== undefined && Number.isFinite(opts.explicitSeed)) {
    return normalizeSeed(opts.explicitSeed);
  }
  const urlSeed = opts.search ? parseSeedFromSearch(opts.search) : null;
  if (urlSeed !== null) return urlSeed;
  return generateDynamicSeed(opts.previousSeed, opts.nowMs, opts.randomUnit);
}
