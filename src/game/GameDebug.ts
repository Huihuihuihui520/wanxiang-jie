import { WORLD_WIDTH } from '../config/world';
import { ENEMY_ELITE, SPAWN_CURVE, type EnemyDef } from '../data/enemies';
import type { ObjectiveKind } from '../data/run';
import type { TechniqueDef } from '../data/types';
import type { Build } from '../systems/build';
import type { ProgressState } from '../systems/progression';
import { enemyHpMultiplier } from '../systems/spawn';
import type { PlayerStatsV4 } from '../systems/stats';
import { clamp, type Vec2 } from '../systems/vec';
import type { ChestManager } from './ChestManager';
import type { EnemyManager } from './EnemyManager';
import type { MapObjectiveSystem, ObjectiveView } from './MapObjectiveSystem';
import type { RunEnd } from './RunEnd';
import type { TribulationPhase } from '../systems/tribulation';
import type { RunFlow } from './RunFlow';
import type { TribulationSystem } from './TribulationSystem';
import type { TechniqueSystem } from './TechniqueSystem';

/** ended：斩灭界域主宰或天道清算后结束 */
export type Mode = 'play' | 'insight' | 'dead' | 'ended';

export interface DebugState {
  x: number;
  y: number;
  hp: number;
  shield: number;
  level: number;
  label: string;
  progress: ProgressState;
  enemies: number;
  chests: number;
  kills: number;
  mode: Mode;
  pending: number;
  rerolls: number;
  build: Build;
  /** 正在出手的攻击功法 */
  attacks: string[];
  runEnd: { lordSpawned: boolean; lordKilled: boolean };
  tribulation: TribulationPhase;
  pills: number;
  objectives: ObjectiveView[];
}

/** 调试入口需要读写的场景成员 */
interface Host {
  readonly player: Readonly<Vec2>;
  readonly enemies: EnemyManager;
  readonly chests: ChestManager;
  readonly techniques: TechniqueSystem;
  readonly flow: RunFlow;
  readonly runEnd: RunEnd;
  readonly tribulation: TribulationSystem;
  readonly pills: { left: number };
  readonly objectives: MapObjectiveSystem;
  readonly progress: ProgressState;
  readonly elapsedMs: number;
  readonly kills: number;
  readonly mode: Mode;
  readonly build: Build;
  readonly stats: Readonly<PlayerStatsV4>;
  hp: number;
  readonly shield: number;
  /** 本局使用的功法表（调试时可追加临时功法） */
  readonly techniqueDefs: Record<string, TechniqueDef>;
  progressText(): string;
  changeBuild(build: Build): void;
  onEnemyKilled(x: number, y: number, def: EnemyDef): void;
}

/** 供 e2e 调用的调试入口；GameScene 保留同名转发方法。 */
export class GameDebug {
  constructor(private readonly s: Host) {}

  state(): DebugState {
    const { s } = this;
    return {
      x: s.player.x, y: s.player.y, hp: s.hp, shield: s.shield, level: s.progress.level, label: s.progressText(), progress: s.progress,
      enemies: s.enemies.count, chests: s.chests.count, kills: s.kills, mode: s.mode,
      pending: s.flow.pending, rerolls: s.flow.rerollsLeft, build: s.build, attacks: s.techniques.ids, runEnd: s.runEnd.state,
      tribulation: s.tribulation.state.phase, pills: s.pills.left,
      objectives: s.objectives.state,
    };
  }

  /** 临时学会功法（绕过槽位与流派限制）；定义只在当前场景有效。 */
  learn(def: TechniqueDef, level: number): void {
    const { s } = this;
    s.techniqueDefs[def.id] = def;
    s.changeBuild({ ...s.build, techniques: [...s.build.techniques.filter((t) => t.id !== def.id), { id: def.id, level }] });
  }

  /** 直接替换构筑（测试路线与器灵）；气血按新上限截断 */
  setBuild(build: Build, hp: number): void {
    const { s } = this;
    s.changeBuild(build);
    s.hp = Math.max(0, Math.min(s.stats.maxHp, hp));
  }

  /** 在附近放置一只精英，便于验证掉落。 */
  spawnElite(): void {
    const { s } = this;
    const x = clamp(s.player.x + 160, ENEMY_ELITE.radius, WORLD_WIDTH - ENEMY_ELITE.radius);
    s.enemies.spawn(ENEMY_ELITE, x, s.player.y, enemyHpMultiplier(s.elapsedMs, SPAWN_CURVE));
  }

  killAll(): void {
    const { s } = this;
    for (const enemy of [...s.enemies.active]) {
      const { x, y, def } = enemy;
      if (s.enemies.damage(enemy, enemy.hp)) s.onEnemyKilled(x, y, def);
    }
    // 不在功法结算途中，可以立即发放排队的奖励（场景暂停时也生效）
    s.flow.flushRewards();
  }

  openChests(): void {
    const opened = this.s.chests.openAll();
    for (let i = 0; i < opened; i++) this.s.flow.openChest();
  }

  spawnObjective(kind: ObjectiveKind, x: number, y: number): boolean {
    return this.s.objectives.spawn(kind, { x, y });
  }
}
