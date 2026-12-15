import Phaser from 'phaser';
import { ARENA, WORLD_HEIGHT, WORLD_WIDTH } from '../config/arena';
import { CAMERA_CONFIG } from '../config/display';
import { LIMITS } from '../config/limits';
import { ELEMENTS_ORDER } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { PLAYER_BASE, SHOP_PARAMS } from '../data/shop';
import { createDefaultSlotElements, createStartingSlots } from '../data/skillsData';
import type { Element, GamePhase, PillKind, SkillDef, SlotArtifact } from '../data/types';
import { BREAKTHROUGH_WAVES, V3_WAVES } from '../data/wavesData';
import { AttackManager } from '../game/AttackManager';
import type { AttackCallbacks } from '../game/AttackTypes';
import { AudioFx } from '../game/AudioFx';
import { BgmPlayer } from '../game/BgmPlayer';
import { createShopCallbacks, handleWallCrash } from '../game/CombatHelper';
import { createWaveCounters, processOrbPickups, resetWaveCounters, stepPlayerMoveAndAim, stepWaveVacuumOrbs, type WaveCombatCounters } from '../game/CombatRuntime';
import { EnemyManager, type EnemyKillCallback } from '../game/EnemyManager';
import { JuiceSystem } from '../game/JuiceSystem';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { PlayerView } from '../game/PlayerView';
import { buildDebugState, type DebugState } from '../game/RunDebug';
import { resolveIncomingDamage } from '../systems/combat';
import {
  analyzePentagonEdges, createFiveElementState, ENGINE_PARAMS, releaseAnnihilationBatch,
  resetWaveEngine, stepFiveElementEngine, toFormationConfigs, tryConsumeAnnihilation, type FiveElementEngineState,
} from '../systems/fiveElementEngine';
import { createRng, type Rng } from '../systems/rng';
import { createShopState, openWaveShop, rollBreakthroughChoices, rollStarterChoices, type RunShopContext, type ShopState } from '../systems/shop';
import { computePlayerStats, createPillCounts } from '../systems/stats';
import { createWaveState, isWaveFinished, markBossKilled, remainingWaveMs, stepWaveSpawns, type WaveState } from '../systems/wave';
import { computeXinfaModifiers, countOwnedXinfa, type XinfaModifiers } from '../systems/xinfa';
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
  private ownedXinfa: Record<string, number> = {};
  private engine!: FiveElementEngineState;
  private waveState!: WaveState;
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
    this.rng = createRng(20261213);
    this.phase = 'starter';
    this.waveIndex = 0;
    this.playerX = ARENA.centerX; this.playerY = ARENA.centerY; this.cursorAngle = 0;
    this.pills = createPillCounts();
    this.ownedXinfa = {};
    this.slotElements = createDefaultSlotElements();
    this.slots = [null, null, null, null, null];
    const stats = computePlayerStats(this.pills, this.currentMods());
    this.maxHp = stats.maxHp; this.hp = stats.maxHp; this.shield = 0;
    this.orbs = SHOP_PARAMS.startingOrbs; this.invulnMs = 0;
    this.kills = 0; this.annihilations = 0;
    this.totalOrbsEarned = SHOP_PARAMS.startingOrbs; this.waveVacuumMs = 0;
    resetWaveCounters(this.counters);
    this.starterChoices = rollStarterChoices(this.rng);
    this.engine = createFiveElementState(toFormationConfigs(this.slots, this.slotElements));
    this.waveState = createWaveState(V3_WAVES[0]);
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
      onPickBreakthrough: (def) => {
        if (this.phase !== 'breakthrough') return;
        this.ownedXinfa[def.id] = (this.ownedXinfa[def.id] ?? 0) + 1;
        this.audio.play('buy');
        this.enterShopAfterClear(this.waveIndex + 1);
      },
      shopCallbacks: createShopCallbacks({
        getCtx: () => this.shopContext(),
        getWave: () => this.waveIndex + 1,
        getRng: () => this.rng,
        getRerollDiscount: () => this.currentMods().rerollDiscount,
        audio: this.audio,
        onApply: (ctx, toast, pulseSlot) => this.applyShop(ctx, toast, pulseSlot),
        onRefreshOnly: (ctx, toast, pulseSlot) => this.ui?.shopOverlay.refresh(ctx, this.waveIndex + 1, toast, pulseSlot, this.currentMods().rerollDiscount, this.currentMods().reverseGenerate),
        onNextWave: () => this.startNextWave(),
      }),
      onRestart: () => this.scene.restart(),
      isReverseGenerate: () => this.currentMods().reverseGenerate,
      onReady: (ui) => this.attachUi(ui),
    };
    this.scene.launch('UiScene', uiInit);

    this.events.once('shutdown', () => {
      this.scene.stop('UiScene'); this.ui = null; this.controls = null;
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

    const mods = this.currentMods();
    const stats = computePlayerStats(this.pills, mods);
    if (this.invulnMs > 0) this.invulnMs = Math.max(0, this.invulnMs - dtMs);
    if (this.counters.speedBuffMs > 0 && (this.counters.speedBuffMs -= dtMs) <= 0) {
      this.counters.speedBuffMs = 0; this.counters.speedBuffRatio = 0;
    }

    const move = this.controls.vector;
    const moved = stepPlayerMoveAndAim(this.playerX, this.playerY, this.cursorAngle, move.x, move.y, stats.moveSpeed, dtMs, dt, this.ui.joystick.isActive, this.input.activePointer, this.cameras.main, this.counters);
    this.playerX = moved.x; this.playerY = moved.y; this.cursorAngle = moved.angle;

    const waveDef = V3_WAVES[this.waveIndex];
    for (const kind of stepWaveSpawns(this.waveState, waveDef, dtMs, this.enemies.count, LIMITS.maxEnemies, this.rng)) {
      this.enemies.spawn(kind, waveDef.hpMultiplier, this.rng, mods.greedyEnemyHpMul);
    }

    const onKill: EnemyKillCallback = (kx, ky, orbVal, colorHex, isElite, _wasBurning, enemy) => {
      this.kills += 1; this.audio.playKill(isElite); this.juice.onKill(kx, ky, colorHex, isElite);
      if (enemy.kind === 'boss_placeholder') markBossKilled(this.waveState);
      const rawOrb = orbVal * waveDef.orbMultiplier * mods.greedyOrbMul;
      const dropVal = Math.floor(rawOrb) + (this.rng() < (rawOrb % 1) ? 1 : 0);
      if (dropVal > 0) this.orbManager.spawn(kx, ky, dropVal);
    };

    const spiritMul = 1 + this.pills.spirit * 0.12;
    const strength = PLAYER_BASE.strength * spiritMul;
    const spirit = PLAYER_BASE.spirit * spiritMul;
    const attackCb = this.createAttackCallbacks(spirit, onKill);
    const formation = toFormationConfigs(this.slots, this.slotElements);
    const engineRes = stepFiveElementEngine(this.engine, formation, dtMs, {
      globalAtkSpeedBonus: this.pills.agility * 0.06,
      canFire: () => this.enemies.active.length > 0,
    });
    for (const pulse of engineRes.pulses) this.playerView.flashEdgePulse(pulse.from, pulse.to, pulse.kind);
    for (const cast of engineRes.casts) {
      this.playerView.pulseCast(cast.slotIndex); this.audio.playCast(cast.pressure);
      this.attacks.executeCast(cast, this.playerX, this.playerY, this.cursorAngle, strength, spirit, this.maxHp, stats.damageMul, PLAYER_BASE.critRate, this.enemies, attackCb);
    }

    this.attacks.update(dtMs, this.enemies, attackCb);
    const tick = this.enemies.update(dtMs, dt, this.playerX, this.playerY, PLAYER_BASE.radius, spirit, mods.greedyEnemySpeedMul, waveDef.damageMultiplier, {
      onKill,
      onWallHit: (e) => handleWallCrash(e, spirit, mods, this.enemies, this.attacks, onKill, (ox, oy, val) => this.orbManager.spawn(ox, oy, val)),
    });

    const gained = this.orbManager.update(dt, this.playerX, this.playerY, stats.pickupRadius);
    if (gained > 0) {
      this.orbs += gained; this.totalOrbsEarned += gained; this.audio.playOrb();
      processOrbPickups(this.ownedXinfa.P29 ?? 0, this.counters);
    }

    const incoming = tick.bulletDamage + (this.invulnMs <= 0 ? tick.contactDamage : 0);
    if (incoming > 0) {
      const res = resolveIncomingDamage(this.hp, this.shield, incoming);
      if (tick.contactDamage > 0 && this.invulnMs <= 0) this.invulnMs = PLAYER_BASE.contactInvulnMs;
      this.hp = res.hp; this.shield = res.shield;
      if (res.hpLost > 0) {
        this.playerView.pulseHurt(); this.juice.onPlayerHurt();
        if (mods.hurtClearOn) this.enemies.clearBulletsInRadius(this.playerX, this.playerY, PASSIVE_MECHANIC_PARAMS.P24.onHurtClearRadiusPx);
      }
      this.audio.play('hurt');
      if (this.hp <= 0) { this.enterResult(false); return; }
    }

    this.syncVisualsAndHud(dt, move.x, move.y);
    this.ui.offscreenWarnings.update(this.enemies.getActiveTelegraphOrigins(this.telegraphOriginScratch), this.cameras.main.worldView, dtMs);
    const waveEnd = isWaveFinished(this.waveState, waveDef);
    if (waveEnd.finished) {
      if (!waveEnd.victory) { this.enterResult(false); return; }
      this.beginWaveClear(Boolean(waveDef.isBossWave));
    }
  }

  debugState(): DebugState {
    const formation = toFormationConfigs(this.slots, this.slotElements);
    return buildDebugState({
      phase: this.phase, wave: this.waveIndex + 1,
      remainingWaveMs: remainingWaveMs(this.waveState), waveDurationMs: this.waveState.durationMs,
      isBossWave: Boolean(V3_WAVES[this.waveIndex]?.isBossWave), starterChoices: this.starterChoices.map((c) => c.id),
      x: this.playerX, y: this.playerY, hp: this.hp, maxHp: this.maxHp, shield: this.shield, orbs: this.orbs,
      slots: this.slots, slotElements: this.slotElements, engine: this.engine, edges: analyzePentagonEdges(formation),
      kills: this.kills, annihilations: this.annihilations, enemies: this.enemies.count,
      pills: this.pills, ownedXinfa: this.ownedXinfa, shopOffers: this.shop.offers, muted: this.audio.isMuted,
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
  debugGrantOrbs(amount: number): void {
    this.orbs += amount; this.totalOrbsEarned += Math.max(0, amount);
    if (this.phase === 'shop') this.ui?.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1, undefined, undefined, this.currentMods().rerollDiscount, this.currentMods().reverseGenerate);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private attachUi(ui: UiScene): void {
    this.ui = ui; this.controls = new PlayerInput(this, ui.joystick);
    ui.hud.setMuted(this.audio.isMuted);
    ui.startOverlay.show(this.starterChoices, ELEMENTS_ORDER[Math.floor(this.rng() * ELEMENTS_ORDER.length)]);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private createAttackCallbacks(spirit: number, onKill: EnemyKillCallback): AttackCallbacks {
    return {
      onHit: (hit) => { this.audio.playHit(hit.pressure); this.juice.onHit(hit.x, hit.y, hit.dirX, hit.dirY, hit.colorHex, hit.colorCss, hit.damage, hit.pressure); },
      onKill,
      onTryAnnihilate: (batchId, hx, hy) => {
        const res = tryConsumeAnnihilation(this.engine, batchId, false);
        if (!res) return;
        this.annihilations += 1;
        this.attacks.triggerAnnihilationBlast(hx, hy, res.element, res.partnerElement, spirit, PLAYER_BASE.critRate, this.rng(), this.enemies, this.juice, this.audio, onKill);
      },
      onReleaseBatch: (batchId) => releaseAnnihilationBatch(this.engine, batchId),
    };
  }

  private pickStarter(defId: string, element: Element): void {
    if (this.phase !== 'starter' || !this.ui) return;
    this.slotElements[0] = element;
    this.slots = createStartingSlots(defId, element);
    resetWaveEngine(this.engine, toFormationConfigs(this.slots, this.slotElements), 0.15, 0);
    this.shop = createShopState(this.rng, 1, this.slots);
    this.ui.startOverlay.hide(); this.phase = 'combat'; this.ui.joystick.setEnabled(true);
    this.audio.play('buy'); this.bgm.playMode('battle'); this.syncVisualsAndHud(0, 0, 0);
  }

  private currentMods(): XinfaModifiers {
    const equipped = this.slots.filter((s) => s !== null).length;
    return computeXinfaModifiers(this.ownedXinfa, equipped, this.slots.length - equipped, this.maxHp > 0 ? this.hp / this.maxHp : 1, this.counters.standingMs >= PASSIVE_MECHANIC_PARAMS.P23.standStillThresholdMs, this.counters.movingMs >= PASSIVE_MECHANIC_PARAMS.P14.moveThresholdMs, this.counters.speedBuffMs > 0, this.counters.waveConvertedShield);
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
    if (BREAKTHROUGH_WAVES.has(clearedWave)) {
      this.phase = 'breakthrough'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
      this.ui?.breakthroughOverlay.show(clearedWave, rollBreakthroughChoices(this.rng, this.slots, this.ownedXinfa));
      this.syncVisualsAndHud(0, 0, 0);
      return;
    }
    this.enterShopAfterClear(clearedWave);
  }

  private enterShopAfterClear(clearedWave: number): void {
    this.phase = 'shop'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
    const mods = this.currentMods();
    openWaveShop(this.shop, this.rng, clearedWave + 1, this.slots, this.ownedXinfa, mods.freeRefreshPerWave);
    this.ui?.shopOverlay.show(this.shopContext(), clearedWave, mods.rerollDiscount, mods.reverseGenerate);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private startNextWave(): void {
    if (this.phase !== 'shop' || !this.ui) return;
    this.ui.shopOverlay.hide(); this.waveIndex += 1;
    this.waveState = createWaveState(V3_WAVES[this.waveIndex]);
    resetWaveEngine(this.engine, toFormationConfigs(this.slots, this.slotElements), 0.15, this.pills.agility * 0.06);
    resetWaveCounters(this.counters);
    this.playerX = ARENA.centerX; this.playerY = ARENA.centerY; this.shield = 0;
    this.playerView.setFollowPosition(this.playerX, this.playerY);
    this.cameras.main.centerOn(this.playerX, this.playerY - CAMERA_CONFIG.followOffsetY);
    this.phase = 'combat'; this.ui.joystick.setEnabled(true); this.bgm.playMode('battle');
    this.syncVisualsAndHud(0, 0, 0);
  }

  private enterResult(victory: boolean): void {
    this.phase = victory ? 'victory' : 'defeat'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
    this.waveVacuumMs = 0;
    this.juice.clear(); this.enemies.clearAll(); this.attacks.clearAll(); this.orbManager.clear(); this.ui?.offscreenWarnings.clear();
    this.ui?.startOverlay.hide(); this.ui?.breakthroughOverlay.hide(); this.ui?.shopOverlay.hide(); this.ui?.codexModal.hide();
    this.ui?.resultOverlay.show(victory, { wavesCleared: victory ? V3_WAVES.length : this.waveIndex, kills: this.kills, annihilations: this.annihilations, grandCycles: 0, totalOrbsEarned: this.totalOrbsEarned });
    this.syncVisualsAndHud(0, 0, 0);
  }

  private shopContext(): RunShopContext {
    return { slots: this.slots, ownedXinfa: this.ownedXinfa, orbs: this.orbs, hp: this.hp, maxHp: this.maxHp, pills: this.pills, shop: this.shop };
  }

  private applyShop(ctx: RunShopContext, toast?: string, pulseSlot?: number): void {
    this.orbs = ctx.orbs;
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i]) this.slotElements[i] = this.slots[i]!.element;
    const mods = this.currentMods();
    this.maxHp = computePlayerStats(this.pills, mods).maxHp;
    this.hp = Math.min(this.maxHp, ctx.hp);
    this.ui?.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1, toast, pulseSlot, mods.rerollDiscount, mods.reverseGenerate);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private syncVisualsAndHud(dt: number, moveX: number, moveY: number): void {
    const formation = toFormationConfigs(this.slots, this.slotElements);
    const edges = analyzePentagonEdges(formation);
    const totalPressure = this.engine.slots.reduce((sum, s) => sum + s.pressure, 0);
    this.playerView.sync(this.playerX, this.playerY, totalPressure, this.invulnMs, this.shield, formation, this.engine, edges, dt, moveX, moveY);
    const waveDef = V3_WAVES[this.waveIndex];
    this.ui?.hud.update({
      wave: this.waveIndex + 1, totalWaves: V3_WAVES.length, realmName: waveDef.realmName,
      remainingWaveMs: remainingWaveMs(this.waveState), isBossWave: Boolean(waveDef.isBossWave),
      hp: this.hp, maxHp: this.maxHp, shield: this.shield, orbs: this.orbs, xinfaCount: countOwnedXinfa(this.ownedXinfa),
      maxPressure: ENGINE_PARAMS.defaultMaxPressure, slots: this.slots, slotRuntimes: this.engine.slots, edges,
    });
  }
}
