import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ARTIFACT_MAX_LEVEL, ARTIFACTS, STARTING_ARTIFACT_ID } from '../data/artifacts';
import type { ArtifactDef } from '../data/artifacts/types';
import { CULTIVATION_CURVE } from '../data/cultivation';
import { ENEMY_DEMON_DISCIPLE, SPAWN_CURVE } from '../data/enemies';
import { EVOLUTIONS } from '../data/evolutions';
import { FALLBACK_HEAL, PLAYER_BASE, STAT_CAPS } from '../data/player';
import { STATUS_PARAMS } from '../data/statuses';
import { TECHNIQUE_MAX_LEVEL, TECHNIQUES } from '../data/techniques';
import { ArtifactSystem } from '../game/ArtifactSystem';
import { Combat } from '../game/Combat';
import { EnemyManager, type Enemy } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { Hud } from '../game/Hud';
import { InsightPanel } from '../game/InsightPanel';
import { LoadoutBar } from '../game/LoadoutBar';
import { OrbManager } from '../game/OrbManager';
import { ProjectileManager } from '../game/ProjectileManager';
import { TEX } from '../game/textures';
import { addXp, progressRatio, type CultivationState } from '../systems/cultivation';
import { applyChoice, describeChoice, rollChoices, type ChoiceCatalog, type InsightChoice } from '../systems/insightChoices';
import { createLoadout, type Loadout } from '../systems/loadout';
import { computeStats, type PlayerStats } from '../systems/playerStats';
import { getSlotCount } from '../systems/realm';
import { createRng, type Rng } from '../systems/rng';
import { enemyHpMultiplier, spawnBatchSize, spawnIntervalMs, spawnPosition } from '../systems/spawn';
import { clamp } from '../systems/vec';

type Mode = 'play' | 'insight' | 'dead';

/** 单帧最大时间步长（毫秒），防止切后台回来后瞬移 */
const MAX_DELTA_MS = 50;

const CATALOG: ChoiceCatalog = {
  artifacts: ARTIFACTS,
  techniques: TECHNIQUES,
  evolutions: EVOLUTIONS,
  artifactMaxLevel: ARTIFACT_MAX_LEVEL,
  techniqueMaxLevel: TECHNIQUE_MAX_LEVEL,
};

const ARTIFACT_NAMES: Record<string, string> = Object.fromEntries(
  Object.values(ARTIFACTS).map((a) => [a.id, a.name]),
);
const TECHNIQUE_NAMES: Record<string, string> = Object.fromEntries(
  Object.values(TECHNIQUES).map((t) => [t.id, t.name]),
);

// 局内主场景
export class GameScene extends Phaser.Scene {
  private rng!: Rng;
  private player!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.TileSprite;
  private joystick!: FloatingJoystick;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private enemies!: EnemyManager;
  private projectiles!: ProjectileManager;
  private orbs!: OrbManager;
  private artifacts!: ArtifactSystem;
  private combat!: Combat;
  private hud!: Hud;
  private loadoutBar!: LoadoutBar;
  private insightPanel!: InsightPanel;

  private mode: Mode = 'play';
  private loadout!: Loadout;
  private stats!: PlayerStats;
  private cultivation: CultivationState = { level: 1, xp: 0 };
  private hp = 0;
  private elapsedMs = 0;
  private kills = 0;
  private spawnTimerMs = 0;
  private invulnerableUntil = 0;
  private pendingInsights = 0;
  private readonly nearby: Enemy[] = [];

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.rng = createRng(Date.now());
    this.mode = 'play';
    this.cultivation = { level: 1, xp: 0 };
    this.elapsedMs = 0;
    this.kills = 0;
    this.spawnTimerMs = 0;
    this.invulnerableUntil = 0;
    this.pendingInsights = 0;
    // M2 固定按炼气境界的槽位；接入局外境界后改为读取存档
    const slots = getSlotCount('lianqi');
    this.loadout = createLoadout(slots.artifacts, slots.techniques, STARTING_ARTIFACT_ID);
    this.refreshStats();
    this.hp = this.stats.maxHp;

    // 地面只铺一屏大小并跟随镜头滚动纹理，避免超出 WebGL 最大纹理尺寸
    this.ground = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, TEX.ground).setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    this.player = this.add.image(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, TEX.player).setDepth(30);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT).startFollow(this.player, true);

    this.enemies = new EnemyManager(this, ENEMY_DEMON_DISCIPLE, LIMITS.maxEnemies, LIMITS.spatialGridCellSize);
    this.projectiles = new ProjectileManager(this, LIMITS.maxProjectiles);
    this.orbs = new OrbManager(this, LIMITS.maxSpiritOrbs);
    this.combat = new Combat(this, this.enemies, this.projectiles, this.rng, () => this.player, () => this.stats, (x, y) =>
      this.onEnemyKilled(x, y),
    );
    this.artifacts = new ArtifactSystem(this, ARTIFACTS);
    this.artifacts.sync(this.loadout);
    this.hud = new Hud(this);
    this.insightPanel = new InsightPanel(this);
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.keys = this.input.keyboard!.addKeys('up,down,left,right,w,a,s,d') as typeof this.keys;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.artifacts.destroy());
    this.loadoutBar = new LoadoutBar(this);
    this.loadoutBar.update(this.loadout, ARTIFACT_NAMES, TECHNIQUE_NAMES);
  }

  update(_time: number, delta: number): void {
    if (this.mode !== 'play') return;
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    const dt = dtMs / 1000;
    this.elapsedMs += dtMs;

    this.movePlayer(dt);
    this.updateSpawning(dtMs);
    this.enemies.update(dtMs, this.player, STATUS_PARAMS, (x, y) => this.onEnemyKilled(x, y));
    this.updateContact(dt);
    this.artifacts.update(dtMs, this.combat);
    this.projectiles.update(dt, this.combat);
    this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regenPerSec * dt);
    const xp = this.orbs.update(dt, this.player.x, this.player.y, this.stats.pickupRadius, PLAYER_BASE.radius + 8);
    if (xp > 0) this.gainXp(xp * this.stats.xpGainMul);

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
  debugState(): {
    x: number;
    y: number;
    hp: number;
    level: number;
    enemies: number;
    kills: number;
    mode: Mode;
    picks: number;
    loadout: Loadout;
  } {
    const picks =
      this.loadout.artifacts.reduce((a, i) => a + i.level, 0) + this.loadout.techniques.reduce((a, i) => a + i.level, 0) - 1;
    return {
      x: this.player.x,
      y: this.player.y,
      hp: this.hp,
      level: this.cultivation.level,
      enemies: this.enemies.count,
      kills: this.kills,
      mode: this.mode,
      picks,
      loadout: this.loadout,
    };
  }

  /** 供冒烟测试直接注入灵气，验证升级与顿悟流程 */
  debugGrantXp(amount: number): void {
    this.gainXp(amount);
  }

  /** 冒烟测试临时装备法宝；绕过槽位限制，定义仅在当前场景有效。 */
  debugEquip(def: ArtifactDef): void {
    this.artifacts.registerDebug(def);
    this.loadout = { ...this.loadout, artifacts: [...this.loadout.artifacts, { id: def.id, level: 1 }] };
    this.artifacts.sync(this.loadout);
  }

  private refreshStats(): void {
    this.stats = computeStats(PLAYER_BASE, this.loadout, TECHNIQUES, STAT_CAPS);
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

  /** 身体接触：敌人对主角造成伤害；体修功法的接触伤害反过来伤敌 */
  private updateContact(dt: number): void {
    const range = PLAYER_BASE.radius + ENEMY_DEMON_DISCIPLE.radius;
    this.enemies.grid.queryRadius(this.player.x, this.player.y, range, this.nearby);
    let touched = false;
    for (const e of this.nearby) {
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      if (dx * dx + dy * dy > range * range) continue;
      touched = true;
      if (this.stats.contactDps > 0) {
        const x = e.x;
        const y = e.y;
        if (this.enemies.damage(e, this.stats.contactDps * this.stats.damageMul * dt, false)) this.onEnemyKilled(x, y);
      }
    }
    if (!touched || this.time.now < this.invulnerableUntil) return;
    this.hp -= ENEMY_DEMON_DISCIPLE.contactDamage * this.stats.damageTakenMul;
    this.invulnerableUntil = this.time.now + PLAYER_BASE.invulnerableMs;
    this.player.setTint(0xff6666);
    this.time.delayedCall(PLAYER_BASE.invulnerableMs, () => this.player.clearTint());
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
    const choices = rollChoices(this.loadout, CATALOG, this.rng, 3);
    const cards = choices.map((c) => describeChoice(c, this.loadout, CATALOG, FALLBACK_HEAL));
    const level = this.cultivation.level - this.pendingInsights + 1;
    this.insightPanel.open(level, cards, (index) => this.pickInsight(choices[index]));
  }

  private pickInsight(choice: InsightChoice): void {
    this.pendingInsights -= 1;
    if (choice.type === 'heal') {
      this.hp = Math.min(this.stats.maxHp, this.hp + FALLBACK_HEAL);
    } else {
      const oldMax = this.stats.maxHp;
      this.loadout = applyChoice(this.loadout, choice, CATALOG);
      this.refreshStats();
      this.artifacts.sync(this.loadout);
      this.loadoutBar.update(this.loadout, ARTIFACT_NAMES, TECHNIQUE_NAMES);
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
