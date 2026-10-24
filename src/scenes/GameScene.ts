import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ARTIFACTS, STARTING_ARTIFACT_ID } from '../data/artifacts';
import type { ArtifactDef } from '../data/artifacts/types';
import { ELITE_MATERIALS, SECT_MATERIALS, type Ingredient } from '../data/furnace';
import { CULTIVATION_CURVE, ORB_VALUE_GROWTH } from '../data/cultivation';
import { ENEMY_DEMON_DISCIPLE, type EnemyDef } from '../data/enemies';
import { PLAYER_BASE, STAT_CAPS } from '../data/player';
import { STATUS_PARAMS } from '../data/statuses';
import { TECHNIQUES, type TechniqueDef } from '../data/techniques';
import { INNATE_BLESSINGS } from '../data/tribulation';
import { ArtifactSystem } from '../game/ArtifactSystem';
import { Banner } from '../game/Banner';
import { ChestManager } from '../game/ChestManager';
import { Compass } from '../game/Compass';
import { Combat } from '../game/Combat';
import { ContactSystem } from '../game/ContactSystem';
import { EnemyManager } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { FurnaceView } from '../game/FurnaceView';
import { GameDebug, type DebugState, type Mode } from '../game/GameDebug';
import { Hud } from '../game/Hud';
import { InsightFlow } from '../game/InsightFlow';
import { InsightPanel } from '../game/InsightPanel';
import { LoadoutBar } from '../game/LoadoutBar';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { ProjectileManager } from '../game/ProjectileManager';
import { showResultOverlay, type ResultOutcome } from '../game/ResultOverlay';
import { RunEnd } from '../game/RunEnd';
import { SectSystem } from '../game/SectSystem';
import { Spawner } from '../game/Spawner';
import { TEX } from '../game/textures';
import { TribulationSystem } from '../game/TribulationSystem';
import { TriggerSystem } from '../game/TriggerSystem';
import { addXp, orbValueMultiplier, progressRatio, type CultivationState } from '../systems/cultivation';
import { pillTechniques } from '../systems/furnace';
import { createLoadout, mainArtifacts, socketedIn, type Loadout } from '../systems/loadout';
import { computeStats, type PlayerStats } from '../systems/playerStats';
import { getSlotCount } from '../systems/realm';
import { computeSettlement } from '../systems/runEnd';
import { createRng, type Rng } from '../systems/rng';
import { createStatusState } from '../systems/status';
import type { CombatEvent } from '../systems/triggers';
import { clamp } from '../systems/vec';

/** 单帧最大时间步长（毫秒），防止切后台回来后瞬移 */
const MAX_DELTA_MS = 50;

const ARTIFACT_NAMES: Record<string, string> = Object.fromEntries(Object.values(ARTIFACTS).map((a) => [a.id, a.name]));
const TECHNIQUE_NAMES: Record<string, string> = Object.fromEntries(Object.values(TECHNIQUES).map((t) => [t.id, t.name]));

// 局内主场景。成员保持公开：调试入口（GameDebug）与 e2e 直接读写它们。
export class GameScene extends Phaser.Scene {
  rng!: Rng;
  player!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.TileSprite;
  private joystick!: FloatingJoystick;
  private controls!: PlayerInput;
  enemies!: EnemyManager;
  projectiles!: ProjectileManager;
  orbs!: OrbManager;
  chests!: ChestManager;
  banner!: Banner;
  artifacts!: ArtifactSystem;
  combat!: Combat;
  triggers!: TriggerSystem;
  tribulation?: TribulationSystem;
  flow!: InsightFlow;
  furnace?: FurnaceView;
  sects!: SectSystem;
  runEnd!: RunEnd;
  private compass!: Compass;
  private debug!: GameDebug;
  /** 本局使用的功法表（调试时可追加临时功法） */
  techniqueDefs: Record<string, TechniqueDef> = {};
  private hud!: Hud;
  private loadoutBar!: LoadoutBar;
  insightPanel!: InsightPanel;

  mode: Mode = 'play';
  loadout!: Loadout;
  stats!: PlayerStats;
  cultivation: CultivationState = { level: 1, xp: 0 };
  hp = 0;
  elapsedMs = 0;
  kills = 0;
  sectsCleared = 0;
  private spawner!: Spawner;
  private contact!: ContactSystem;
  /** 非 Combat 来源（持续伤害、身体接触）的击杀事件 */
  private readonly plainKill: CombatEvent = {
    type: 'kill', sourceId: '', tags: [], crit: false, targetStatus: createStatusState(), fromTrigger: false, x: 0, y: 0,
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
    this.sectsCleared = 0;
    this.tribulation = undefined;
    this.furnace = undefined;
    this.techniqueDefs = { ...TECHNIQUES, ...pillTechniques(), ...Object.fromEntries(INNATE_BLESSINGS.map((b) => [b.id, b])) };
    // 固定按炼气境界的槽位；接入局外境界后改为读取存档
    const slots = getSlotCount('lianqi');
    this.loadout = createLoadout(slots.artifacts, slots.techniques, STARTING_ARTIFACT_ID, slots.sockets);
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
    this.contact = new ContactSystem(this, this.enemies);
    this.chests = new ChestManager(this, LIMITS.maxChests);
    this.banner = new Banner(this);
    this.furnace = new FurnaceView(this, this);
    this.combat = new Combat(this, this.enemies, this.projectiles, this.rng, {
      getPlayer: () => this.player,
      getStats: () => this.stats,
      getSpiritExtras: (id) => this.artifacts.extrasOf(id),
      healPlayer: (amount) => this.healPlayer(amount),
      onKill: (x, y, def, event) => this.onEnemyKilled(x, y, def, event),
      onHit: (event, target) => this.triggers.handle(event, target),
    });
    this.triggers = new TriggerSystem(this, () => this.combat, ms => this.artifacts.advance(ms));
    this.artifacts = new ArtifactSystem(this, ARTIFACTS);
    this.hud = new Hud(this);
    this.insightPanel = new InsightPanel(this);
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.controls = new PlayerInput(this, this.joystick);
    this.flow = new InsightFlow(this);
    this.sects = new SectSystem(this, this.enemies, this.rng, {
      getPlayer: () => this.player, getStats: () => this.stats, isAlive: () => this.hp > 0,
      takeDamage: (amount) => this.damagePlayer(amount),
      onSectCleared: (sect) => { this.sectsCleared += 1; this.furnace?.addMaterials(SECT_MATERIALS); this.flow.queueReward(sect); },
      banner: this.banner,
    });
    this.sects.start(this.elapsedMs);
    this.compass = new Compass(this);
    this.runEnd = new RunEnd(this.enemies, this.rng, this.banner);
    this.debug = new GameDebug(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.sects.destroy();
      this.compass.destroy();
      this.artifacts.destroy();
      this.triggers.destroy();
      this.chests.destroy();
      this.banner.destroy();
      this.furnace?.destroy();
      this.tribulation?.destroy();
    });
    this.loadoutBar = new LoadoutBar(this);
    this.applyLoadout();
    this.tribulation = new TribulationSystem(this, this.enemies, this.rng, {
      getPlayer: () => this.player, getStats: () => this.stats, isAlive: () => this.hp > 0,
      takeDamage: (amount) => this.damagePlayer(amount),
      setChoosing: (value) => this.setChoosing(value),
      banner: this.banner, hud: this.hud, panel: this.insightPanel,
      onBlessing: (blessing) => {
        this.changeLoadout(this.loadout);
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
    if (this.hp <= 0) { this.endRun('dead'); return; }
    if (this.mode !== 'play') return;

    const oldX = this.player.x;
    const oldY = this.player.y;
    this.movePlayer(dt);
    const moving = this.player.x !== oldX || this.player.y !== oldY;
    this.updateSpawning(dtMs);
    this.enemies.update(dtMs, this.player, STATUS_PARAMS, (x, y, def) => this.onEnemyKilled(x, y, def, null));
    this.updateContact(dt);
    this.triggers.update(dtMs);
    this.artifacts.update(dtMs * (moving ? 1 + this.stats.movingCooldownPct : 1), this.combat);
    this.projectiles.update(dt, this.combat);
    this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regenPerSec * dt);
    const xp = this.orbs.update(dt, this.player.x, this.player.y, this.stats.pickupRadius, PLAYER_BASE.radius + 8);
    if (xp > 0) this.gainXp(xp * this.stats.xpGainMul);
    const opened = this.chests.update(this.player.x, this.player.y, PLAYER_BASE.radius);
    for (let i = 0; i < opened; i++) this.flow.openChest();
    this.sects.update(dtMs, this.elapsedMs);
    this.compass.update(this.cameras.main, this.sects.state);
    const outcome = this.runEnd.update(this.elapsedMs, this.player);
    this.flow.flushRewards();
    this.furnace?.update(dtMs);

    const progress = progressRatio(this.cultivation, CULTIVATION_CURVE);
    this.hud.update(this.hp, this.stats.maxHp, this.cultivation.level, progress, this.elapsedMs, this.kills);
    this.ground.setTilePosition(this.cameras.main.scrollX, this.cameras.main.scrollY);

    if (this.hp <= 0) this.endRun('dead');
    else if (outcome) this.endRun(outcome);
    else if (this.flow.pending > 0) this.flow.open();
  }

  // —— 以下 debug* 为 e2e 使用的转发入口，实现见 GameDebug ——
  debugState(): DebugState { return this.debug.state(); }
  debugGrantXp(amount: number): void { this.gainXp(amount); }
  debugStartTribulation(index: number): void { this.tribulation?.debugStart(index, this.elapsedMs); }
  debugEquip(def: ArtifactDef): void { this.debug.equip(def); }
  debugLearn(def: TechniqueDef, level = 1): void { this.debug.learn(def, level); }
  debugSpawnElite(): void { this.debug.spawnElite(); }
  debugKillAll(): void { this.debug.killAll(); }
  debugOpenChests(): void { this.debug.openChests(); }
  debugSetLoadout(loadout: Loadout, hp = this.hp): void { this.debug.setLoadout(loadout, hp); }

  /** 待处理的顿悟次数（e2e 读取） */
  get pendingInsights(): number {
    return this.flow.pending;
  }

  healPlayer(amount: number): void {
    if (Number.isFinite(amount) && amount > 0) this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  /** 主角扣血的唯一入口；0 伤害不会触发受伤效果。 */
  damagePlayer(amount: number): void {
    if (!(amount > 0)) return;
    this.hp = Math.max(0, this.hp - amount);
    this.onPlayerHurt();
  }

  onPlayerHurt(): void {
    this.artifacts.onPlayerHurt(this.elapsedMs);
    this.triggers.handle({ type: 'hurt', sourceId: '', tags: [], crit: false,
      targetStatus: createStatusState(), fromTrigger: false, x: this.player.x, y: this.player.y }, null);
  }

  addIngredient(ingredient: Ingredient): void { this.furnace?.addIngredient(ingredient); }

  private refreshStats(): void {
    this.stats = computeStats(PLAYER_BASE, this.loadout, this.techniqueDefs, STAT_CAPS, [...(this.tribulation?.owned ?? []), ...(this.furnace?.owned ?? [])]);
  }

  /** 配装变化后统一刷新：属性、法宝行为、触发器、配装栏 */
  applyLoadout(): void {
    this.refreshStats();
    this.artifacts.sync(this.loadout);
    const spiritTriggers = mainArtifacts(this.loadout).flatMap(host =>
      socketedIn(this.loadout, host.id).flatMap(spirit => {
        const levels = ARTIFACTS[spirit.id]?.spirit?.levels;
        const defs = levels?.[Math.min(spirit.level, levels.length) - 1]?.triggers ?? [];
        return (this.artifacts.extrasOf(host.id)?.triggers ?? []).filter(t => defs.includes(t.def))
          .map(t => ({ ...t, hostId: host.id, spiritId: spirit.id }));
      }));
    this.triggers.sync(this.loadout, this.techniqueDefs, spiritTriggers);
    this.loadoutBar.update(this.loadout, ARTIFACT_NAMES, TECHNIQUE_NAMES);
  }

  /** 替换配装并刷新；气血上限提高时当前气血同步增加 */
  changeLoadout(loadout: Loadout): void {
    const oldMax = this.stats.maxHp;
    this.loadout = loadout;
    this.applyLoadout();
    this.healPlayer(this.stats.maxHp - oldMax);
  }

  setChoosing(value: boolean): void {
    this.mode = value ? 'insight' : 'play';
    this.joystick.setEnabled(!value);
  }

  private movePlayer(dt: number): void {
    const { x: vx, y: vy } = this.controls.vector;
    const step = this.stats.moveSpeed * dt;
    const r = PLAYER_BASE.radius;
    this.player.x = clamp(this.player.x + vx * step, r, WORLD_WIDTH - r);
    this.player.y = clamp(this.player.y + vy * step, r, WORLD_HEIGHT - r);
  }

  /** 刷怪（e2e 直接调用此方法） */
  updateSpawning(dtMs: number): void {
    this.spawner.update(dtMs, this.elapsedMs, this.player);
  }

  /** 身体接触：敌人对主角造成伤害；体修功法的接触伤害反过来伤敌（e2e 直接调用此方法） */
  updateContact(dt: number): void {
    this.damagePlayer(this.contact.update(dt, this.player, this.stats, (x, y, def) => this.onEnemyKilled(x, y, def, null)));
  }

  /** event 为 null 表示非 Combat 来源的击杀（持续伤害、身体接触），按“无标签击杀”处理 */
  onEnemyKilled(x: number, y: number, def: EnemyDef, event: CombatEvent | null): void {
    this.kills += 1;
    if (def.dropsChest) this.furnace?.addMaterials(ELITE_MATERIALS);
    this.orbs.drop(x, y, def.xpValue * orbValueMultiplier(this.elapsedMs, ORB_VALUE_GROWTH.perMin));
    // 宝箱池满时不丢弃奖励，改为本帧战斗结束后立即开启
    if (def.dropsChest && !this.chests.drop(x, y)) this.flow.queueReward('chest');
    // 宗门掌门、界域主宰的识别依赖敌人刚被回收的状态，必须同步调用
    this.sects.onEnemyKilled(def, x, y);
    this.runEnd.onEnemyKilled(def);
    const e = event ?? this.plainKill;
    e.x = x;
    e.y = y;
    this.triggers.handle(e, null);
  }

  private gainXp(amount: number): void {
    const result = addXp(this.cultivation, amount, CULTIVATION_CURVE);
    this.cultivation = result.state;
    this.flow.addLevelInsights(result.gained);
  }

  /** 本局结束：身死、斩灭界域主宰或天道清算，显示悟道点结算 */
  private endRun(outcome: ResultOutcome): void {
    this.mode = outcome === 'dead' ? 'dead' : 'ended';
    this.joystick.setEnabled(false);
    this.insightPanel.close();
    const settlement = computeSettlement({
      survivedMs: this.elapsedMs, sectsCleared: this.sectsCleared,
      tribulationsPassed: this.tribulation?.passed ?? 0, cleared: outcome === 'cleared',
    });
    const summary = `第 ${this.cultivation.level} 周天 · 斩 ${this.kills}`;
    showResultOverlay(this, outcome, settlement, () => this.scene.restart(), summary);
  }
}
