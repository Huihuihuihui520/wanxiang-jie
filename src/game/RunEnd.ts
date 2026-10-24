import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ALL_ENEMIES, type EnemyDef } from '../data/enemies';
import { DOMAIN_LORD, RECKONING } from '../data/runEnd';
import type { Rng } from '../systems/rng';
import { domainLordDue, runOutcome, upcomingWarning } from '../systems/runEnd';
import { clamp, type Vec2 } from '../systems/vec';
import type { Banner } from './Banner';
import type { EnemyManager } from './EnemyManager';

export type RunOutcome = 'cleared' | 'reckoning';

const LORD_DEF: EnemyDef = (() => {
  const def = ALL_ENEMIES.find((enemy) => enemy.id === DOMAIN_LORD.enemyId);
  if (!def) throw new Error(`未定义界域主宰: ${DOMAIN_LORD.enemyId}`);
  return def;
})();

/** 终局：第 15 分钟界域主宰（击杀即通关）、第 20 分钟天道清算，以及两者的横幅预告。 */
export class RunEnd {
  private prevMs = 0;
  private lordSpawned = false;
  private lordKilled = false;

  constructor(
    private readonly enemies: EnemyManager,
    private readonly rng: Rng,
    private readonly banner: Pick<Banner, 'show'>,
  ) {}

  get state(): { lordSpawned: boolean; lordKilled: boolean } {
    return { lordSpawned: this.lordSpawned, lordKilled: this.lordKilled };
  }

  /** 每帧调用；返回本局结束方式，未结束时返回 null。渡劫中到达计划时间时，界域主宰等雷劫结束再出现 */
  update(elapsedMs: number, player: Readonly<Vec2>, tribulationActive = false): RunOutcome | null {
    const warning = upcomingWarning(this.prevMs, elapsedMs);
    this.prevMs = elapsedMs;
    if (warning === 'domainLord') this.banner.show(`界域主宰将在 ${DOMAIN_LORD.warnBeforeMs / 1000} 秒后降临`);
    if (warning === 'reckoning') this.banner.show(`天道清算将在 ${RECKONING.warnBeforeMs / 1000} 秒后降临`);
    // 敌人池满时不标记已生成，下一帧重试
    if (!tribulationActive && domainLordDue(elapsedMs, this.lordSpawned) && this.spawnLord(player)) {
      this.lordSpawned = true;
      this.banner.show('界域主宰降临！击杀即可通关');
    }
    return runOutcome(elapsedMs, this.lordKilled);
  }

  /** 场景在每次击杀时同步调用 */
  onEnemyKilled(def: EnemyDef): void {
    if (def.id === LORD_DEF.id) this.lordKilled = true;
  }

  private spawnLord(player: Readonly<Vec2>): boolean {
    const angle = this.rng() * Math.PI * 2;
    const r = LORD_DEF.radius;
    const x = clamp(player.x + Math.cos(angle) * DOMAIN_LORD.spawnDistance, r, WORLD_WIDTH - r);
    const y = clamp(player.y + Math.sin(angle) * DOMAIN_LORD.spawnDistance, r, WORLD_HEIGHT - r);
    // 界域主宰气血固定，不乘随时间增长的倍率
    return this.enemies.spawn(LORD_DEF, x, y, 1);
  }
}
