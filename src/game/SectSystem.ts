import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ALL_ENEMIES, SPAWN_CURVE, type EnemyDef } from '../data/enemies';
import { PLAYER_BASE } from '../data/player';
import { SECTS, SECTS_PER_RUN, SECT_SLOTS, type SectDef } from '../data/sects';
import { inCircle } from '../systems/geometry';
import { createMasterState, stepMaster, type MasterCast, type MasterState } from '../systems/masterSkills';
import type { PlayerStatsV4 } from '../systems/stats';
import type { Rng } from '../systems/rng';
import { breachProgress, createSectState, onMasterKilled, pickSectSlots, stepSect, type SectState } from '../systems/sect';
import { enemyHpMultiplier } from '../systems/spawn';
import type { Vec2 } from '../systems/vec';
import type { Banner } from './Banner';
import type { Enemy, EnemyManager } from './EnemyManager';

export interface SectHost {
  getPlayer(): Readonly<Vec2>;
  getStats(): Readonly<PlayerStatsV4>;
  isAlive(): boolean;
  takeDamage(amount: number): void;
  onSectCleared(sect: SectDef): void;
  banner: Pick<Banner, 'show'>;
}
interface SectEntry {
  def: SectDef;
  state: SectState;
  graphic: Phaser.GameObjects.Graphics;
  master: Enemy | null;
  masterState: MasterState;
  pendingMaster: boolean;
}
interface Telegraph {
  graphic: Phaser.GameObjects.Graphics;
  cast: MasterCast | null;
  dueAt: number;
}
export interface SectView extends Vec2 {
  id: string;
  phase: SectState['phase'];
  progress: number;
}

/** 宗门战画面适配器；游戏时间由场景推进，选择面板暂停时不要调用 update。 */
export class SectSystem {
  private readonly entries: SectEntry[] = [];
  private readonly telegraphs: Telegraph[] = [];
  private started = false;
  private nowMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly enemies: EnemyManager,
    private readonly rng: Rng,
    private readonly host: SectHost,
  ) {
    for (let i = 0; i < LIMITS.maxSectTelegraphs; i++) {
      const graphic = scene.add.graphics().setDepth(1500).setVisible(false).setActive(false)
        .setName(`sect-telegraph-${i}`);
      this.telegraphs.push({ graphic, cast: null, dueAt: 0 });
    }
  }

  /** 每个实例只启动一次；宗门图形最多 SECTS_PER_RUN 个且不超过候选位置数。 */
  start(elapsedMs: number): void {
    if (this.started) return;
    this.started = true;
    this.nowMs = elapsedMs;
    const slots = pickSectSlots(SECT_SLOTS, Math.min(SECTS_PER_RUN, SECTS.length), this.rng);
    slots.forEach((slot, i) => {
      const def = SECTS[i];
      const state = createSectState(def, slot.xRatio * WORLD_WIDTH, slot.yRatio * WORLD_HEIGHT);
      const graphic = this.scene.add.graphics().setDepth(5).setPosition(state.x, state.y).setName(`sect-${def.id}`);
      const entry: SectEntry = { def, state, graphic, master: null, masterState: createMasterState(), pendingMaster: false };
      this.entries.push(entry);
      this.drawSect(entry);
    });
  }

  get state(): SectView[] {
    return this.entries.map(({ def, state }) => ({
      id: def.id, phase: state.phase, progress: breachProgress(state, def), x: state.x, y: state.y,
    }));
  }

  update(dtMs: number, elapsedMs: number): void {
    this.nowMs = elapsedMs;
    if (!this.host.isAlive()) { this.clearTelegraphs(); return; }
    this.tickTelegraphs();
    if (!this.host.isAlive()) return;
    const player = this.host.getPlayer();
    for (const entry of this.entries) {
      const result = stepSect(entry.state, entry.def, dtMs, player.x, player.y);
      entry.state = result.state;
      for (const event of result.events) {
        switch (event.type) {
          case 'breachStart': this.host.banner.show(`开始破阵：${entry.def.name}`); break;
          case 'breachDone': this.host.banner.show('护山大阵已破，掌门现身'); break;
          case 'spawnGuardians': this.spawnGuardians(entry, event.count); break;
          case 'spawnMaster': entry.pendingMaster = true; break;
        }
      }
      const justSpawned = this.spawnMaster(entry);
      // 生成当帧不扣冷却，第一次施法从实际现身时起等满 3000ms。
      if (!justSpawned && entry.state.phase === 'master' && entry.master
        && this.enemies.isAlive(entry.master) && entry.master.def.id === entry.def.masterId) {
        const cast = stepMaster(entry.masterState, dtMs, entry.master, player, this.rng);
        entry.masterState = cast.state;
        for (const warning of cast.casts) this.warn(warning);
      }
      this.drawSect(entry);
    }
  }

  /** 必须由场景在 EnemyManager.damage 回收敌人之后、生成其他敌人之前同步调用。 */
  onEnemyKilled(def: EnemyDef, x: number, y: number): void {
    for (const entry of this.entries) {
      const master = entry.master;
      if (!master || def.id !== entry.def.masterId || master.def.id !== def.id
        || this.enemies.isAlive(master) || master.x !== x || master.y !== y) continue;
      const result = onMasterKilled(entry.state);
      entry.state = result.state;
      entry.master = null;
      if (result.events.some(event => event.type === 'cleared')) {
        this.drawSect(entry);
        this.host.onSectCleared(entry.def);
      }
    }
  }

  destroy(): void {
    for (const entry of this.entries) entry.graphic.destroy();
    for (const telegraph of this.telegraphs) telegraph.graphic.destroy();
    this.entries.length = 0;
    this.telegraphs.length = 0;
  }

  private spawnGuardians(entry: SectEntry, count: number): void {
    const def = ALL_ENEMIES.find(enemy => enemy.id === entry.def.guardianId);
    if (!def) return;
    const hpMul = enemyHpMultiplier(this.nowMs, SPAWN_CURVE);
    for (let i = 0; i < count; i++) {
      const angle = this.rng() * Math.PI * 2;
      const x = entry.state.x + Math.cos(angle) * entry.def.guardianSpawnRadius;
      const y = entry.state.y + Math.sin(angle) * entry.def.guardianSpawnRadius;
      if (!this.enemies.spawn(def, x, y, hpMul)) break;
    }
  }

  /** 掌门不能因敌人池满而丢失；保留一次待生成状态，空位出现后重试。 */
  private spawnMaster(entry: SectEntry): boolean {
    if (!entry.pendingMaster) return false;
    const def = ALL_ENEMIES.find(enemy => enemy.id === entry.def.masterId);
    if (!def || !this.enemies.spawn(def, entry.state.x, entry.state.y, 1)) return false;
    entry.master = this.enemies.active[this.enemies.active.length - 1];
    entry.masterState = createMasterState();
    entry.pendingMaster = false;
    return true;
  }

  private warn(cast: MasterCast): void {
    const free = this.telegraphs.find(entry => entry.cast === null);
    if (!free) return;
    free.cast = cast;
    free.dueAt = this.nowMs + cast.telegraphMs;
    free.graphic.clear().setPosition(cast.x, cast.y).setVisible(true).setActive(true)
      .fillStyle(0xff2222, 0.25).fillCircle(0, 0, cast.radius)
      .lineStyle(3, 0xff4444, 0.9).strokeCircle(0, 0, cast.radius);
  }

  private tickTelegraphs(): void {
    for (const entry of this.telegraphs) {
      const cast = entry.cast;
      if (!cast || this.nowMs < entry.dueAt) continue;
      const player = this.host.getPlayer();
      if (this.host.isAlive() && inCircle(cast.x, cast.y, cast.radius, player.x, player.y, PLAYER_BASE.radius)) {
        this.host.takeDamage(cast.damage * (1 - this.host.getStats().damageReduction));
      }
      entry.cast = null;
      entry.graphic.setVisible(false).setActive(false);
    }
    if (!this.host.isAlive()) this.clearTelegraphs();
  }

  private clearTelegraphs(): void {
    for (const entry of this.telegraphs) {
      entry.cast = null;
      entry.graphic.setVisible(false).setActive(false);
    }
  }

  private drawSect(entry: SectEntry): void {
    const color = entry.state.phase === 'cleared' ? 0x888888 : 0x4a90d9;
    const radius = entry.def.breachRadius;
    entry.graphic.clear().fillStyle(color, 0.12).fillCircle(0, 0, radius)
      .lineStyle(3, color, 0.5).strokeCircle(0, 0, radius);
    const progress = breachProgress(entry.state, entry.def);
    if (progress > 0) entry.graphic.lineStyle(6, color, 1).beginPath()
      .arc(0, 0, radius, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2, false).strokePath();
  }
}
