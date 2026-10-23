import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ARTIFACT_MAX_LEVEL, ARTIFACTS, STARTING_ARTIFACT_ID } from '../data/artifacts';
import type { ArtifactDef } from '../data/artifacts/types';
import { CULTIVATION_CURVE } from '../data/cultivation';
import { ENEMY_DEMON_DISCIPLE, ENEMY_ELITE, SPAWN_CURVE, type EnemyDef } from '../data/enemies';
import { EVOLUTIONS } from '../data/evolutions';
import { FALLBACK_HEAL, PLAYER_BASE, STAT_CAPS } from '../data/player';
import { STATUS_PARAMS } from '../data/statuses';
import { TECHNIQUE_MAX_LEVEL, TECHNIQUES, type TechniqueDef } from '../data/techniques';
import { ArtifactSystem } from '../game/ArtifactSystem';
import { Banner } from '../game/Banner';
import { ChestManager } from '../game/ChestManager';
import { Combat } from '../game/Combat';
import { showDeathOverlay } from '../game/DeathOverlay';
import { EnemyManager, type Enemy } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { Hud } from '../game/Hud';
import { InsightPanel } from '../game/InsightPanel';
import { LoadoutBar } from '../game/LoadoutBar';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { Spawner } from '../game/Spawner';
import { ProjectileManager } from '../game/ProjectileManager';
import { TEX } from '../game/textures';
import { TriggerSystem } from '../game/TriggerSystem';
import { TribulationSystem } from '../game/TribulationSystem';
import { INNATE_BLESSINGS } from '../data/tribulation';
import { addXp, progressRatio, type CultivationState } from '../systems/cultivation';
import { chestReward } from '../systems/chest';
import { applyEvolution } from '../systems/evolution';
import { applyChoice, describeChoice, rollChoices, type ChoiceCatalog, type InsightChoice } from '../systems/insightChoices';
import { createLoadout, type Loadout } from '../systems/loadout';
import { computeStats, type PlayerStats } from '../systems/playerStats';
import { getSlotCount } from '../systems/realm';
import { createRng, type Rng } from '../systems/rng';
import { createStatusState } from '../systems/status';
import type { CombatEvent } from '../systems/triggers';
import { enemyHpMultiplier } from '../systems/spawn';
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
  private controls!: PlayerInput;
  private enemies!: EnemyManager;
  private projectiles!: ProjectileManager;
  private orbs!: OrbManager;
  private chests!: ChestManager;
  private banner!: Banner;
  private artifacts!: ArtifactSystem;
  private combat!: Combat;
  private triggers!: TriggerSystem;
  private tribulation?: TribulationSystem;
  /** 本局使用的功法表（调试时可追加临时功法） */
  private techniqueDefs: Record<string, TechniqueDef> = {};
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
  private spawner!: Spawner;
  private invulnerableUntil = 0;
  private pendingInsights = 0;
  private readonly nearby: Enemy[] = [];
  /** 非 Combat 来源（持续伤害、身体接触）的击杀事件 */
  private readonly plainKill: CombatEvent = {
    type: 'kill', tags: [], crit: false, targetStatus: createStatusState(), fromTrigger: false, x: 0, y: 0,
  };

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.rng = createRng(Date.now());
    this.mode = 'play';
    this.cultivation = { level: 1, xp: 0 };
    this.elapsedMs = 0;
    this.kills = 0;
    this.invulnerableUntil = 0;
    this.pendingInsights = 0;
    this.tribulation = undefined;
    this.techniqueDefs = { ...TECHNIQUES, ...Object.fromEntries(INNATE_BLESSINGS.map((b) => [b.id, b])) };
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
    this.spawner = new Spawner(this.enemies, this.rng);
    this.chests = new ChestManager(this, LIMITS.maxChests);
    this.banner = new Banner(this);
    this.combat = new Combat(this, this.enemies, this.projectiles, this.rng, {
      getPlayer: () => this.player,
      getStats: () => this.stats,
      healPlayer: (amount) => this.healPlayer(amount),
      onKill: (x, y, def, event) => this.onEnemyKilled(x, y, def, event),
      onHit: (event, target) => this.triggers.handle(event, target),
    });
    this.triggers = new TriggerSystem(this, () => this.combat);
    this.artifacts = new ArtifactSystem(this, ARTIFACTS);
    this.hud = new Hud(this);
    this.insightPanel = new InsightPanel(this);
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.controls = new PlayerInput(this, this.joystick);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.artifacts.destroy();
      this.triggers.destroy();
      this.chests.destroy();
      this.banner.destroy();
      this.tribulation?.destroy();
    });
    this.loadoutBar = new LoadoutBar(this);
    this.applyLoadout();
    this.tribulation = new TribulationSystem(this, this.enemies, this.rng, {
      getPlayer: () => this.player, getStats: () => this.stats, isAlive: () => this.hp > 0,
      takeDamage: (amount) => { this.hp = Math.max(0, this.hp - amount); },
      setChoosing: (value) => { this.mode = value ? 'insight' : 'play'; this.joystick.setEnabled(!value); },
      banner: this.banner, hud: this.hud, panel: this.insightPanel,
      onBlessing: (blessing) => {
        const oldMax = this.stats.maxHp;
        this.applyLoadout();
        this.healPlayer(this.stats.maxHp - oldMax);
        if (blessing.instant === 'collectAllOrbs') {
          this.gainXp(this.orbs.update(0, this.player.x, this.player.y, Infinity, Infinity) * this.stats.xpGainMul);
        }
      },
    });
  }

  update(_time: number, delta: number): void {
    if (this.mode !== 'play') return;
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    const dt = dtMs / 1000;
    this.elapsedMs += dtMs;
    this.tribulation?.update(this.elapsedMs);
    if (this.hp <= 0) { this.die(); return; }
    if (this.mode !== 'play') return;

    this.movePlayer(dt);
    this.updateSpawning(dtMs);
    this.enemies.update(dtMs, this.player, STATUS_PARAMS, (x, y, def) => this.onEnemyKilled(x, y, def, null));
    this.updateContact(dt);
    this.triggers.update(dtMs);
    this.artifacts.update(dtMs, this.combat);
    this.projectiles.update(dt, this.combat);
    this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regenPerSec * dt);
    const xp = this.orbs.update(dt, this.player.x, this.player.y, this.stats.pickupRadius, PLAYER_BASE.radius + 8);
    if (xp > 0) this.gainXp(xp * this.stats.xpGainMul);
    const opened = this.chests.update(this.player.x, this.player.y, PLAYER_BASE.radius);
    for (let i = 0; i < opened; i++) this.openChest();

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
    chests: number;
    kills: number;
    mode: Mode;
    picks: number;
    loadout: Loadout;
    tribulation: { index: number; remainingMs: number } | null;
  } {
    const picks =
      this.loadout.artifacts.reduce((a, i) => a + i.level, 0) + this.loadout.techniques.reduce((a, i) => a + i.level, 0) - 1;
    return {
      x: this.player.x,
      y: this.player.y,
      hp: this.hp,
      level: this.cultivation.level,
      enemies: this.enemies.count,
      chests: this.chests.count,
      kills: this.kills,
      mode: this.mode,
      picks,
      loadout: this.loadout,
      tribulation: this.tribulation?.state ?? null,
    };
  }

  /** 供冒烟测试直接注入灵气，验证升级与顿悟流程 */
  debugGrantXp(amount: number): void {
    this.gainXp(amount);
  }

  debugStartTribulation(index: number): void { this.tribulation?.debugStart(index, this.elapsedMs); }

  /** 冒烟测试临时装备法宝；绕过槽位限制，定义仅在当前场景有效。 */
  debugEquip(def: ArtifactDef): void {
    this.artifacts.registerDebug(def);
    this.loadout = { ...this.loadout, artifacts: [...this.loadout.artifacts, { id: def.id, level: 1 }] };
    this.artifacts.sync(this.loadout);
  }

  /** 冒烟测试临时装备功法（含触发器）；绕过槽位限制，定义仅在当前场景有效。 */
  debugLearn(def: TechniqueDef, level = 1): void {
    this.techniqueDefs[def.id] = def;
    this.loadout = { ...this.loadout, techniques: [...this.loadout.techniques, { id: def.id, level }] };
    this.applyLoadout();
  }

  /** 在附近放置一只精英，便于冒烟测试验证掉落。 */
  debugSpawnElite(): void {
    const x = clamp(this.player.x + 160, ENEMY_ELITE.radius, WORLD_WIDTH - ENEMY_ELITE.radius);
    this.enemies.spawn(ENEMY_ELITE, x, this.player.y, enemyHpMultiplier(this.elapsedMs, SPAWN_CURVE));
  }

  debugKillAll(): void {
    for (const enemy of [...this.enemies.active]) {
      const { x, y, def } = enemy;
      if (this.enemies.damage(enemy, enemy.hp)) this.onEnemyKilled(x, y, def, null);
    }
  }

  debugOpenChests(): void {
    const opened = this.chests.openAll();
    for (let i = 0; i < opened; i++) this.openChest();
  }

  healPlayer(amount: number): void {
    if (Number.isFinite(amount) && amount > 0) this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  /** 测试进化路线与吸血；定义仍从正式表读取，不直接授予进化结果。 */
  debugSetLoadout(loadout: Loadout, hp = this.hp): void {
    this.loadout = loadout;
    this.applyLoadout();
    this.hp = Math.max(0, Math.min(this.stats.maxHp, hp));
  }

  private refreshStats(): void {
    this.stats = computeStats(PLAYER_BASE, this.loadout, this.techniqueDefs, STAT_CAPS, this.tribulation?.owned);
  }

  /** 配装变化后统一刷新：属性、法宝行为、触发器、配装栏 */
  private applyLoadout(): void {
    this.refreshStats();
    this.artifacts.sync(this.loadout);
    this.triggers.sync(this.loadout, this.techniqueDefs);
    this.loadoutBar.update(this.loadout, ARTIFACT_NAMES, TECHNIQUE_NAMES);
  }

  private movePlayer(dt: number): void {
    const { x: vx, y: vy } = this.controls.vector;
    const step = this.stats.moveSpeed * dt;
    const r = PLAYER_BASE.radius;
    this.player.x = clamp(this.player.x + vx * step, r, WORLD_WIDTH - r);
    this.player.y = clamp(this.player.y + vy * step, r, WORLD_HEIGHT - r);
  }

  private updateSpawning(dtMs: number): void {
    this.spawner.update(dtMs, this.elapsedMs, this.player);
  }

  /** 身体接触：敌人对主角造成伤害；体修功法的接触伤害反过来伤敌 */
  private updateContact(dt: number): void {
    const queryRange = PLAYER_BASE.radius + this.enemies.maxRadius;
    this.enemies.grid.queryRadius(this.player.x, this.player.y, queryRange, this.nearby);
    let contactDamage = 0;
    for (const e of this.nearby) {
      if (!this.enemies.isAlive(e)) continue;
      const range = PLAYER_BASE.radius + e.radius;
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      if (dx * dx + dy * dy > range * range) continue;
      // 多只敌人同时接触时，以最高接触伤害结算一次，继续共用受击无敌时间。
      contactDamage = Math.max(contactDamage, e.def.contactDamage);
      if (this.stats.contactDps > 0) {
        const x = e.x;
        const y = e.y;
        if (this.enemies.damage(e, this.stats.contactDps * this.stats.damageMul * dt, false)) this.onEnemyKilled(x, y, e.def, null);
      }
    }
    if (contactDamage === 0 || this.time.now < this.invulnerableUntil) return;
    this.hp -= contactDamage * this.stats.damageTakenMul;
    this.invulnerableUntil = this.time.now + PLAYER_BASE.invulnerableMs;
    this.player.setTint(0xff6666);
    this.time.delayedCall(PLAYER_BASE.invulnerableMs, () => this.player.clearTint());
  }

  /** event 为 null 表示非 Combat 来源的击杀（持续伤害、身体接触），按“无标签击杀”处理 */
  private onEnemyKilled(x: number, y: number, def: EnemyDef, event: CombatEvent | null): void {
    this.kills += 1;
    this.orbs.drop(x, y, def.xpValue);
    if (def.dropsChest) this.chests.drop(x, y);
    const e = event ?? this.plainKill;
    e.x = x;
    e.y = y;
    this.triggers.handle(e, null);
  }

  private openChest(): void {
    const reward = chestReward(this.loadout, EVOLUTIONS, ARTIFACT_MAX_LEVEL);
    if (reward.type === 'evolve') {
      this.loadout = applyEvolution(this.loadout, reward.evo);
      this.applyLoadout();
      this.banner.show(`本命仙器：${ARTIFACTS[reward.evo.result].name}`);
    } else {
      this.pendingInsights += 1;
      this.banner.show('宝箱：顿悟一次');
    }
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
    const level = Math.max(1, this.cultivation.level - this.pendingInsights + 1);
    this.insightPanel.open(level, cards, (index) => this.pickInsight(choices[index]));
  }

  private pickInsight(choice: InsightChoice): void {
    this.pendingInsights -= 1;
    if (choice.type === 'heal') {
      this.hp = Math.min(this.stats.maxHp, this.hp + FALLBACK_HEAL);
    } else {
      const oldMax = this.stats.maxHp;
      this.loadout = applyChoice(this.loadout, choice, CATALOG);
      this.applyLoadout();
      // 气血上限提高时，当前气血同步增加
      this.hp += this.stats.maxHp - oldMax;
    }
    this.mode = 'play';
    this.joystick.setEnabled(true);
  }

  private die(): void {
    this.mode = 'dead';
    this.joystick.setEnabled(false);
    showDeathOverlay(this, this.cultivation.level, this.kills, () => this.scene.restart());
  }
}
