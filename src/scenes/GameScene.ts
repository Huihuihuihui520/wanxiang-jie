import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { QINGGANG_SWORD, SWORD_SPREAD_RAD } from '../data/artifacts';
import { CULTIVATION_CURVE } from '../data/cultivation';
import { ENEMY_DEMON_DISCIPLE, SPAWN_CURVE } from '../data/enemies';
import { FALLBACK_INSIGHT, INSIGHT_OPTIONS, MAX_COOLDOWN_REDUCTION, type InsightOption } from '../data/insights';
import { PLAYER_BASE } from '../data/player';
import { EnemyManager, type Enemy } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { Hud } from '../game/Hud';
import { InsightPanel } from '../game/InsightPanel';
import { OrbManager } from '../game/OrbManager';
import { SwordManager } from '../game/SwordManager';
import { TEX } from '../game/textures';
import { addXp, progressRatio, type CultivationState } from '../systems/cultivation';
import { applyInsightStack, rollInsightChoices } from '../systems/insight';
import { computeStats, type PlayerStats } from '../systems/playerStats';
import { createRng, type Rng } from '../systems/rng';
import { enemyHpMultiplier, spawnBatchSize, spawnIntervalMs, spawnPosition } from '../systems/spawn';
import { findNearest, spreadAngles } from '../systems/targeting';
import { clamp } from '../systems/vec';

type Mode = 'play' | 'insight' | 'dead';

/** 单帧最大时间步长（毫秒），防止切后台回来后瞬移 */
const MAX_DELTA_MS = 50;
/** 没有目标时，飞剑重新索敌的间隔（毫秒） */
const RETARGET_MS = 100;

// 局内主场景（M1：移动、自动攻击、灵气珠、周天升级、顿悟三选一）
export class GameScene extends Phaser.Scene {
  private rng!: Rng;
  private player!: Phaser.GameObjects.Image;
  private joystick!: FloatingJoystick;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private enemies!: EnemyManager;
  private swords!: SwordManager;
  private orbs!: OrbManager;
  private hud!: Hud;
  private insightPanel!: InsightPanel;
  private ground!: Phaser.GameObjects.TileSprite;

  private mode: Mode = 'play';
  private stacks: Record<string, number> = {};
  private stats!: PlayerStats;
  private cultivation: CultivationState = { level: 1, xp: 0 };
  private hp = 0;
  private elapsedMs = 0;
  private kills = 0;
  private spawnTimerMs = 0;
  private swordTimerMs = 0;
  private invulnerableUntil = 0;
  private pendingInsights = 0;
  private readonly nearby: Enemy[] = [];

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.rng = createRng(Date.now());
    this.mode = 'play';
    this.stacks = {};
    this.cultivation = { level: 1, xp: 0 };
    this.elapsedMs = 0;
    this.kills = 0;
    this.spawnTimerMs = 0;
    this.swordTimerMs = 0;
    this.invulnerableUntil = 0;
    this.pendingInsights = 0;
    this.refreshStats();
    this.hp = this.stats.maxHp;

    // 地面只铺一屏大小并跟随镜头滚动纹理，避免超出 WebGL 最大纹理尺寸
    this.ground = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, TEX.ground).setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    this.player = this.add.image(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, TEX.player).setDepth(30);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT).startFollow(this.player, true);

    this.enemies = new EnemyManager(this, ENEMY_DEMON_DISCIPLE, LIMITS.maxEnemies, LIMITS.spatialGridCellSize);
    this.swords = new SwordManager(this, LIMITS.maxProjectiles);
    this.orbs = new OrbManager(this, LIMITS.maxSpiritOrbs);
    this.hud = new Hud(this);
    this.insightPanel = new InsightPanel(this);
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.keys = this.input.keyboard!.addKeys('up,down,left,right,w,a,s,d') as typeof this.keys;
  }

  update(_time: number, delta: number): void {
    if (this.mode !== 'play') return;
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    const dt = dtMs / 1000;
    this.elapsedMs += dtMs;

    this.movePlayer(dt);
    this.updateSpawning(dtMs);
    this.enemies.update(dt, this.player);
    this.checkContactDamage();
    this.updateSword(dtMs);
    this.swords.update(dt, this.enemies, (x, y) => this.onEnemyKilled(x, y));
    const xp = this.orbs.update(dt, this.player.x, this.player.y, this.stats.pickupRadius, PLAYER_BASE.radius + 8);
    if (xp > 0) this.gainXp(xp);

    this.hud.update(
      this.hp,
      this.stats.maxHp,
      this.cultivation.level,
      progressRatio(this.cultivation, CULTIVATION_CURVE),
      this.elapsedMs,
      this.kills,
    );

    this.ground.setTilePosition(this.cameras.main.scrollX, this.cameras.main.scrollY);

    if (this.hp <= 0) this.die();
    else if (this.pendingInsights > 0) this.openInsight();
  }

  /** 供冒烟测试读取的运行状态 */
  debugState(): { x: number; y: number; hp: number; level: number; enemies: number; kills: number; mode: Mode; picks: number } {
    return {
      picks: Object.values(this.stacks).reduce((a, b) => a + b, 0),
      x: this.player.x,
      y: this.player.y,
      hp: this.hp,
      level: this.cultivation.level,
      enemies: this.enemies.count,
      kills: this.kills,
      mode: this.mode,
    };
  }

  /** 供冒烟测试直接注入灵气，验证升级与顿悟流程 */
  debugGrantXp(amount: number): void {
    this.gainXp(amount);
  }

  private refreshStats(): void {
    this.stats = computeStats(PLAYER_BASE, this.stacks, INSIGHT_OPTIONS, QINGGANG_SWORD.levels.length, MAX_COOLDOWN_REDUCTION);
  }

  private movePlayer(dt: number): void {
    let { x: vx, y: vy } = this.joystick.vector;
    if (!this.joystick.isActive) {
      const k = this.keys;
      vx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
      vy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
      const len = Math.hypot(vx, vy);
      if (len > 1) {
        vx /= len;
        vy /= len;
      }
    }
    const step = this.stats.moveSpeed * dt;
    const r = PLAYER_BASE.radius;
    this.player.x = clamp(this.player.x + vx * step, r, WORLD_WIDTH - r);
    this.player.y = clamp(this.player.y + vy * step, r, WORLD_HEIGHT - r);
  }

  private updateSpawning(dtMs: number): void {
    this.spawnTimerMs -= dtMs;
    if (this.spawnTimerMs > 0) return;
    this.spawnTimerMs += spawnIntervalMs(this.elapsedMs, SPAWN_CURVE);
    const batch = spawnBatchSize(this.elapsedMs, SPAWN_CURVE);
    const hpMul = enemyHpMultiplier(this.elapsedMs, SPAWN_CURVE);
    for (let i = 0; i < batch; i++) {
      const p = spawnPosition(this.player, this.rng, SPAWN_CURVE, WORLD_WIDTH, WORLD_HEIGHT);
      if (!this.enemies.spawn(p.x, p.y, hpMul)) break;
    }
  }

  private checkContactDamage(): void {
    if (this.time.now < this.invulnerableUntil) return;
    const range = PLAYER_BASE.radius + ENEMY_DEMON_DISCIPLE.radius;
    this.enemies.grid.queryRadius(this.player.x, this.player.y, range, this.nearby);
    for (const e of this.nearby) {
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      if (dx * dx + dy * dy > range * range) continue;
      this.hp -= ENEMY_DEMON_DISCIPLE.contactDamage;
      this.invulnerableUntil = this.time.now + PLAYER_BASE.invulnerableMs;
      this.player.setTint(0xff6666);
      this.time.delayedCall(PLAYER_BASE.invulnerableMs, () => this.player.clearTint());
      return;
    }
  }

  private updateSword(dtMs: number): void {
    this.swordTimerMs -= dtMs;
    if (this.swordTimerMs > 0) return;
    const level = QINGGANG_SWORD.levels[this.stats.swordLevel - 1];
    const px = this.player.x;
    const py = this.player.y;
    this.enemies.grid.queryRadius(px, py, level.range, this.nearby);
    const target = findNearest(px, py, this.nearby, level.range);
    if (!target) {
      this.swordTimerMs = RETARGET_MS;
      return;
    }
    const angle = Math.atan2(target.y - py, target.x - px);
    const damage = level.damage * this.stats.damageMul;
    for (const a of spreadAngles(angle, level.count, SWORD_SPREAD_RAD)) {
      this.swords.fire(px, py, a, level, damage);
    }
    this.swordTimerMs = level.cooldownMs * this.stats.cooldownMul;
  }

  private onEnemyKilled(x: number, y: number): void {
    this.kills += 1;
    this.orbs.drop(x, y, ENEMY_DEMON_DISCIPLE.xpValue);
  }

  private gainXp(amount: number): void {
    const result = addXp(this.cultivation, amount, CULTIVATION_CURVE);
    this.cultivation = result.state;
    this.pendingInsights += result.gained;
  }

  private openInsight(): void {
    this.mode = 'insight';
    this.joystick.setEnabled(false);
    const choices = rollInsightChoices(INSIGHT_OPTIONS, this.stacks, this.rng, 3, FALLBACK_INSIGHT);
    const level = this.cultivation.level - this.pendingInsights + 1;
    this.insightPanel.open(level, choices, this.stacks, (option) => this.pickInsight(option));
  }

  private pickInsight(option: InsightOption): void {
    this.pendingInsights -= 1;
    if (option.effect.kind === 'heal') {
      this.hp = Math.min(this.stats.maxHp, this.hp + option.effect.value);
    } else {
      const oldMax = this.stats.maxHp;
      this.stacks = applyInsightStack(this.stacks, option.id);
      this.refreshStats();
      // 气血上限提高时，当前气血同步增加
      this.hp += this.stats.maxHp - oldMax;
    }
    this.mode = 'play';
    this.joystick.setEnabled(true);
  }

  private die(): void {
    this.mode = 'dead';
    this.joystick.setEnabled(false);
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.7).setOrigin(0, 0).setScrollFactor(0).setDepth(3000);
    this.add
      .text(cx, cy - 60, '身死道消', { fontSize: '64px', color: '#d9534f', fontFamily: 'sans-serif' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(3001);
    this.add
      .text(cx, cy + 40, `第 ${this.cultivation.level} 周天 · 斩 ${this.kills}\n点击屏幕重来`, {
        fontSize: '32px',
        color: '#ffffff',
        fontFamily: 'sans-serif',
        align: 'center',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(3001);
    this.time.delayedCall(800, () => this.input.once('pointerup', () => this.scene.restart()));
  }
}
