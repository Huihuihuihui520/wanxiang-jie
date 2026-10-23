import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ELITE_SCHEDULE, ENEMY_ELITE, SPAWN_CURVE, SPAWN_TABLE } from '../data/enemies';
import type { Rng } from '../systems/rng';
import { elitesDue, enemyHpMultiplier, pickSpawn, spawnBatchSize, spawnIntervalMs, spawnPosition } from '../systems/spawn';
import type { Vec2 } from '../systems/vec';
import type { EnemyManager } from './EnemyManager';

// 刷怪：普通敌人按刷怪表与节奏刷新，精英按时间表刷新
export class Spawner {
  private timerMs = 0;
  private elitesSpawned = 0;

  constructor(
    private readonly enemies: EnemyManager,
    private readonly rng: Rng,
  ) {}

  update(dtMs: number, elapsedMs: number, player: Readonly<Vec2>): void {
    const hpMul = enemyHpMultiplier(elapsedMs, SPAWN_CURVE);
    const due = elitesDue(elapsedMs, this.elitesSpawned, ELITE_SCHEDULE);
    // 优先刷精英；池满时不计入已生成数量，下帧继续补刷。
    for (let i = 0; i < due; i++) {
      const p = spawnPosition(player, this.rng, SPAWN_CURVE, WORLD_WIDTH, WORLD_HEIGHT);
      if (!this.enemies.spawn(ENEMY_ELITE, p.x, p.y, hpMul)) break;
      this.elitesSpawned += 1;
    }
    this.timerMs -= dtMs;
    if (this.timerMs > 0) return;
    this.timerMs += spawnIntervalMs(elapsedMs, SPAWN_CURVE);
    const batch = spawnBatchSize(elapsedMs, SPAWN_CURVE);
    for (let i = 0; i < batch; i++) {
      const def = pickSpawn(SPAWN_TABLE, elapsedMs, this.rng);
      if (!def) break;
      const p = spawnPosition(player, this.rng, SPAWN_CURVE, WORLD_WIDTH, WORLD_HEIGHT);
      if (!this.enemies.spawn(def, p.x, p.y, hpMul)) break;
    }
  }
}
