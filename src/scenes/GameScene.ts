import Phaser from 'phaser';
import { ARENA, WORLD_HEIGHT, WORLD_WIDTH } from '../config/arena';
import { CAMERA_CONFIG } from '../config/display';
import { LIMITS } from '../config/limits';
import { createStartingSlots } from '../data/artifacts';
import { ELEMENTS_ORDER } from '../data/elements';
import { PASSIVE_MECHANIC_PARAMS } from '../data/passiveParams';
import { PLAYER_BASE, SHOP_PARAMS } from '../data/shop';
import type { ArtifactDef, Element, GamePhase, PillKind, SlotArtifact } from '../data/types';
import { BREAKTHROUGH_WAVES, MVP_WAVES } from '../data/waves';
import { AttackManager } from '../game/AttackManager';
import type { AttackCallbacks, ShieldGrant } from '../game/AttackTypes';
import { AudioFx } from '../game/AudioFx';
import { BgmPlayer } from '../game/BgmPlayer';
import { createShopCallbacks, handleBurnDeathSplash, handleEnemyCollide, handleRodDeathBlast, handleWallCrash, triggerBatchAnnihilationFx } from '../game/CombatHelper';
import { createWaveCounters, processClearedBullets, processOrbPickups, processWaveHeal, resetWaveCounters, triggerS12BreakShock, type WaveCombatCounters } from '../game/CombatRuntime';
import { EnemyManager, type EnemyKillCallback } from '../game/EnemyManager';
import { JuiceSystem } from '../game/JuiceSystem';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { PlayerView } from '../game/PlayerView';
import { buildDebugState, type DebugState } from '../game/RunDebug';
import { clampToArena } from '../systems/arena';
import { resolveIncomingDamage } from '../systems/combat';
import { createCycleState, isGrandCycle, releaseBatchEntity, resetWaveCycle, stepCycle, type CycleState } from '../systems/cycle';
import { createRng, type Rng } from '../systems/rng';
import { createShopState, openWaveShop, rollBreakthroughChoices, rollStarterChoices, type RunShopContext, type ShopState } from '../systems/shop';
import { computePlayerStats, createPillCounts, type PlayerStats } from '../systems/stats';
import { createWaveState, isWaveFinished, remainingWaveEnemies, stepWaveSpawns, type WaveState } from '../systems/wave';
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
  private shieldLockMs = 0;
  private orbs: number = SHOP_PARAMS.startingOrbs;
  private invulnMs = 0;
  private kills = 0;
  private annihilations = 0;
  private grandCycles = 0;
  private totalOrbsEarned: number = SHOP_PARAMS.startingOrbs;
  private counters: WaveCombatCounters = createWaveCounters();
  private readonly telegraphOriginScratch: { x: number; y: number }[] = [];

  private starterChoices: ArtifactDef[] = [];
  private slots: (SlotArtifact | null)[] = [];
  private pills: Record<PillKind, number> = createPillCounts();
  private ownedXinfa: Record<string, number> = {};
  private cycle!: CycleState;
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
    this.slots = [null, null, null, null, null];
    const stats = computePlayerStats(this.pills, this.currentMods());
    this.maxHp = stats.maxHp; this.hp = stats.maxHp;
    this.shield = 0; this.shieldLockMs = 0;
    this.orbs = SHOP_PARAMS.startingOrbs; this.invulnMs = 0;
    this.kills = 0; this.annihilations = 0; this.grandCycles = 0;
    this.totalOrbsEarned = SHOP_PARAMS.startingOrbs;
    resetWaveCounters(this.counters);
    this.starterChoices = rollStarterChoices(this.rng);
    this.cycle = createCycleState();
    this.waveState = createWaveState(MVP_WAVES[0]);
    this.shop = createShopState(this.rng, 1, this.slots);
    this.controls = null;
    this.ui = null;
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
    const mods = this.currentMods();
    const stats = computePlayerStats(this.pills, mods);
    if (this.invulnMs > 0) this.invulnMs = Math.max(0, this.invulnMs - dtMs);
    if (this.shieldLockMs > 0) this.shieldLockMs = Math.max(0, this.shieldLockMs - dtMs);
    if (this.counters.speedBuffMs > 0 && (this.counters.speedBuffMs -= dtMs) <= 0) {
      this.counters.speedBuffMs = 0; this.counters.speedBuffRatio = 0;
    }
    if ((this.counters.p18SecTimerMs += dtMs) >= 1000) {
      this.counters.p18SecTimerMs = 0; this.counters.p18ArrowsThisSec = 0;
    }

    const move = this.controls.vector;
    const isMoving = Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05;
    if (isMoving) { this.counters.movingMs += dtMs; this.counters.standingMs = 0; }
    else { this.counters.movingMs = 0; this.counters.standingMs += dtMs; }

    const speedTotal = stats.moveSpeed * (1 + this.counters.speedBuffRatio);
    if (move.x !== 0 || move.y !== 0) {
      const next = clampToArena(this.playerX + move.x * speedTotal * dt, this.playerY + move.y * speedTotal * dt, PLAYER_BASE.radius, ARENA);
      this.playerX = next.x; this.playerY = next.y;
    }
    const ptr = this.input.activePointer;
    if (this.ui.joystick.isActive && isMoving) this.cursorAngle = Math.atan2(move.y, move.x);
    else if (ptr && (ptr.x !== 0 || ptr.y !== 0)) {
      const wp = this.cameras.main.getWorldPoint(ptr.x, ptr.y);
      this.cursorAngle = Phaser.Math.Angle.Between(this.playerX, this.playerY, wp.x, wp.y);
    } else if (isMoving) this.cursorAngle = Math.atan2(move.y, move.x);

    const waveDef = MVP_WAVES[this.waveIndex];
    for (const kind of stepWaveSpawns(this.waveState, waveDef, dtMs, this.enemies.count, LIMITS.maxEnemies)) {
      this.enemies.spawn(kind, waveDef.hpMultiplier, this.rng, mods.greedyEnemyHpMul);
    }

    const hasRodDeath = this.slots.some((s) => s?.defId === 'S07' && s.tier >= 4);
    const onKill: EnemyKillCallback = (kx, ky, orbVal, colorHex, isElite, wasBurning, enemy) => {
      this.kills += 1; this.audio.playKill(isElite); this.juice.onKill(kx, ky, colorHex, isElite);
      const rawOrb = orbVal * waveDef.orbMultiplier * mods.greedyOrbMul;
      const dropVal = Math.floor(rawOrb) + (this.rng() < (rawOrb % 1) ? 1 : 0);
      if (dropVal > 0) this.orbManager.spawn(kx, ky, dropVal);
      if (wasBurning) handleBurnDeathSplash(kx, ky, stats.spiritPower, this.enemies, this.attacks, onKill);
      if (hasRodDeath && enemy.status.lightningRodMs > 0) handleRodDeathBlast(enemy, stats.spiritPower, this.enemies, this.attacks, onKill);
    };

    const attackCb = this.createAttackCallbacks(stats, mods, onKill);
    const cycleRes = stepCycle(this.cycle, this.slots, dtMs, stats.rotationSpeedMul, this.waveIndex + 1, mods);
    for (const cast of cycleRes.casts) {
      this.playerView.pulseCast(cast.slotIndex); this.audio.playCast(cast.pressure);
      this.attacks.executeCast(cast, this.playerX, this.playerY, this.cursorAngle, stats.spiritPower, stats.damageMul, PLAYER_BASE.critRate, PLAYER_BASE.critMult, mods, this.enemies, attackCb, () => this.shield, (v) => { this.shield = v; });
    }
    for (const rev of cycleRes.revolutions) {
      if (rev.isGrandCycle) this.grandCycles += 1;
      if (rev.reversedDirection) {
        const clr = this.enemies.clearBulletsInRadius(this.playerX, this.playerY, PASSIVE_MECHANIC_PARAMS.P07.reverseClearRadiusPx);
        if (clr > 0) attackCb.onBulletCleared(this.playerX, this.playerY, clr);
      }
    }

    this.attacks.update(dtMs, this.playerX, this.playerY, this.hp >= this.maxHp, this.counters.movingMs, stats.pickupRadius, mods, this.enemies, attackCb, () => this.shield, (v) => { this.shield = v; });
    const tick = this.enemies.update(dtMs, dt, this.playerX, this.playerY, PLAYER_BASE.radius, stats.spiritPower, mods.greedyEnemySpeedMul, waveDef.damageMultiplier, {
      onKill,
      onWallHit: (e) => handleWallCrash(e, stats.spiritPower, mods, this.enemies, this.attacks, onKill, (ox, oy, val) => this.orbManager.spawn(ox, oy, val)),
      onEnemyCollide: (a, b) => handleEnemyCollide(a, b, stats.spiritPower, mods, this.enemies, this.attacks, onKill),
    });

    const gained = this.orbManager.update(dt, this.playerX, this.playerY, stats.pickupRadius);
    if (gained > 0) {
      this.orbs += gained; this.totalOrbsEarned += gained; this.audio.playOrb();
      processOrbPickups(gained, this.ownedXinfa.P29 ?? 0, this.playerX, this.playerY, this.cursorAngle, this.counters, this.cycle, stats, mods, this.attacks, this.enemies);
    }

    const incoming = tick.bulletDamage + (this.invulnMs <= 0 ? tick.contactDamage : 0);
    if (incoming > 0) {
      const res = resolveIncomingDamage(this.hp, this.shield, incoming);
      if (tick.contactDamage > 0 && this.invulnMs <= 0) this.invulnMs = PLAYER_BASE.contactInvulnMs;
      this.hp = res.hp; this.shield = res.shield;
      if (res.shieldBroken) {
        this.shieldLockMs = LIMITS.shieldBreakLockMs;
        if (this.slots.some((s) => s?.defId === 'S12' && s.tier >= 3)) triggerS12BreakShock(this.playerX, this.playerY, stats.spiritPower, this.enemies, this.attacks, onKill);
      }
      if (res.hpLost > 0) {
        this.playerView.pulseHurt(); this.juice.onPlayerHurt();
        if (mods.hurtClearOn) this.enemies.clearBulletsInRadius(this.playerX, this.playerY, PASSIVE_MECHANIC_PARAMS.P24.onHurtClearRadiusPx);
      }
      this.audio.play('hurt');
      if (this.hp <= 0) { this.enterResult(false); return; }
    }

    this.syncVisualsAndHud(dt, move.x, move.y);
    this.ui.offscreenWarnings.update(this.enemies.getActiveTelegraphOrigins(this.telegraphOriginScratch), this.cameras.main.worldView, dtMs);
    if (isWaveFinished(this.waveState, this.enemies.count)) this.completeCurrentWave();
  }

  debugState(): DebugState {
    return buildDebugState({
      phase: this.phase, wave: this.waveIndex + 1, remainingEnemies: remainingWaveEnemies(this.waveState, this.enemies.count),
      totalEnemies: this.waveState.totalEnemies, starterChoices: this.starterChoices.map((c) => c.id),
      x: this.playerX, y: this.playerY, hp: this.hp, maxHp: this.maxHp, shield: this.shield,
      orbs: this.orbs, pressure: this.cycle.pressure, cursor: this.cycle.cursor, slots: this.slots,
      kills: this.kills, annihilations: this.annihilations, grandCycles: this.grandCycles,
      enemies: this.enemies.count, pills: this.pills, ownedXinfa: this.ownedXinfa,
      shopOffers: this.shop.offers, muted: this.audio.isMuted,
    });
  }

  debugFinishWave(): void { if (this.phase === 'combat') this.completeCurrentWave(); }
  debugKillPlayer(): void { if (this.phase === 'combat') { this.hp = 0; this.enterResult(false); } }
  debugGrantOrbs(amount: number): void {
    this.orbs += amount; this.totalOrbsEarned += Math.max(0, amount);
    if (this.phase === 'shop') this.ui?.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1, undefined, undefined, this.currentMods().rerollDiscount, this.currentMods().reverseGenerate);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private attachUi(ui: UiScene): void {
    this.ui = ui;
    this.controls = new PlayerInput(this, ui.joystick);
    ui.hud.setMuted(this.audio.isMuted);
    const randomEl = ELEMENTS_ORDER[Math.floor(this.rng() * ELEMENTS_ORDER.length)];
    ui.startOverlay.show(this.starterChoices, randomEl);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private createAttackCallbacks(stats: PlayerStats, mods: XinfaModifiers, onKill: EnemyKillCallback): AttackCallbacks {
    const doHeal = (amt: number, credit?: boolean): void => {
      this.hp = processWaveHeal(this.hp, this.maxHp, amt, Boolean(credit), this.playerX, this.playerY, this.cursorAngle, this.counters, stats, mods, this.attacks, this.enemies);
    };
    return {
      onHit: (hit) => { this.audio.playHit(hit.pressure); this.juice.onHit(hit.x, hit.y, hit.dirX, hit.dirY, hit.colorHex, hit.colorCss, hit.damage, hit.pressure); },
      onKill,
      onAnnihilateBatch: (batchId, ax, ay) => {
        const hit = triggerBatchAnnihilationFx(batchId, ax, ay, stats.spiritPower, stats.damageMul, mods, {
          cycle: this.cycle, enemies: this.enemies, attacks: this.attacks, juice: this.juice, audio: this.audio,
          getHp: () => this.hp, getMaxHp: () => this.maxHp,
          onBloodSacrifice: (cost) => { this.hp = Math.max(1, this.hp - cost); },
          onHeal: doHeal, onAddShield: (amt) => this.addShield({ amount: amt }, stats.shieldCap, mods),
          onBulletCleared: (_bx, _by, cnt) => processClearedBullets(cnt, this.playerX, this.playerY, this.counters, stats, mods, this.attacks, this.enemies),
          onKill,
        });
        if (hit) this.annihilations += 1;
      },
      onReleaseBatchEntity: (batchId) => releaseBatchEntity(this.cycle, batchId),
      onHeal: doHeal,
      onAddShield: (grant) => this.addShield(grant, stats.shieldCap, mods),
      onBulletCleared: (_bx, _by, cnt) => processClearedBullets(cnt, this.playerX, this.playerY, this.counters, stats, mods, this.attacks, this.enemies),
      onWhiff: () => { if (mods.whiffBoostOn) this.cycle.whiffBoostPending = true; },
      onApplySpeedBuff: (ratio, ms) => { this.counters.speedBuffRatio = Math.max(this.counters.speedBuffRatio, ratio); this.counters.speedBuffMs = Math.max(this.counters.speedBuffMs, ms); },
    };
  }

  private addShield(grant: ShieldGrant, shieldCap: number, mods: XinfaModifiers): void {
    if (mods.shieldZeroed) { this.counters.waveConvertedShield += grant.amount; return; }
    if (this.shieldLockMs > 0) return;
    this.shield = Math.min(shieldCap, this.shield + grant.amount);
  }

  private pickStarter(defId: string, element: Element): void {
    if (this.phase !== 'starter' || !this.ui) return;
    this.slots = createStartingSlots(defId, element);
    this.shop = createShopState(this.rng, 1, this.slots);
    this.ui.startOverlay.hide(); this.phase = 'combat'; this.ui.joystick.setEnabled(true);
    this.audio.play('buy'); this.bgm.playMode('battle'); this.syncVisualsAndHud(0, 0, 0);
  }

  private currentMods(): XinfaModifiers {
    const equipped = this.slots.filter((s) => s !== null).length;
    const empty = this.slots.length - equipped;
    return computeXinfaModifiers(this.ownedXinfa, equipped, empty, this.maxHp > 0 ? this.hp / this.maxHp : 1, this.counters.standingMs >= PASSIVE_MECHANIC_PARAMS.P23.standStillThresholdMs, this.counters.movingMs >= PASSIVE_MECHANIC_PARAMS.P14.moveThresholdMs, this.counters.speedBuffMs > 0, this.counters.waveConvertedShield);
  }

  private toggleMute(): void { const n = !this.audio.isMuted; this.audio.setMuted(n); this.bgm.setMuted(n); this.ui?.hud.setMuted(n); }

  private completeCurrentWave(): void {
    const leftover = this.orbManager.collectAllOnWaveEnd();
    this.orbs += leftover; this.totalOrbsEarned += leftover;
    this.shield = 0; this.shieldLockMs = 0;
    this.juice.clear(); this.enemies.clearAll(); this.attacks.clearAll(); this.ui?.offscreenWarnings.clear();
    this.audio.play('waveClear');
    const clearedWave = this.waveIndex + 1;
    if (this.waveIndex >= MVP_WAVES.length - 1) { this.enterResult(true); return; }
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
    this.waveState = createWaveState(MVP_WAVES[this.waveIndex]);
    resetWaveCycle(this.cycle); resetWaveCounters(this.counters);
    this.playerX = ARENA.centerX; this.playerY = ARENA.centerY; this.shield = 0; this.shieldLockMs = 0;
    this.playerView.setFollowPosition(this.playerX, this.playerY);
    this.cameras.main.centerOn(this.playerX, this.playerY - CAMERA_CONFIG.followOffsetY);
    this.phase = 'combat'; this.ui.joystick.setEnabled(true); this.bgm.playMode('battle');
    this.syncVisualsAndHud(0, 0, 0);
  }

  private enterResult(victory: boolean): void {
    this.phase = victory ? 'victory' : 'defeat'; this.ui?.joystick.setEnabled(false); this.bgm.playMode('shop');
    this.juice.clear(); this.enemies.clearAll(); this.attacks.clearAll(); this.orbManager.clear(); this.ui?.offscreenWarnings.clear();
    this.ui?.startOverlay.hide(); this.ui?.breakthroughOverlay.hide(); this.ui?.shopOverlay.hide(); this.ui?.codexModal.hide();
    this.ui?.resultOverlay.show(victory, { wavesCleared: victory ? MVP_WAVES.length : this.waveIndex, kills: this.kills, annihilations: this.annihilations, grandCycles: this.grandCycles, totalOrbsEarned: this.totalOrbsEarned });
    this.syncVisualsAndHud(0, 0, 0);
  }

  private shopContext(): RunShopContext {
    return { slots: this.slots, ownedXinfa: this.ownedXinfa, orbs: this.orbs, hp: this.hp, maxHp: this.maxHp, pills: this.pills, shop: this.shop };
  }

  private applyShop(ctx: RunShopContext, toast?: string, pulseSlot?: number): void {
    this.orbs = ctx.orbs;
    const mods = this.currentMods();
    this.maxHp = computePlayerStats(this.pills, mods).maxHp;
    this.hp = Math.min(this.maxHp, ctx.hp);
    this.ui?.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1, toast, pulseSlot, mods.rerollDiscount, mods.reverseGenerate);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private syncVisualsAndHud(dt: number, moveX: number, moveY: number): void {
    this.playerView.sync(this.playerX, this.playerY, this.cycle.pressure, this.cycle.cursor, this.invulnMs, this.shield, false, this.slots, dt, moveX, moveY);
    const waveDef = MVP_WAVES[this.waveIndex];
    this.ui?.hud.update({
      wave: this.waveIndex + 1, totalWaves: MVP_WAVES.length, realmName: waveDef.realmName,
      remainingEnemies: remainingWaveEnemies(this.waveState, this.enemies.count), totalEnemies: this.waveState.totalEnemies,
      hp: this.hp, maxHp: this.maxHp, shield: this.shield, orbs: this.orbs, xinfaCount: countOwnedXinfa(this.ownedXinfa),
      pressure: this.cycle.pressure, grandCycle: isGrandCycle(this.slots, this.currentMods().reverseGenerate),
      cursor: this.cycle.cursor, slots: this.slots,
    });
  }
}
