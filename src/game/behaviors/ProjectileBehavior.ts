import type { ArtifactDef, BehaviorParams, ProjectileParams } from '../../data/artifacts/types';
import type { Enemy } from '../EnemyManager';
import { findNearest, spreadAngles } from '../../systems/targeting';
import type { CombatContext } from '../CombatContext';
import type { ArtifactBehavior } from './ArtifactBehavior';

/** 没有目标时重新索敌的间隔（毫秒） */
const RETARGET_MS = 100;

// 投射物行为：冷却结束后朝最近的敌人发射 count 个投射物
export class ProjectileBehavior implements ArtifactBehavior {
  private params!: ProjectileParams;
  private timerMs = 0;
  private readonly nearby: Enemy[] = [];

  constructor(
    private readonly def: ArtifactDef,
    params: BehaviorParams,
  ) {
    this.configure(params);
  }

  configure(params: BehaviorParams): void {
    if (params.kind !== 'projectile') throw new Error(`参数类型不匹配: ${params.kind}`);
    this.params = params;
  }

  advance(ms: number): void {
    this.timerMs = Math.max(0, this.timerMs - ms);
  }

  update(dtMs: number, ctx: CombatContext): void {
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    const p = this.params;
    const { x, y } = ctx.player;
    ctx.enemies.grid.queryRadius(x, y, p.range, this.nearby);
    const target = findNearest(x, y, this.nearby, p.range);
    if (!target) {
      this.timerMs = RETARGET_MS;
      return;
    }
    const angle = Math.atan2(target.y - y, target.x - x);
    const count = p.count + ctx.stats.extraProjectiles;
    for (const a of spreadAngles(angle, count, p.spreadRad)) {
      ctx.projectiles.fire(this.def, x, y, { angle: a, speed: p.speed, range: p.range, damage: p.damage, pierce: p.pierce + ctx.stats.extraPierce });
    }
    this.timerMs = p.cooldownMs * ctx.stats.cooldownMul;
  }

  destroy(): void {}
}
