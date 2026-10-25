import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ENEMY_DEMON_DISCIPLE, type EnemyDef } from '../data/enemies';
import { PLAYER_BASE, STAT_CAPS } from '../data/player';
import { XP_TO_NEXT } from '../data/progression';
import { PILLS, type ObjectiveKind } from '../data/run';
import { STATUS_PARAMS } from '../data/statuses';
import { CORE_TECHNIQUE } from '../data/techniques';
import { STARTING_TREASURE } from '../data/treasures';
import type { School, TechniqueDef } from '../data/types';
import { Banner } from '../game/Banner';
import { BuildBar } from '../game/BuildBar';
import { BodyAux } from '../game/BodyAux';
import { CATALOG } from '../game/catalog';
import { ChestManager } from '../game/ChestManager';
import { Combat } from '../game/Combat';
import { Compass } from '../game/Compass';
import { ContactSystem } from '../game/ContactSystem';
import { CounterSystem } from '../game/CounterSystem';
import { EnemyManager } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { GameDebug, type DebugState, type Mode } from '../game/GameDebug';
import { Hud } from '../game/Hud';
import { MapObjectiveSystem } from '../game/MapObjectiveSystem';
import { InsightPanel } from '../game/InsightPanel';
import { PlayerInput } from '../game/PlayerInput';
import { ProjectileManager } from '../game/ProjectileManager';
import { showResultOverlay, type ResultOutcome } from '../game/ResultOverlay';
import { RunEnd } from '../game/RunEnd';
import { RunFlow } from '../game/RunFlow';
import { SectSystem } from '../game/SectSystem';
import { Spawner } from '../game/Spawner';
import { SwordAux } from '../game/SwordAux';
import { TechniqueSystem } from '../game/TechniqueSystem';
import { TribulationSystem } from '../game/TribulationSystem';
import { EffectSystem } from '../game/effects/EffectSystem';
import { ProgressFlow } from '../game/ProgressFlow';
import type { RunEvents } from '../game/RunEvents';
import { TEX } from '../game/textures';
import { createBuild, setRealm, type Build } from '../systems/build';
import type { ChoiceCatalogV4 } from '../systems/choices';
import { createPills, maybeTakePill, type PillState } from '../systems/pills';
import { createProgress, killXp, progressLabel, progressRatioV4, realmOfLevel, type ProgressState } from '../systems/progression';
import { clearTargetGates } from '../systems/rateLimit';
import { addShield, createRecoveryBudget, grantRecovery, type RecoveryBudget } from '../systems/recovery';
import { createRng, type Rng } from '../systems/rng';
import { computeSettlement } from '../systems/runEnd';
import { computeStatsV4, type PlayerStatsV4 } from '../systems/stats';
import { clamp } from '../systems/vec';

/** 单帧最大时间步长（毫秒），防止切后台回来后瞬移 */
const MAX_DELTA_MS = 50;

/** 宗门战冻结（design.md 第 0 节第 5 项）：代码保留，本版不刷出 */
const SECTS_ENABLED = false;

/** 开局选择主修之前使用的默认主修 */
const DEFAULT_MAIN: School = 'sword';

// 局内主场景。成员保持公开：调试入口（GameDebug）与 e2e 直接读写它们。
export class GameScene extends Phaser.Scene {
  rng!: Rng;
  player!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.TileSprite;
  private joystick!: FloatingJoystick;
  private controls!: PlayerInput;
  enemies!: EnemyManager;
  projectiles!: ProjectileManager;
  chests!: ChestManager;
  banner!: Banner;
  techniques!: TechniqueSystem;
  swordAux!: SwordAux;
  bodyAux!: BodyAux;
  counters!: CounterSystem;
  combat!: Combat;
  flow!: RunFlow;
  sects!: SectSystem;
  runEnd!: RunEnd;
  tribulation!: TribulationSystem;
  objectives!: MapObjectiveSystem;
  /** 金丹分支、本命神通等规则型效果（src/game/effects/） */
  effects!: EffectSystem;
  private xp!: ProgressFlow;
  private compass!: Compass;
  private debug!: GameDebug;
  /** 本局使用的功法表（调试时可追加临时功法） */
  techniqueDefs: Record<string, TechniqueDef> = {};
  private catalog!: ChoiceCatalogV4;
  private hud!: Hud;
  private buildBar!: BuildBar;
  insightPanel!: InsightPanel;

  mode: Mode = 'play';
  build!: Build;
  stats!: PlayerStatsV4;
  progress: ProgressState = createProgress();
  hp = 0;
  /** 护盾值（先于气血承伤，总量不超过气血上限 25%） */
  shield = 0;
  /** 回血丹以外的回复每秒合计上限 */
  private recovery: RecoveryBudget = createRecoveryBudget();
  elapsedMs = 0;
  kills = 0;
  sectsCleared = 0;
  tribulationsPassed = 0;
  /** 自动回血丹（design.md 第 9 节） */
  pills: PillState = createPills(PILLS.count);
  private spawner!: Spawner;
  private contact!: ContactSystem;

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.rng = createRng(Date.now());
    this.mode = 'play';
    this.progress = createProgress();
    this.elapsedMs = 0;
    this.kills = 0;
    this.sectsCleared = 0;
    this.tribulationsPassed = 0;
    this.pills = createPills(PILLS.count);
    this.techniqueDefs = { ...CATALOG.techniques };
    this.catalog = { ...CATALOG, techniques: this.techniqueDefs };
    this.build = createBuild(DEFAULT_MAIN, CORE_TECHNIQUE[DEFAULT_MAIN], STARTING_TREASURE[DEFAULT_MAIN]);
    this.refreshStats();
    this.hp = this.stats.maxHp;
    this.shield = 0;
    this.recovery = createRecoveryBudget();

    // 地面只铺一屏大小并跟随镜头滚动纹理，避免超出 WebGL 最大纹理尺寸
    this.ground = this.add.tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, TEX.ground).setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    this.player = this.add.image(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, TEX.player).setDepth(30);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT).startFollow(this.player, true);

    this.enemies = new EnemyManager(this, ENEMY_DEMON_DISCIPLE, LIMITS.maxEnemies, LIMITS.spatialGridCellSize);
    this.projectiles = new ProjectileManager(this, LIMITS.maxProjectiles);
    this.spawner = new Spawner(this.enemies, this.rng);
    this.contact = new ContactSystem(this, this.enemies);
    this.chests = new ChestManager(this, LIMITS.maxChests);
    this.banner = new Banner(this);
    this.combat = new Combat(this, this.enemies, this.projectiles, this.rng, {
      getPlayer: () => this.player,
      getStats: () => this.stats,
      getMain: () => this.build.main,
      now: () => this.elapsedMs,
      healPlayer: (amount) => this.healPlayer(amount),
      onKill: (x, y, def) => this.onEnemyKilled(x, y, def),
      onCrit: () => this.swordAux.onCrit(),
    });
    // 对象池复用的敌人不继承上一只的触发间隔
    this.enemies.onSpawn = (enemy) => clearTargetGates(this.combat.gates, enemy.id);
    this.techniques = new TechniqueSystem(this);
    this.swordAux = new SwordAux(this, this);
    this.bodyAux = new BodyAux(this, this);
    this.counters = new CounterSystem(this);
    this.hud = new Hud(this);
    this.insightPanel = new InsightPanel(this);
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.controls = new PlayerInput(this, this.joystick);
    this.flow = new RunFlow(this);
    this.objectives = new MapObjectiveSystem(this, this.rng, {
      getPlayer: () => this.player, gainXp: amount => this.gainXp(amount), openChest: () => this.flow.openChest(),
    });
    this.sects = new SectSystem(this, this.enemies, this.rng, {
      getPlayer: () => this.player, getStats: () => this.stats, isAlive: () => this.hp > 0,
      takeDamage: (amount) => this.damagePlayer(amount),
      onSectCleared: () => { this.sectsCleared += 1; },
      banner: this.banner,
    });
    if (SECTS_ENABLED) this.sects.start(this.elapsedMs);
    this.compass = new Compass(this);
    this.runEnd = new RunEnd(this.enemies, this.rng, this.banner);
    this.tribulation = new TribulationSystem(this, {
      enemies: this.enemies, rng: this.rng, banner: this.banner, player: this.player,
      strikePlayer: (damage) => this.damagePlayer(damage * (1 - this.stats.damageReduction)),
    });
    this.tribulation.onIgnite = () => {
      if (this.mode === 'play') this.tribulation.ignite(this.elapsedMs, this.runEnd.state.lordSpawned);
    };
    this.xp = new ProgressFlow(this);
    this.effects = new EffectSystem(this);
    this.debug = new GameDebug(this);
    this.buildBar = new BuildBar(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const system of [this.sects, this.compass, this.objectives, this.techniques, this.swordAux, this.bodyAux, this.counters,
        this.chests, this.banner, this.tribulation, this.effects]) system.destroy();
    });
    this.applyBuild();
  }

  update(_time: number, delta: number): void {
    if (this.mode !== 'play') return;
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    const dt = dtMs / 1000;
    this.elapsedMs += dtMs;
    if (this.hp <= 0) { this.endRun('dead'); return; }

    const oldX = this.player.x;
    const oldY = this.player.y;
    this.movePlayer(dt);
    this.combat.movement.x = this.player.x - oldX;
    this.combat.movement.y = this.player.y - oldY;
    const moving = this.player.x !== oldX || this.player.y !== oldY;
    this.objectives.update(dtMs, this.elapsedMs);
    this.updateSpawning(dtMs);
    const poison = { mul: (1 + this.stats.schoolAmp.poison) * (1 + this.stats.poisonDpsPct) * this.stats.levelDamageMul, dpsPerStack: this.stats.poisonStackDps };
    this.enemies.update(dtMs, this.player, STATUS_PARAMS, poison, (x, y, def) => this.onEnemyKilled(x, y, def));
    this.bodyAux.update(dtMs);
    this.healPlayer(this.bodyAux.regenPerSec() * dt);
    this.updateContact(dt);
    this.swordAux.update();
    this.effects.update(dtMs);
    this.techniques.update(dtMs * (moving ? 1 + this.stats.movingCooldownPct : 1), this.combat);
    this.projectiles.update(dt, this.combat);
    this.counters.update(dtMs);
    const opened = this.chests.update(this.player.x, this.player.y, PLAYER_BASE.radius);
    for (let i = 0; i < opened; i++) this.flow.openChest();
    this.sects.update(dtMs, this.elapsedMs);
    this.compass.update(this.cameras.main, this.sects.state);
    if (this.tribulation.update(this.elapsedMs, this.runEnd.state.lordSpawned)) this.xp.passTribulation();
    const outcome = this.runEnd.update(this.elapsedMs, this.player, this.tribulation.active);
    this.flow.flushRewards();

    this.hud.update(this.hp, this.stats.maxHp, this.progressText(), progressRatioV4(this.progress, XP_TO_NEXT), this.elapsedMs, this.kills);
    const trib = this.tribulation.active ? `雷劫 ${Math.ceil(this.tribulation.remainingMs(this.elapsedMs) / 1000)} 秒\n` : '';
    this.hud.setStatus(`${trib}回血丹 ${this.pills.left}`);
    this.ground.setTilePosition(this.cameras.main.scrollX, this.cameras.main.scrollY);

    if (this.hp <= 0) this.endRun('dead');
    else if (outcome) this.endRun(outcome);
    else if (this.flow.pending > 0) this.flow.open();
  }

  // —— 以下 debug* 为 e2e 使用的转发入口，实现见 GameDebug ——
  debugState(): DebugState { return this.debug.state(); }
  debugGrantXp(amount: number): void { this.gainXp(amount); }
  debugLearn(def: TechniqueDef, level = 1): void { this.debug.learn(def, level); }
  debugSetBuild(build: Build, hp = this.hp): void { this.debug.setBuild(build, hp); }
  debugSpawnElite(): void { this.debug.spawnElite(); }
  debugKillAll(): void { this.debug.killAll(); }
  debugOpenChests(): void { this.debug.openChests(); }
  debugSpawnObjective(kind: ObjectiveKind, x: number, y: number): boolean { return this.debug.spawnObjective(kind, x, y); }
  /** 跳过开局选择并直接定主修（面板已打开时一并关闭） */
  debugSkipMainChoice(main: School = DEFAULT_MAIN): void {
    this.flow.skipMainChoice();
    this.insightPanel.close();
    this.startRoute(main);
    if (this.mode === 'insight') this.setChoosing(false);
  }

  /** 局内事件总线（效果系统订阅） */
  get runEvents(): RunEvents {
    return this.combat.events;
  }

  /** 待处理的选择次数（e2e 读取） */
  get pendingInsights(): number {
    return this.flow.pending;
  }

  progressText(): string {
    return progressLabel(this.progress);
  }

  /** 回复气血（基础回血、功法、分支、法宝）：受每秒回复上限约束（design.md 7.4 节） */
  healPlayer(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0 || this.hp >= this.stats.maxHp) return;
    this.restoreHp(grantRecovery(this.recovery, Math.min(amount, this.stats.maxHp - this.hp), this.elapsedMs, this.stats.maxHp));
  }

  /** 直接加气血，不占回复上限（回血丹、气血上限提高） */
  restoreHp(amount: number): void {
    if (Number.isFinite(amount) && amount > 0) this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  /** 增加护盾，不超过气血上限的 25% */
  gainShield(amount: number): void {
    this.shield = addShield(this.shield, amount, this.stats.maxHp);
  }

  /** 主角扣血的唯一入口；0 伤害不会触发受伤效果。 */
  damagePlayer(amount: number, contact = false): void {
    if (!(amount > 0)) return;
    // 护盾先承伤；被护盾完全挡下也算受到伤害（会触发反震等受伤效果）
    const ordinaryShield = Math.max(0, this.shield - this.swordAux.reserved);
    const absorbed = this.swordAux.absorb(amount, contact);
    this.shield = absorbed.shield;
    this.hp = Math.max(0, this.hp - absorbed.damage);
    this.bodyAux.onShieldDamage(ordinaryShield, Math.max(0, this.shield - this.swordAux.reserved));
    this.runEvents.emit('hurt', { amount, hpLost: absorbed.damage, contact });
    // 伤害结算后仍存活才服药：回血丹不能抢在致命伤之前救命，也不占每秒回复上限
    const pill = maybeTakePill(this.pills, this.hp, this.stats.maxHp, this.elapsedMs, PILLS);
    this.pills = pill.state;
    this.restoreHp(pill.heal);
    this.onPlayerHurt();
  }

  /** 渡劫期间奖励排队（RunFlow 读取） */
  rewardsDeferred(): boolean {
    return this.tribulation?.active ?? false;
  }

  onPlayerHurt(): void {
    this.counters.onHurt(this.elapsedMs, this.combat);
    this.techniques.onHurt(this.elapsedMs);
  }

  /** 开局选定主修：按当前境界重建构筑 */
  startRoute(main: School): void {
    const build = createBuild(main, CORE_TECHNIQUE[main], STARTING_TREASURE[main]);
    this.changeBuild(setRealm(build, realmOfLevel(this.progress.level)));
  }

  refreshStats(): void {
    this.stats = computeStatsV4(PLAYER_BASE, this.build, this.catalog, STAT_CAPS, this.progress.level);
  }

  /** 构筑变化后统一刷新：属性、攻击行为、构筑栏 */
  applyBuild(): void {
    this.refreshStats();
    this.techniques.sync(this.build, this.catalog, this.build.realm === 'yuanying');
    this.swordAux.sync(this.build, this.catalog);
    this.bodyAux.sync(this.build, this.catalog);
    this.effects?.sync({ build: this.build, catalog: this.catalog, nascent: this.build.realm === 'yuanying' });
    this.buildBar.update(this.build, this.catalog);
  }

  /** 替换构筑并刷新；气血上限提高时当前气血同步增加 */
  changeBuild(build: Build): void {
    const oldMax = this.stats.maxHp;
    this.build = build;
    this.applyBuild();
    this.restoreHp(this.stats.maxHp - oldMax);
    this.hp = Math.min(this.hp, this.stats.maxHp);
    this.shield = Math.min(this.shield, addShield(0, Infinity, this.stats.maxHp));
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
    this.damagePlayer(this.contact.update(dt, this.player, this.stats, (x, y, def) => this.onEnemyKilled(x, y, def)), true);
  }

  /** 每只敌人死亡只结算一次：击杀直接得修为（design.md 3.2 节） */
  onEnemyKilled(x: number, y: number, def: EnemyDef): void {
    this.kills += 1;
    const enemy = this.enemies.lastReleased;
    this.swordAux.onEnemyDied(enemy?.swordHitMs ?? -Infinity);
    this.runEvents.emit('kill', { enemy, def, x, y });
    this.gainXp(killXp(def.xpValue, this.elapsedMs) * this.objectives.onEnemyKilled(this.elapsedMs));
    // 宝箱池满时不丢弃奖励，改为本帧战斗结束后立即开启
    if (def.dropsChest && !this.chests.drop(x, y)) this.flow.queueChest();
    // 宗门掌门、界域主宰的识别依赖敌人刚被回收的状态，必须同步调用
    this.sects.onEnemyKilled(def, x, y);
    this.runEnd.onEnemyKilled(def);
  }

  private gainXp(amount: number): void {
    this.xp.gainXp(amount);
  }

  /** 本局结束：身死、斩灭界域主宰或天道清算，显示悟道点结算 */
  private endRun(outcome: ResultOutcome): void {
    this.objectives.destroy();
    this.mode = outcome === 'dead' ? 'dead' : 'ended';
    this.joystick.setEnabled(false);
    this.insightPanel.close();
    const settlement = computeSettlement({
      survivedMs: this.elapsedMs, sectsCleared: this.sectsCleared, tribulationsPassed: this.tribulationsPassed, cleared: outcome === 'cleared',
    });
    showResultOverlay(this, outcome, settlement, () => this.scene.restart(), `${this.progressText()} · 斩 ${this.kills}`);
  }
}
