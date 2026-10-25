import type { DebuffApply } from '../data/types';

// 敌人减益（design.md 7.4 节）：同类取最大值、不相加；按敌人等级封顶；定身只对普通敌人

export type EnemyRank = 'normal' | 'elite' | 'boss';

export interface DebuffState {
  poisonVulnPct: number;
  poisonVulnMs: number;
  slowPct: number;
  slowMs: number;
  rootMs: number;
  vulnPct: number;
  vulnMs: number;
  contactCutPct: number;
  contactCutMs: number;
}

/** 各等级的减速上限；接触伤害最多降低的比例 */
export const DEBUFF_CAPS = {
  slow: { normal: 0.6, elite: 0.45, boss: 0.3 } as Readonly<Record<EnemyRank, number>>,
  contactCut: 0.5,
  /** 精英、首领被定身时改为这个减速 */
  rootAsSlowPct: 0.3,
} as const;

export function createDebuffs(): DebuffState {
  return { poisonVulnPct: 0, poisonVulnMs: 0, slowPct: 0, slowMs: 0, rootMs: 0, vulnPct: 0, vulnMs: 0, contactCutPct: 0, contactCutMs: 0 };
}

export function resetDebuffs(s: DebuffState): void {
  Object.assign(s, createDebuffs());
}

/** 同类取最大：更强的覆盖；同样强时延长；更弱的只在原效果结束后生效 */
function stronger(pct: number, ms: number, curPct: number, curMs: number): [number, number] {
  if (curMs <= 0 || pct > curPct) return [pct, ms];
  if (pct === curPct) return [pct, Math.max(ms, curMs)];
  return [curPct, curMs];
}

export function applyDebuff(s: DebuffState, d: DebuffApply, rank: EnemyRank): void {
  if (d.poisonVulnPct && d.poisonVulnMs) {
    [s.poisonVulnPct, s.poisonVulnMs] = stronger(d.poisonVulnPct, d.poisonVulnMs, s.poisonVulnPct, s.poisonVulnMs);
  }
  if (d.slowPct && d.slowMs) [s.slowPct, s.slowMs] = stronger(d.slowPct, d.slowMs, s.slowPct, s.slowMs);
  if (d.rootMs) {
    if (rank === 'normal') s.rootMs = Math.max(s.rootMs, d.rootMs);
    else [s.slowPct, s.slowMs] = stronger(DEBUFF_CAPS.rootAsSlowPct, d.rootMs, s.slowPct, s.slowMs);
  }
  if (d.vulnPct && d.vulnMs) [s.vulnPct, s.vulnMs] = stronger(d.vulnPct, d.vulnMs, s.vulnPct, s.vulnMs);
  if (d.contactCutPct && d.contactCutMs) {
    [s.contactCutPct, s.contactCutMs] = stronger(d.contactCutPct, d.contactCutMs, s.contactCutPct, s.contactCutMs);
  }
}

export function tickDebuffs(s: DebuffState, dtMs: number): void {
  s.poisonVulnMs = Math.max(0, s.poisonVulnMs - dtMs);
  s.slowMs = Math.max(0, s.slowMs - dtMs);
  s.rootMs = Math.max(0, s.rootMs - dtMs);
  s.vulnMs = Math.max(0, s.vulnMs - dtMs);
  s.contactCutMs = Math.max(0, s.contactCutMs - dtMs);
}

/** 移速倍率：定身为 0；减速按等级封顶 */
export function speedMultiplier(s: Readonly<DebuffState>, rank: EnemyRank): number {
  if (s.rootMs > 0) return 0;
  return 1 - (s.slowMs > 0 ? Math.min(s.slowPct, DEBUFF_CAPS.slow[rank]) : 0);
}

/** 受到伤害的倍率（易伤） */
export function damageTakenMultiplier(s: Readonly<DebuffState>): number {
  return 1 + (s.vulnMs > 0 ? s.vulnPct : 0);
}

/** 普通易伤与毒伤易伤分别结算，各自内部仍只取最大值。 */
export function poisonDamageMultiplier(s: Readonly<DebuffState>): number {
  return damageTakenMultiplier(s) * (1 + (s.poisonVulnMs > 0 ? s.poisonVulnPct : 0));
}

/** 接触伤害倍率：减益与主角路线的“染毒敌人接触伤害降低”取最大值，封顶 50% */
export function contactMultiplier(s: Readonly<DebuffState>, extraCutPct = 0): number {
  const cut = Math.max(s.contactCutMs > 0 ? s.contactCutPct : 0, extraCutPct);
  return 1 - Math.min(DEBUFF_CAPS.contactCut, cut);
}

export function rankOf(def: { rank?: 'elite' | 'boss' }): EnemyRank {
  return def.rank ?? 'normal';
}
