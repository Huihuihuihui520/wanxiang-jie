import Phaser from 'phaser';
import { ARENA, WORLD_HEIGHT, WORLD_WIDTH } from '../config/arena';
import { CAMERA_CONFIG } from '../config/display';
import { getBreakthroughChoicesForWave } from '../data/breakthroughData';
import { ELEMENTS_ORDER } from '../data/elements';
import { PLAYER_BASE, SHOP_PARAMS } from '../data/shop';
import { createDefaultSlotElements, createStartingSlots } from '../data/skillsData';
import type { BreakthroughDef, BreakthroughId, Element, GamePhase, PillKind, SkillDef, SlotArtifact } from '../data/types';
import { BREAKTHROUGH_WAVES, V3_WAVES } from '../data/wavesData';
import { AttackManager } from '../game/AttackManager';
import { AudioFx } from '../game/AudioFx';
import { BgmPlayer } from '../game/BgmPlayer';
import { buildRunStatsSummary, createShopCallbacks, hideAllUiOverlays, stepCombatFrame } from '../game/CombatHelper';
import {
  computeSyncedHp, createWaveCounters, resetWaveCounters,
  spawnEnemyOrbDrop, stepPlayerMoveAndAim, stepWaveVacuumOrbs, syncPlayerAndHud, type WaveCombatCounters,
} from '../game/CombatRuntime';
import { EnemyManager, type EnemyKillCallback } from '../game/EnemyManager';
import { JuiceSystem } from '../game/JuiceSystem';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { PlayerView } from '../game/PlayerView';
import { buildDebugState, type DebugState } from '../game/RunDebug';
import { computeBreakthroughModifiers, type BreakthroughModifiers } from '../systems/breakthrough';
import {
  analyzePentagonEdges, createFiveElementState, resetWaveEngine,
  toFormationConfigs, type FiveElementEngineState,
} from '../systems/fiveElementEngine';
import { createRng, type Rng } from '../systems/rng';
import { createShopState, openWaveShop, rollStarterChoices, type RunShopContext, type ShopState } from '../systems/shop';
import {
  applyStatUpgrade, computePlayerStats, computeRuleModifiers, createPillCounts, createStatUpgrades,
  tryTriggerLifesteal, type PlayerStats, type StatUpgrades,
} from '../systems/stats';
import { createUpgradeState, rerollUpgradeChoices, type UpgradeState } from '../systems/upgrade';
import { createWaveState, isWaveFinished, markBossKilled, remainingWaveMs, type WaveState } from '../systems/wave';
import type { UiScene, UiSceneInitData } from './UiScene';

const MAX_DELTA_MS = 50;
export type { DebugState };

export class GameScene extends Phaser.Scene {
  private rng!: Rng;
  private phase: GamePhase = 'starter';
  private waveIndex = 0;
  private playerX: number = ARENA.centerX;
  private playerY: number = ARENA.centerY;
  private cursorAngle = 0;
  private hp: number = PLAYER_BASE.maxHp;
  private maxHp: number = PLAYER_BASE.maxHp;
  private shield = 0;
  private orbs: number = SHOP_PARAMS.startingOrbs;
  private invulnMs = 0;
  private kills = 0;
  private annihilations = 0;
  private totalOrbsEarned: number = SHOP_PARAMS.startingOrbs;
  private waveVacuumMs = 0;
  private counters: WaveCombatCounters = createWaveCounters();
  private readonly telegraphOriginScratch: { x: number; y: number }[] = [];

  private starterChoices: SkillDef[] = [];
  private slots: (SlotArtifact | null)[] = [];
  private slotElements: Element[] = createDefaultSlotElements();
  private pills: Record<PillKind, number> = createPillCounts();
  private statUpgrades: StatUpgrades = createStatUpgrades();
  private ownedXinfa: Record<string, number> = {};
  private breakthroughs: BreakthroughId[] = [];
  private breakthroughChoices: BreakthroughDef[] = [];
  private engine!: FiveElementEngineState;
  private waveState!: WaveState;
  private upgradeState: UpgradeState = { choices: [], refreshCount: 0 };
  private shop!: ShopState;

  private playerView!: PlayerView;
  private audio!: AudioFx;
  private bgm!: BgmPlayer;
  private juice!: JuiceSystem;
  private orbManager!: OrbManager;
  private enemies!: EnemyManager;
  private attacks!: AttackManager;
  private controls: PlayerInput | null = null;
  private ui: UiScene | null = null;

  constructor() { super('GameScene'); }

  init(): void {
    this.rng = createRng(20261213); this.phase = 'starter'; this.waveIndex = 0;
    this.playerX = ARENA.centerX; this.playerY = ARENA.centerY; this.cursorAngle = 0;
    this.pills = createPillCounts(); this.statUpgrades = createStatUpgrades();
    this.ownedXinfa = {}; this.breakthroughs = []; this.breakthroughChoices = [];
    this.slotElements = createDefaultSlotElements(); this.slots = [null, null, null, null, null];
    const stats = this.currentStats();
    this.maxHp = stats.maxHp; this.hp = stats.maxHp; this.shield = 0;
    this.orbs = SHOP_PARAMS.startingOrbs; this.invulnMs = 0;
    this.kills = 0; this.annihilations = 0; this.totalOrbsEarned = SHOP_PARAMS.startingOrbs; this.waveVacuumMs = 0;
    resetWaveCounters(this.counters);
    this.starterChoices = rollStarterChoices(this.rng);
    this.engine = createFiveElementState(toFormationConfigs(this.slots, this.slotElements));
    this.waveState = createWaveState(V3_WAVES[0]);
    this.upgradeState = { choices: [], refreshCount: 0 };
    this.shop = createShopState(this.rng, 1, this.slots);
    this.controls = null; this.ui = null;
  }

  create(): void {
    this.playerView = new PlayerView(this);
    this.audio = new AudioFx();
    this.bgm = new BgmPlayer(this);
    this.juice = new JuiceSystem(this, (alpha) => this.ui?.setHurtAlpha(alpha));
    this.orbManager = new OrbManager(this);
    this.enemies = new EnemyManager(this);
    this.attacks = new AttackManager(this);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    cam.setZoom(CAMERA_CONFIG.zoom);
    cam.roundPixels = true;
    cam.startFollow(this.playerView.followTarget, true, CAMERA_CONFIG.followLerp, CAMERA_CONFIG.followLerp);
    cam.setFollowOffset(0, CAMERA_CONFIG.followOffsetY);
    cam.centerOn(this.playerX, this.playerY - CAMERA_CONFIG.followOffsetY);

    if (this.scene.isActive('UiScene')) this.scene.stop('UiScene');
    const uiInit: UiSceneInitData = {
      onToggleMute: () => this.toggleMute(),
      onPickStarter: (defId, element) => this.pickStarter(defId, element),
      upgradeCallbacks: { onPick: (idx) => this.pickUpgrade(idx), onRefresh: () => this.refreshUpgrade() },
      onPickBreakthrough: (def) => this.pickBreakthrough(def.id),
      shopCallbacks: createShopCallbacks({
        getCtx: () => this.shopContext(), getWave: () => this.waveIndex + 1, getRng: () => this.rng, audio: this.audio,
        onApply: (ctx, toast, pulseSlot) => this.applyShop(ctx, toast, pulseSlot),
        onRefreshOnly: (ctx, toast, pulseSlot) => this.ui?.shopOverlay.refresh(ctx, this.waveIndex + 1, this.currentStats(), toast, pulseSlot),
        onNextWave: () => this.startNextWave(),
        onOpenCodex: (tab) => this.ui?.codexModal.open(tab, false),
      }),
      onRestart: () => this.scene.restart(), onReady: (ui) => this.attachUi(ui),
    };
    this.scene.launch('UiScene', uiInit);

    this.events.once('shutdown', () => {
      this.scene.stop('UiScene'); this.ui = null; this.controls?.destroy(); this.controls = null;
      this.bgm?.destroy(); this.audio?.destroy(); this.juice?.clear();
      this.enemies?.clearAll(); this.attacks?.clearAll(); this.orbManager?.clear();
    });
  }

  update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    this.juice.update(dtMs);
    if (!this.ui || !this.controls || this.phase !== 'combat' || this.juice.inHitstop) return;

    const dt = dtMs / 1000;
    if (this.waveVacuumMs > 0) {
      const vac = stepWaveVacuumOrbs(this.orbManager, this.playerX, this.playerY, dt, dtMs, this.waveVacuumMs);
      this.waveVacuumMs = vac.nextVacuumMs;
      if (vac.gained > 0) { this.orbs += vac.gained; this.totalOrbsEarned += vac.gained; this.audio.playOrb(); }
      if (vac.done) this.finishWaveTransition();
      this.syncVisualsAndHud(dt, 0, 0);
      return;
    }

    const stats = this.currentStats();
    const move = this.controls.vector;
    const moved = stepPlayerMoveAndAim(this.playerX, this.playerY, this.cursorAngle, move.x, move.y, stats.moveSpeed, dt, this.ui.joystick.isActive, this.input.activePointer, this.cameras.main);
    this.playerX = moved.x; this.playerY = moved.y; this.cursorAngle = moved.angle;

    const waveDef = V3_WAVES[this.waveIndex];
    const frame = stepCombatFrame({
      dtMs, dt, playerX: this.playerX, playerY: this.playerY, cursorAngle: this.cursorAngle,
      hp: this.hp, maxHp: this.maxHp, shield: this.shield, invulnMs: this.invulnMs,
      waveIndex: this.waveIndex, waveState: this.waveState, slots: this.slots, slotElements: this.slotElements,
      engine: this.engine, counters: this.counters, stats, rules: this.currentRules(), btMods: this.currentBreakthroughs(),
      rng: this.rng, enemies: this.enemies, attacks: this.attacks, orbManager: this.orbManager,
      playerView: this.playerView, juice: this.juice, audio: this.audio, ui: this.ui,
      cameraView: this.cameras.main.worldView, telegraphScratch: this.telegraphOriginScratch,
      onKill: this.makeKillCallback(waveDef.orbMultiplier, stats.orbDropMul),
      onLifesteal: (rate) => this.tryApplyLifesteal(rate),
    });
    this.hp = frame.hp; this.shield = frame.shield; this.invulnMs = frame.invulnMs;
    this.annihilations += frame.annihilationsAdded;
    if (frame.gainedOrbs > 0) { this.orbs += frame.gainedOrbs; this.totalOrbsEarned += frame.gainedOrbs; }
    if (frame.dead) { this.enterResult(false); return; }

    this.syncVisualsAndHud(dt, move.x, move.y);
    if (frame.waveFinished) {
      if (!frame.waveVictory) { this.enterResult(false); return; }
      this.beginWaveClear(frame.isBossWave);
    }
  }

  debugState(): DebugState {
    const formation = toFormationConfigs(this.slots, this.slotElements);
    return buildDebugState({
      phase: this.phase, wave: this.waveIndex + 1,
      remainingWaveMs: remainingWaveMs(this.waveState), waveDurationMs: this.waveState.durationMs,
      isBossWave: Boolean(V3_WAVES[this.waveIndex]?.isBossWave), starterChoices: this.starterChoices.map((c) => c.id),
      upgradeChoices: this.upgradeState.choices, breakthroughs: this.breakthroughs, breakthroughChoices: this.breakthroughChoices.map((b) => b.id),
      x: this.playerX, y: this.playerY, hp: this.hp, maxHp: this.maxHp, shield: this.shield, orbs: this.orbs,
      slots: this.slots, slotElements: this.slotElements, engine: this.engine, edges: analyzePentagonEdges(formation),
      kills: this.kills, annihilations: this.annihilations, enemies: this.enemies.count,
      activeProjectiles: this.attacks.activeProjectileCount, activeEnemyBullets: this.enemies.activeBulletCount, boss: this.enemies.getBossStatus(),
      pills: this.pills, stats: this.currentStats(), ownedXinfa: this.ownedXinfa, shopOffers: this.shop.offers,
      shopRefreshCount: this.shop.refreshCount, shopFreeRefreshLeft: this.shop.freeRefreshLeft, muted: this.audio.isMuted,
    });
  }

  debugFinishWave(): void {
    if (this.phase !== 'combat') return;
    this.waveVacuumMs = 0;
    const leftover = this.orbManager.collectAllOnWaveEnd();
    this.orbs += leftover; this.totalOrbsEarned += leftover;
    this.enemies.clearAll(); this.attacks.clearAll(); this.ui?.offscreenWarnings.clear();
    this.finishWaveTransition();
  }

  debugKillPlayer(): void { if (this.phase === 'combat') { this.hp = 0; this.enterResult(false); } }
  debugJumpToWave(waveNumber: number): void {
    const idx = Math.max(0, Math.min(V3_WAVES.length - 1, Math.floor(waveNumber) - 1));
    this.waveIndex = idx; this.waveVacuumMs = 0;
    this.enemies.clearAll(); this.attacks.clearAll(); this.orbManager.clear(); this.ui?.offscreenWarnings.clear();
    hideAllUiOverlays(this.ui);
    this.waveState = createWaveState(V3_WAVES[idx]); resetWaveCounters(this.counters);
    resetWaveEngine(this.engine, toFormationConfigs(this.slots, this.slotElements), 0.15, this.currentStats().atkSpeedPct, this.currentBreakthroughs().slot0CdMul);
    this.phase = 'combat'; this.ui?.joystick.setEnabled(true); this.syncVisualsAndHud(0, 0, 0);
  }
  debugDamageBoss(amount: number): void {
    const waveDef = V3_WAVES[this.waveIndex];
    const onKill = this.makeKillCallback(waveDef.orbMultiplier, this.currentStats().orbDropMul);
    if (this.enemies.damageBossForDebug(amount, onKill)) {
      const waveEnd = isWaveFinished(this.waveState, waveDef);
      if (waveEnd.finished && waveEnd.victory) this.beginWaveClear(true);
    }
    this.syncVisualsAndHud(0, 0, 0);
  }
  debugGrantOrbs(amount: number): void {
    this.orbs += amount; this.totalOrbsEarned += Math.max(0, amount);
    if (this.phase === 'upgrade') this.ui?.upgradeOverlay.refresh(this.waveIndex + 1, this.upgradeState, this.orbs, this.currentStats());
    if (this.phase === 'shop') this.ui?.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1, this.currentStats());
    this.syncVisualsAndHud(0, 0, 0);
  }

  private currentStats(): PlayerStats { return computePlayerStats(this.ownedXinfa, this.statUpgrades, this.pills); }
  private currentRules() { return computeRuleModifiers(this.ownedXinfa); }
  private currentBreakthroughs(): BreakthroughModifiers { return computeBreakthroughModifiers(this.breakthroughs); }

  private makeKillCallback(waveOrbMul: number, statsOrbMul: number): EnemyKillCallback {
    return (kx, ky, orbVal, colorHex, isElite, _wasBurning, enemy) => {
      this.kills += 1; this.audio.playKill(isElite); this.juice.onKill(kx, ky, colorHex, isElite);
      if (enemy.def.isBoss) markBossKilled(this.waveState);
      spawnEnemyOrbDrop(this.orbManager, kx, ky, orbVal, waveOrbMul, statsOrbMul, this.rng);
    };
  }

  private tryApplyLifesteal(lifestealRate: number): void {
    this.hp = tryTriggerLifesteal(this.counters.lifesteal, this.counters.combatElapsedMs, lifestealRate, this.rng(), this.hp, this.maxHp, false).nextHp;
  }

  private attachUi(ui: UiScene): void {
    this.ui = ui; this.controls = new PlayerInput(this, ui.joystick);
    ui.hud.setMuted(this.audio.isMuted);
    ui.startOverlay.show(this.starterChoices, ELEMENTS_ORDER[Math.floor(this.rng() * ELEMENTS_ORDER.length)]);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private pickStarter(defId: string, element: Element): void {
    if (this.phase !== 'starter' || !this.ui) return;
    this.slotElements[0] = element;
    this.slots = createStartingSlots(defId, element);
    resetWaveEngine(
      this.engine, toFormationConfigs(this.slots, this.slotElements),
      0.15, this.currentStats().atkSpeedPct, this.currentBreakthroughs().slot0CdMul,
    );
    this.shop = createShopState(this.rng, 1, this.slots);
    this.ui.startOverlay.hide(); this.phase = 'combat'; this.ui.joystick.setEnabled(true);
    this.audio.play('buy'); this.bgm.playMode('battle'); this.syncVisualsAndHud(0, 0, 0);
  }

  private toggleMute(): void { const n = !this.audio.isMuted; this.audio.setMuted(n); this.bgm.setMuted(n); this.ui?.hud.setMuted(n); }

  private beginWaveClear(isBossWave: boolean): void {
    this.enemies.clearAll(); this.attacks.clearAll(); this.ui?.offscreenWarnings.clear();
    if (isBossWave || this.waveIndex >= V3_WAVES.length - 1) {
      const rest = this.orbManager.collectAllOnWaveEnd();
      this.orbs += rest; this.totalOrbsEarned += rest;
      this.finishWaveTransition();
      return;
    }
    if (this.orbManager.activeCount > 0) { this.orbManager.magnetizeAll(1300); this.waveVacuumMs = 450; }
    else this.finishWaveTransition();
  }

  private finishWaveTransition(): void {
    this.shield = 0; this.juice.clear(); this.audio.play('waveClear');
    const clearedWave = this.waveIndex + 1;
    if (this.waveIndex >= V3_WAVES.length - 1) { this.enterResult(true); return; }
    this.enterUpgradeAfterClear(clearedWave);
  }

  private enterUpgradeAfterClear(clearedWave: number): void {
    this.phase = 'upgrade'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
    this.upgradeState = createUpgradeState(this.rng, clearedWave);
    this.ui?.upgradeOverlay.show(clearedWave, this.upgradeState, this.orbs, this.currentStats());
    this.syncVisualsAndHud(0, 0, 0);
  }

  private pickBreakthrough(id: BreakthroughId): void {
    if (this.phase !== 'breakthrough') return;
    if (!this.breakthroughs.includes(id)) this.breakthroughs.push(id);
    this.breakthroughChoices = [];
    this.audio.play('merge');
    this.enterShopAfterClear(this.waveIndex + 1);
  }

  private pickUpgrade(index: number): void {
    if (this.phase !== 'upgrade') return;
    const choice = this.upgradeState.choices[index];
    if (!choice) return;
    const prevMaxHp = this.maxHp;
    applyStatUpgrade(this.statUpgrades, choice.key, choice.rarity);
    this.maxHp = this.currentStats().maxHp;
    this.hp = computeSyncedHp(this.hp, prevMaxHp, this.maxHp);
    this.audio.play('buy'); this.ui?.upgradeOverlay.hide();
    const clearedWave = this.waveIndex + 1;
    if (BREAKTHROUGH_WAVES.has(clearedWave)) {
      this.phase = 'breakthrough';
      this.breakthroughChoices = [...getBreakthroughChoicesForWave(clearedWave)];
      this.ui?.breakthroughOverlay.show(clearedWave, this.breakthroughChoices);
      this.syncVisualsAndHud(0, 0, 0);
      return;
    }
    this.enterShopAfterClear(clearedWave);
  }

  private refreshUpgrade(): void {
    if (this.phase !== 'upgrade') return;
    const clearedWave = this.waveIndex + 1;
    const res = rerollUpgradeChoices(this.upgradeState, this.orbs, this.rng, clearedWave);
    this.orbs = res.orbs;
    if (res.ok) this.audio.play('merge');
    this.ui?.upgradeOverlay.refresh(clearedWave, this.upgradeState, this.orbs, this.currentStats(), res.ok ? '已刷新淬脉属性' : '灵珠不足，无法刷新');
    this.syncVisualsAndHud(0, 0, 0);
  }

  private enterShopAfterClear(clearedWave: number): void {
    this.phase = 'shop'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
    openWaveShop(this.shop, this.rng, clearedWave, this.slots, this.ownedXinfa, 0);
    this.ui?.shopOverlay.show(this.shopContext(), clearedWave, this.currentStats());
    this.syncVisualsAndHud(0, 0, 0);
  }

  private startNextWave(): void {
    if (this.phase !== 'shop' || !this.ui) return;
    this.ui.shopOverlay.hide(); this.waveIndex += 1;
    this.waveState = createWaveState(V3_WAVES[this.waveIndex]);
    resetWaveEngine(this.engine, toFormationConfigs(this.slots, this.slotElements), 0.15, this.currentStats().atkSpeedPct, this.currentBreakthroughs().slot0CdMul);
    resetWaveCounters(this.counters);
    this.playerX = ARENA.centerX; this.playerY = ARENA.centerY; this.shield = 0;
    this.playerView.setFollowPosition(this.playerX, this.playerY);
    this.cameras.main.centerOn(this.playerX, this.playerY - CAMERA_CONFIG.followOffsetY);
    this.phase = 'combat'; this.ui.joystick.setEnabled(true); this.bgm.playMode('battle'); this.syncVisualsAndHud(0, 0, 0);
  }
  private enterResult(victory: boolean): void {
    this.phase = victory ? 'victory' : 'defeat'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
    this.waveVacuumMs = 0; this.juice.clear(); this.enemies.clearAll(); this.attacks.clearAll(); this.orbManager.clear(); this.ui?.offscreenWarnings.clear();
    hideAllUiOverlays(this.ui);
    this.ui?.resultOverlay.show(victory, buildRunStatsSummary({
      victory, waveIndex: this.waveIndex, kills: this.kills, annihilations: this.annihilations,
      totalOrbsEarned: this.totalOrbsEarned, ownedXinfa: this.ownedXinfa, breakthroughs: this.breakthroughs,
      slots: this.slots, slotElements: this.slotElements, stats: this.currentStats(),
    }));
    this.syncVisualsAndHud(0, 0, 0);
  }
  private shopContext(): RunShopContext {
    return { slots: this.slots, slotElements: this.slotElements, ownedXinfa: this.ownedXinfa, breakthroughs: this.breakthroughs, orbs: this.orbs, hp: this.hp, maxHp: this.maxHp, pills: this.pills, shop: this.shop };
  }

  private applyShop(ctx: RunShopContext, toast?: string, pulseSlot?: number): void {
    this.orbs = ctx.orbs;
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i]) this.slotElements[i] = this.slots[i]!.element;
    const prevMaxHp = this.maxHp;
    this.maxHp = this.currentStats().maxHp;
    this.hp = ctx.hp !== this.hp ? Math.max(1, Math.min(this.maxHp, ctx.hp)) : computeSyncedHp(this.hp, prevMaxHp, this.maxHp);
    this.ui?.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1, this.currentStats(), toast, pulseSlot);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private syncVisualsAndHud(dt: number, moveX: number, moveY: number): void {
    syncPlayerAndHud({
      playerView: this.playerView, ui: this.ui, x: this.playerX, y: this.playerY,
      invulnMs: this.invulnMs, shield: this.shield, slots: this.slots, slotElements: this.slotElements,
      engine: this.engine, waveIndex: this.waveIndex, waveState: this.waveState,
      hp: this.hp, maxHp: this.maxHp, orbs: this.orbs, ownedXinfa: this.ownedXinfa,
      maxPressure: this.currentBreakthroughs().maxPressure, boss: this.enemies.getBossStatus(), dt, moveX, moveY,
    });
  }
}
