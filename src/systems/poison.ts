// 毒层（design.md 7.3 节）：上限 20 层、刷新持续时间、记录毒来源、引爆消耗所结算的毒层
// 毒伤加成（法宝增幅、毒修路线）由调用方按 damage.ts 的规则乘上

export interface PoisonParamsV4 {
  maxStacks: number;
  durationMs: number;
  dpsPerStack: number;
}

export const POISON_V4: PoisonParamsV4 = { maxStacks: 20, durationMs: 4000, dpsPerStack: 2 };

/** 毒来源最多 16 种（位掩码） */
export const MAX_POISON_SOURCES = 16;

export interface PoisonState {
  /** 仅瘟疫传染留下的毒记录链深度；普通攻击重新上毒会清除此标记。 */
  plagueDepth?: number;
  stacks: number;
  /** 剩余持续时间 */
  ms: number;
  /** 毒来源位掩码，第 i 位表示第 i 种来源施加过（毒层清零时一起清空） */
  sources: number;
}

export function createPoison(): PoisonState {
  return { stacks: 0, ms: 0, sources: 0 };
}

/** 叠毒：不超过上限，刷新整体持续时间；sourceIndex 为 0~15 */
export function applyPoison(s: PoisonState, stacks: number, sourceIndex: number, p: PoisonParamsV4, bonusMs = 0, plagueDepth?: number): void {
  if (!(stacks > 0)) return;
  if (sourceIndex < 0 || sourceIndex >= MAX_POISON_SOURCES) throw new Error(`毒来源超出范围: ${sourceIndex}`);
  if (plagueDepth === undefined) delete s.plagueDepth;
  else if (s.stacks === 0) s.plagueDepth = plagueDepth;
  else if (s.plagueDepth !== undefined) s.plagueDepth = Math.min(s.plagueDepth, plagueDepth);
  s.stacks = Math.min(p.maxStacks, s.stacks + stacks);
  s.ms = p.durationMs + bonusMs;
  s.sources |= 1 << sourceIndex;
}

/** 推进持续时间，返回本段时间的毒伤（未乘加成）；到期后清空 */
export function tickPoison(s: PoisonState, dtMs: number, p: PoisonParamsV4, preserve = false): number {
  if (s.stacks <= 0) return 0;
  const active = preserve ? dtMs : Math.min(dtMs, s.ms);
  const damage = s.stacks * p.dpsPerStack * (active / 1000);
  if (preserve) return damage;
  s.ms -= dtMs;
  if (s.ms <= 0) clearPoison(s);
  return damage;
}

/** 对象池复用时重置 */
export function resetPoisonState(s: PoisonState): void {
  clearPoison(s);
}

export function clearPoison(s: PoisonState): void {
  delete s.plagueDepth;
  s.stacks = 0;
  s.ms = 0;
  s.sources = 0;
}

/** 引爆：伤害 = 被消耗层数 × 每层每秒伤害 × 结算秒数；消耗所结算的层数，不按目标最大气血放大 */
export function detonatePoison(s: PoisonState, consume: number, seconds: number, p: PoisonParamsV4): number {
  const used = Math.min(s.stacks, Math.max(0, consume));
  if (used === 0) return 0;
  s.stacks -= used;
  if (s.stacks === 0) clearPoison(s);
  return used * p.dpsPerStack * seconds;
}

/** 身上的毒来自几种不同来源（百毒交汇） */
export function poisonSourceCount(s: Readonly<PoisonState>): number {
  let n = 0;
  for (let bits = s.sources; bits !== 0; bits &= bits - 1) n += 1;
  return n;
}
