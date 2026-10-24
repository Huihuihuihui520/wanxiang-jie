import { WORLD_WIDTH } from '../config/world';
import type { ArtifactDef } from '../data/artifacts/types';
import { ENEMY_ELITE, SPAWN_CURVE, type EnemyDef } from '../data/enemies';
import type { TechniqueDef } from '../data/techniques/types';
import type { CultivationState } from '../systems/cultivation';
import type { Loadout } from '../systems/loadout';
import type { PlayerStats } from '../systems/playerStats';
import { enemyHpMultiplier } from '../systems/spawn';
import type { CombatEvent } from '../systems/triggers';
import { clamp, type Vec2 } from '../systems/vec';
import type { ArtifactSystem } from './ArtifactSystem';
import type { ChestManager } from './ChestManager';
import type { EnemyManager } from './EnemyManager';
import type { InsightFlow } from './InsightFlow';
import type { RunEnd } from './RunEnd';
import type { SectSystem, SectView } from './SectSystem';
import type { TribulationSystem } from './TribulationSystem';

/** ended：斩灭界域主宰或天道清算后结束 */
export type Mode = 'play' | 'insight' | 'dead' | 'ended';

export interface DebugState {
  x: number;
  y: number;
  hp: number;
  level: number;
  enemies: number;
  chests: number;
  kills: number;
  mode: Mode;
  picks: number;
  rerolls: number;
  loadout: Loadout;
  tribulation: { index: number; remainingMs: number } | null;
  sects: SectView[];
  sectsCleared: number;
  runEnd: { lordSpawned: boolean; lordKilled: boolean };
}

/** 调试入口需要读写的场景成员 */
interface Host {
  readonly player: Readonly<Vec2>;
  readonly enemies: EnemyManager;
  readonly chests: ChestManager;
  readonly artifacts: ArtifactSystem;
  readonly flow: InsightFlow;
  readonly tribulation?: TribulationSystem;
  readonly sects: SectSystem;
  readonly runEnd: RunEnd;
  readonly sectsCleared: number;
  readonly techniqueDefs: Record<string, TechniqueDef>;
  readonly cultivation: CultivationState;
  readonly elapsedMs: number;
  readonly kills: number;
  readonly mode: Mode;
  loadout: Loadout;
  hp: number;
  readonly stats: Readonly<PlayerStats>;
  applyLoadout(): void;
  onEnemyKilled(x: number, y: number, def: EnemyDef, event: CombatEvent | null): void;
}

/** 供 e2e 冒烟测试调用的调试入口；GameScene 保留同名转发方法。 */
export class GameDebug {
  constructor(private readonly s: Host) {}

  state(): DebugState {
    const { s } = this;
    const picks = s.loadout.artifacts.reduce((a, i) => a + i.level, 0) + s.loadout.techniques.reduce((a, i) => a + i.level, 0) - 1;
    return {
      x: s.player.x,
      y: s.player.y,
      hp: s.hp,
      level: s.cultivation.level,
      enemies: s.enemies.count,
      chests: s.chests.count,
      kills: s.kills,
      mode: s.mode,
      picks,
      rerolls: s.flow.rerollsLeft,
      loadout: s.loadout,
      tribulation: s.tribulation?.state ?? null,
      sects: s.sects.state,
      sectsCleared: s.sectsCleared,
      runEnd: s.runEnd.state,
    };
  }

  /** 临时装备法宝；绕过槽位限制，定义仅在当前场景有效。 */
  equip(def: ArtifactDef): void {
    const { s } = this;
    s.artifacts.registerDebug(def);
    s.loadout = { ...s.loadout, artifacts: [...s.loadout.artifacts, { id: def.id, level: 1 }] };
    s.artifacts.sync(s.loadout);
  }

  /** 临时装备功法（含触发器）；绕过槽位限制，定义仅在当前场景有效。 */
  learn(def: TechniqueDef, level: number): void {
    const { s } = this;
    s.techniqueDefs[def.id] = def;
    s.loadout = { ...s.loadout, techniques: [...s.loadout.techniques, { id: def.id, level }] };
    s.applyLoadout();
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
      if (s.enemies.damage(enemy, enemy.hp)) s.onEnemyKilled(x, y, def, null);
    }
    // 不在法宝结算途中，可以立即发放排队的奖励（场景暂停时也生效）
    s.flow.flushRewards();
  }

  openChests(): void {
    const opened = this.s.chests.openAll();
    for (let i = 0; i < opened; i++) this.s.flow.openChest();
  }

  /** 测试进化路线与吸血；定义仍从正式表读取，不直接授予进化结果。 */
  setLoadout(loadout: Loadout, hp: number): void {
    const { s } = this;
    s.loadout = loadout;
    s.applyLoadout();
    s.hp = Math.max(0, Math.min(s.stats.maxHp, hp));
  }
}
