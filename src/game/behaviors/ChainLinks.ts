import type Phaser from 'phaser';
import type { AttackExtras } from '../../systems/attackParams';
import { chainNodes, chainSegments } from '../../systems/chainPull';
import { attackBase } from '../../systems/damage';
import { onSegment } from '../../systems/geometry';
import type { Vec2 } from '../../systems/vec';
import type { AttackSource, CombatContext } from '../CombatContext';

/** 一个功法一个Graphics，节点和线段各最多5，整波对同一目标只结算一次。 */
export class ChainLinks {
  private rule?: AttackExtras['chain'];
  private graphics?: Phaser.GameObjects.Graphics;
  private nextAt = 0;
  private snapshot = { nodes: 0, lines: 0 };
  get counts(): Readonly<{ nodes: number; lines: number }> { return this.snapshot; }
  constructor(private readonly scene: Phaser.Scene, private readonly source: AttackSource) {}
  configure(rule?: AttackExtras['chain']): void {
    this.rule = rule;
    if (!rule) { this.graphics?.destroy(); this.graphics = undefined; this.nextAt = 0; this.snapshot = { nodes: 0, lines: 0 }; }
  }
  update(ctx: CombatContext, nodes: readonly Vec2[], damage: number): void {
    if (!this.rule) return;
    const edges = chainSegments(nodes);
    this.snapshot = { nodes: chainNodes(nodes).length, lines: edges.length };
    if (!this.graphics && edges.length) this.graphics = this.scene.add.graphics().setDepth(18);
    this.graphics?.clear().lineStyle(2, this.source.color, 0.65);
    for (const edge of edges) this.graphics?.lineBetween(edge.a.x, edge.a.y, edge.b.x, edge.b.y);
    if (!edges.length || ctx.nowMs < this.nextAt) return;
    this.nextAt = ctx.nowMs + this.rule.intervalMs;
    const source = { ...this.source, id: `${this.source.id}:suolong`, source: 'trigger' as const, fromTrigger: true,
      hpDamagePct: 0, poisonStacks: 0, debuff: undefined, onHit: undefined, execute: undefined, poisonBurst: undefined, poisonDamage: false };
    const base = attackBase(damage, this.source.school, this.source.hpDamagePct, ctx.stats) * this.rule.damageMul;
    for (const enemy of [...ctx.enemies.active]) if (ctx.enemies.isAlive(enemy) && edges.some(e =>
      onSegment(e.a.x, e.a.y, e.b.x, e.b.y, this.rule!.width / 2, enemy.x, enemy.y, enemy.radius))) ctx.hitEnemy(enemy, base, source);
  }
  destroy(): void { this.graphics?.destroy(); this.graphics = undefined; }
}
