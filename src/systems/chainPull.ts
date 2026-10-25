import { LIMITS } from '../config/limits';
import type { EnemyRank } from './debuffs';
import type { Vec2 } from './vec';

export interface ChainSegment { a: Vec2; b: Vec2 }
/** 重合的区域不产生零长度气链。固定节点数量后只保留最近的5条边，避免两两全连。 */
export function chainNodes(nodes: readonly Vec2[]): Vec2[] {
  const unique: Vec2[] = [];
  for (const p of nodes) {
    if (unique.length >= LIMITS.maxChainNodes) break;
    if (!unique.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6)) unique.push(p);
  }
  return unique;
}
export function chainSegments(nodes: readonly Vec2[]): ChainSegment[] {
  const points = chainNodes(nodes), edges: (ChainSegment & { distance: number; i: number; j: number })[] = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    const a = points[i], b = points[j]; edges.push({ a, b, i, j, distance: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 });
  }
  edges.sort((a, b) => a.distance - b.distance);
  const groups = points.map((_, i) => i), selected: typeof edges = [];
  for (const edge of edges) {
    if (selected.length >= LIMITS.maxChainLines) break;
    if (groups[edge.i] === groups[edge.j]) continue;
    const from = groups[edge.j], to = groups[edge.i];
    for (let i = 0; i < groups.length; i++) if (groups[i] === from) groups[i] = to;
    selected.push(edge);
  }
  for (const edge of edges) if (selected.length < LIMITS.maxChainLines && !selected.includes(edge)) selected.push(edge);
  return selected.map(({ a, b }) => ({ a, b }));
}
export interface PullBudget { at: number; seen: Set<string> }
export function admitPull(budget: PullBudget, now: number, key: string): boolean {
  if (budget.at !== now) { budget.at = now; budget.seen.clear(); }
  if (budget.seen.has(key) || budget.seen.size >= LIMITS.maxPullTargetsPerFrame) return false;
  budget.seen.add(key); return true;
}
/** 返回给既有位移入口的请求距离，其后由入口执行精英减半，避免重复减半或越过中心。 */
export function pullRequest(distance: number, rank: EnemyRank, amount: number): number {
  return rank === 'boss' ? 0 : Math.max(0, Math.min(amount, distance * (rank === 'elite' ? 2 : 1)));
}
export function onZoneEdge(distance: number, radius: number, enemyRadius: number, width: number): boolean {
  return distance >= Math.max(0, radius - width) && distance <= radius + enemyRadius;
}
