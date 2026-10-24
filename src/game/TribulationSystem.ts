import type Phaser from 'phaser';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ENEMY_HEART_DEMON, SPAWN_CURVE } from '../data/enemies';
import { PLAYER_BASE } from '../data/player';
import { INNATE_BLESSINGS, TRIBULATION, type InnateBlessing } from '../data/tribulation';
import { inCircle } from '../systems/geometry';
import type { OwnedItem } from '../systems/loadout';
import type { PlayerStats } from '../systems/playerStats';
import type { Rng } from '../systems/rng';
import { enemyHpMultiplier, spawnPosition } from '../systems/spawn';
import { rollBlessings, strikesForWave, tribulationAt } from '../systems/tribulation';
import { clamp, type Vec2 } from '../systems/vec';
import type { Banner } from './Banner';
import type { EnemyManager } from './EnemyManager';
import type { Hud } from './Hud';
import type { InsightPanel } from './InsightPanel';

interface Host {
  getPlayer(): Readonly<Vec2>;
  getStats(): Readonly<PlayerStats>;
  isAlive(): boolean;
  takeDamage(amount: number): void;
  setChoosing(value: boolean): void;
  onBlessing(blessing: InnateBlessing): void;
  banner: Banner;
  hud: Hud;
  panel: InsightPanel;
}

interface Telegraph {
  graphic: Phaser.GameObjects.Graphics;
  phase: 'idle' | 'warning' | 'strike';
  x: number;
  y: number;
  dueAt: number;
}

/** 游戏时间驱动的心魔劫；固定预警池，暂停选择期间不会推进。 */
export class TribulationSystem {
  private readonly telegraphs: Telegraph[] = [];
  private readonly ownedItems: OwnedItem[] = [];
  private readonly completed = new Set<number>();
  private current: { index: number; remainingMs: number } | null = null;
  private offsetMs = 0;
  private nextLightningAt = 0;
  private pendingDemons = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly enemies: EnemyManager,
    private readonly rng: Rng,
    private readonly host: Host,
  ) {
    for (let i = 0; i < LIMITS.maxTelegraphs; i++) {
      const graphic = scene.add.graphics().setDepth(1500).setVisible(false).setActive(false)
        .setName(`tribulation-telegraph-${i}`);
      this.telegraphs.push({ graphic, phase: 'idle', x: 0, y: 0, dueAt: 0 });
    }
  }

  get owned(): readonly OwnedItem[] { return this.ownedItems; }

  /** 已撑过的心魔劫次数（结算用） */
  get passed(): number { return this.completed.size; }

  get state(): { index: number; remainingMs: number } | null {
    return this.current ? { ...this.current } : null;
  }

  update(elapsedMs: number): void {
    const now = elapsedMs + this.offsetMs;
    const window = tribulationAt(now, TRIBULATION.startsAtMs, TRIBULATION.durationMs);
    if (this.current && window?.index !== this.current.index) this.finish();
    if (!this.host.isAlive()) {
      this.clearTelegraphs();
      this.host.hud.updateTribulation(null);
      return;
    }
    if (window && !this.completed.has(window.index)) {
      if (!this.current) this.start(window.index, now);
      this.current = window;
      this.spawnDemons(now);
      this.tickTelegraphs(now);
      if (now >= this.nextLightningAt) {
        this.warn(now, window.index);
        // 跳帧时跳过错过的轮次，不在一帧补出整场落雷。
        this.nextLightningAt = now + TRIBULATION.lightning.intervalMs;
      }
    }
    this.host.hud.updateTribulation(this.current?.remainingMs ?? null);
  }

  /** 调试仅移动本系统的时钟；不会提前推进普通刷怪和角色修为。 */
  debugStart(index: number, elapsedMs: number): void {
    const start = TRIBULATION.startsAtMs[index];
    if (start === undefined) throw new RangeError('无此心魔劫');
    this.clearTelegraphs();
    this.current = null;
    this.completed.delete(index);
    this.offsetMs = start - elapsedMs;
    this.update(elapsedMs);
  }

  destroy(): void {
    for (const entry of this.telegraphs) entry.graphic.destroy();
  }

  private start(index: number, now: number): void {
    this.pendingDemons = TRIBULATION.heartDemons.base + index * TRIBULATION.heartDemons.perWave;
    this.nextLightningAt = now;
    this.host.banner.show('心魔劫降临！撑过 30 秒');
  }

  private spawnDemons(now: number): void {
    while (this.pendingDemons > 0) {
      const p = spawnPosition(this.host.getPlayer(), this.rng, SPAWN_CURVE, WORLD_WIDTH, WORLD_HEIGHT);
      if (!this.enemies.spawn(ENEMY_HEART_DEMON, p.x, p.y, enemyHpMultiplier(now, SPAWN_CURVE))) break;
      this.pendingDemons--;
    }
  }

  private warn(now: number, index: number): void {
    const config = TRIBULATION.lightning;
    const player = this.host.getPlayer();
    let remaining = strikesForWave(index, config);
    for (const entry of this.telegraphs) {
      if (entry.phase !== 'idle') continue;
      const angle = this.rng() * Math.PI * 2;
      const distance = Math.sqrt(this.rng()) * config.spawnRadius;
      entry.x = clamp(player.x + Math.cos(angle) * distance, 0, WORLD_WIDTH);
      entry.y = clamp(player.y + Math.sin(angle) * distance, 0, WORLD_HEIGHT);
      entry.phase = 'warning';
      entry.dueAt = now + config.telegraphMs;
      entry.graphic.clear().setPosition(entry.x, entry.y).setVisible(true).setActive(true)
        .fillStyle(0xff2222, 0.25).fillCircle(0, 0, config.radius)
        .lineStyle(3, 0xff4444, 0.9).strokeCircle(0, 0, config.radius);
      if (--remaining === 0) break;
    }
  }

  private tickTelegraphs(now: number): void {
    const config = TRIBULATION.lightning;
    for (const entry of this.telegraphs) {
      if (entry.phase === 'idle' || now < entry.dueAt) continue;
      if (entry.phase === 'strike') {
        entry.phase = 'idle';
        entry.graphic.setVisible(false).setActive(false);
        continue;
      }
      const player = this.host.getPlayer();
      if (this.host.isAlive() && inCircle(entry.x, entry.y, config.radius, player.x, player.y, PLAYER_BASE.radius)) {
        this.host.takeDamage(config.damage * this.host.getStats().damageTakenMul);
      }
      entry.phase = 'strike';
      entry.dueAt = now + 150;
      entry.graphic.clear().fillStyle(0xffee88, 0.45).fillCircle(0, 0, config.radius)
        .lineStyle(6, 0xffffcc, 1).beginPath().moveTo(12, -160).lineTo(-20, -60)
        .lineTo(15, -65).lineTo(-10, 0).strokePath();
    }
  }

  private finish(): void {
    if (!this.current) return;
    this.completed.add(this.current.index);
    this.current = null;
    this.pendingDemons = 0;
    this.clearTelegraphs();
    if (!this.host.isAlive()) return;
    const choices = rollBlessings(INNATE_BLESSINGS, this.ownedItems.map((item) => item.id), this.rng, 3);
    if (choices.length === 0) return;
    this.host.setChoosing(true);
    this.host.panel.open(0, choices.map((b) => ({ title: b.name, desc: b.desc, badge: '先天词条' })), (index) => {
      const blessing = choices[index];
      this.ownedItems.push({ id: blessing.id, level: 1 });
      this.host.onBlessing(blessing);
      this.host.setChoosing(false);
    }, { title: '先天词条' });
  }

  private clearTelegraphs(): void {
    for (const entry of this.telegraphs) {
      entry.phase = 'idle';
      entry.graphic.setVisible(false).setActive(false);
    }
  }
}
