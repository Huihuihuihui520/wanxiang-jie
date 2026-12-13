import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { GAME_HEIGHT } from '../config/display';
import { LIMITS } from '../config/limits';
import { createStartingSlots } from '../data/artifacts';
import { ELEMENTS_ORDER } from '../data/elements';
import { PLAYER_BASE, SHOP_PARAMS } from '../data/shop';
import type { ArtifactDef, Element, GamePhase, PillKind, SlotArtifact } from '../data/types';
import { MVP_WAVES } from '../data/waves';
import { AttackManager, type AttackCallbacks } from '../game/AttackManager';
import { AudioFx } from '../game/AudioFx';
import { BgmPlayer } from '../game/BgmPlayer';
import { createShopCallbacks, handleBurnDeathSplash, handleShieldBreakShockwave, triggerElementAnnihilation } from '../game/CombatHelper';
import { EnemyManager, type EnemyKillCallback } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { Hud } from '../game/Hud';
import { JuiceSystem } from '../game/JuiceSystem';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { PlayerView } from '../game/PlayerView';
import { ResultOverlay } from '../game/ResultOverlay';
import { buildDebugState, type DebugState } from '../game/RunDebug';
import { ShopOverlay } from '../game/ShopOverlay';
import { StartOverlay } from '../game/StartOverlay';
import { clampToArena } from '../systems/arena';
import { resolveHeal, resolveIncomingDamage } from '../systems/combat';
import { createCycleState, isGrandCycle, resetWaveCycle, stepCycle, type CycleState } from '../systems/cycle';
import { createRng, type Rng } from '../systems/rng';
import { createShopState, openWaveShop, rollStarterChoices, type RunShopContext, type ShopState } from '../systems/shop';
import { computePlayerStats, createPillCounts } from '../systems/stats';
import { createWaveState, isWaveFinished, remainingWaveEnemies, stepWaveSpawns, type WaveState } from '../systems/wave';
import { calcWaveInterest, computeXinfaModifiers, countOwnedXinfa, type XinfaModifiers } from '../systems/xinfa';

const MAX_DELTA_MS = 50;
export type { DebugState };

// 横屏主场景：开局三选一择法、12 功法 × 五行词条 × 无上限心法、固定刷怪清场过波
export class GameScene extends Phaser.Scene {
  private rng!: Rng;
  private phase: GamePhase = 'starter';
  private waveIndex = 0;
  private playerX: number = ARENA.centerX;
  private playerY: number = ARENA.centerY;
  private hp: number = PLAYER_BASE.maxHp;
  private maxHp: number = PLAYER_BASE.maxHp;
  private shield = 0;
  private mysticShieldSlot = -1;
  private mysticDeflect = false;
  private mysticBreakShockwave = false;
  private orbs: number = SHOP_PARAMS.startingOrbs;
  private orbHealCounter = 0;
  private invulnMs = 0;
  private kills = 0;
  private annihilations = 0;
  private grandCycles = 0;
  private totalOrbsEarned: number = SHOP_PARAMS.startingOrbs;

  private starterChoices: ArtifactDef[] = [];
  private slots: (SlotArtifact | null)[] = [];
  private pills: Record<PillKind, number> = createPillCounts();
  private ownedXinfa: Record<string, number> = {};
  private cycle!: CycleState;
  private waveState!: WaveState;
  private shop!: ShopState;

  private playerView!: PlayerView;
  private hud!: Hud;
  private audio!: AudioFx;
  private bgm!: BgmPlayer;
  private juice!: JuiceSystem;
  private orbManager!: OrbManager;
  private enemies!: EnemyManager;
  private attacks!: AttackManager;
  private startOverlay!: StartOverlay;
  private shopOverlay!: ShopOverlay;
  private resultOverlay!: ResultOverlay;
  private joystick!: FloatingJoystick;
  private controls!: PlayerInput;

  constructor() { super('GameScene'); }

  init(): void {
    this.rng = createRng(20261213);
    this.phase = 'starter';
    this.waveIndex = 0;
    this.playerX = ARENA.centerX;
    this.playerY = ARENA.centerY;
    this.pills = createPillCounts();
    this.ownedXinfa = {};
    const stats = computePlayerStats(this.pills, this.currentMods());
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.shield = 0;
    this.mysticShieldSlot = -1;
    this.mysticDeflect = false;
    this.mysticBreakShockwave = false;
    this.orbs = SHOP_PARAMS.startingOrbs;
    this.orbHealCounter = 0;
    this.invulnMs = 0;
    this.kills = 0;
    this.annihilations = 0;
    this.grandCycles = 0;
    this.totalOrbsEarned = SHOP_PARAMS.startingOrbs;
    this.starterChoices = rollStarterChoices(this.rng);
    this.slots = [null, null, null, null, null];
    this.cycle = createCycleState();
    this.waveState = createWaveState(MVP_WAVES[0]);
    this.shop = createShopState(this.rng, 1, this.slots);
  }

  create(): void {
    this.playerView = new PlayerView(this);
    this.audio = new AudioFx();
    this.bgm = new BgmPlayer(this);
    this.hud = new Hud(this, () => this.toggleMute());
    this.juice = new JuiceSystem(this);
    this.orbManager = new OrbManager(this);
    this.enemies = new EnemyManager(this);
    this.attacks = new AttackManager(this);

    this.startOverlay = new StartOverlay(this, (defId, element) => this.pickStarter(defId, element));
    this.shopOverlay = new ShopOverlay(
      this,
      createShopCallbacks({
        getCtx: () => this.shopContext(),
        getWave: () => this.waveIndex + 1,
        getRng: () => this.rng,
        audio: this.audio,
        onApply: (ctx) => this.applyShop(ctx),
        onRefreshOnly: (ctx) => this.shopOverlay.refresh(ctx, this.waveIndex + 1),
        onNextWave: () => this.startNextWave(),
      }),
    );

    this.resultOverlay = new ResultOverlay(this, () => this.scene.restart());
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.controls = new PlayerInput(this, this.joystick);
    this.joystick.setEnabled(false);

    this.events.once('shutdown', () => {
      this.bgm.destroy();
      this.audio.destroy();
      this.juice.clear();
      this.enemies.clearAll();
      this.attacks.clearAll();
      this.orbManager.clear();
    });

    const randomEl = ELEMENTS_ORDER[Math.floor(this.rng() * ELEMENTS_ORDER.length)];
    this.startOverlay.show(this.starterChoices, randomEl);
    this.syncVisualsAndHud(0, 0, 0);
  }

  update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    this.juice.update(dtMs);
    if (this.phase !== 'combat' || this.juice.inHitstop) return;

    const dt = dtMs / 1000;
    const mods = this.currentMods();
    const stats = computePlayerStats(this.pills, mods);
    if (this.invulnMs > 0) this.invulnMs = Math.max(0, this.invulnMs - dtMs);

    const move = this.controls.vector;
    if (move.x !== 0 || move.y !== 0) {
      const next = clampToArena(this.playerX + move.x * stats.moveSpeed * dt, this.playerY + move.y * stats.moveSpeed * dt, PLAYER_BASE.radius, ARENA);
      this.playerX = next.x;
      this.playerY = next.y;
    }

    const waveDef = MVP_WAVES[this.waveIndex];
    for (const kind of stepWaveSpawns(this.waveState, waveDef, dtMs, this.enemies.count, LIMITS.maxEnemies)) {
      this.enemies.spawn(kind, waveDef.hpMultiplier, this.rng);
    }

    const onKill: EnemyKillCallback = (kx, ky, orbVal, colorHex, isElite, wasBurning) => {
      this.kills += 1;
      this.audio.playKill(isElite);
      this.juice.onKill(kx, ky, colorHex, isElite);
      this.orbManager.spawn(kx, ky, orbVal);
      if (wasBurning) handleBurnDeathSplash(kx, ky, stats.damageMul, mods, { enemies: this.enemies, attacks: this.attacks, onKill });
    };

    const attackCb: AttackCallbacks = {
      onHit: (hit) => {
        this.audio.playHit(hit.pressure);
        this.juice.onHit(hit.x, hit.y, hit.dirX, hit.dirY, hit.colorHex, hit.colorCss, hit.damage, hit.pressure);
      },
      onKill,
      onAnnihilate: (ax, ay, el) => {
        const hit = triggerElementAnnihilation(el, ax, ay, stats.damageMul, mods, {
          cycle: this.cycle, enemies: this.enemies, attacks: this.attacks, juice: this.juice, audio: this.audio,
          onHeal: (amt) => this.applyHeal(amt, false, stats.shieldCap),
          onAddShield: (amt) => { this.shield = Math.min(stats.shieldCap, this.shield + amt); },
          onKill,
        });
        if (hit) this.annihilations += 1;
      },
      onHeal: (amt, overhealToShield) => this.applyHeal(amt, Boolean(overhealToShield), stats.shieldCap),
      onAddShield: (grant) => {
        this.shield = Math.min(stats.shieldCap, this.shield + grant.amount);
        if (grant.fromMystic && grant.slotIndex !== undefined) {
          this.mysticShieldSlot = grant.slotIndex;
          this.mysticDeflect = Boolean(grant.deflectBullets);
          this.mysticBreakShockwave = Boolean(grant.breakShockwave);
        }
      },
      onBulletCleared: () => {},
    };

    const cycleRes = stepCycle(this.cycle, this.slots, dtMs, stats.rotationSpeedMul, mods.extraPressureDamage, mods.controlAoeExtra);
    for (const cast of cycleRes.casts) {
      if (cast.slotIndex === this.mysticShieldSlot) {
        this.mysticDeflect = false;
        this.mysticBreakShockwave = false;
        if (cast.defId !== 'mystic_shield') this.shield = 0;
      }
      if (cast.relation === 'generate' && mods.generateShield > 0) {
        this.shield = Math.min(stats.shieldCap, this.shield + mods.generateShield);
      }
      this.playerView.pulseCast(cast.slotIndex);
      this.audio.playCast(cast.pressure);
      this.attacks.executeCast(cast, this.playerX, this.playerY, stats.damageMul, mods, this.enemies, attackCb);
    }
    for (const rev of cycleRes.revolutions) {
      if (rev.isGrandCycle) {
        this.grandCycles += 1;
        if (mods.grandCycleHeal > 0) this.applyHeal(mods.grandCycleHeal, false, stats.shieldCap);
      }
    }

    if (this.mysticDeflect && this.shield > 0) {
      this.enemies.clearBulletsInRadius(this.playerX, this.playerY, PLAYER_BASE.radius + 24);
    }

    this.attacks.update(dtMs, dt, this.playerX, this.playerY, stats.pickupRadius, mods, this.enemies, attackCb);
    const tick = this.enemies.update(dtMs, dt, this.playerX, this.playerY, PLAYER_BASE.radius, onKill);

    const gained = this.orbManager.update(dt, this.playerX, this.playerY, stats.pickupRadius);
    if (gained > 0) {
      this.orbs += gained;
      this.totalOrbsEarned += gained;
      this.audio.playOrb();
      if (mods.orbHealEvery > 0) {
        this.orbHealCounter += gained;
        while (this.orbHealCounter >= mods.orbHealEvery) {
          this.orbHealCounter -= mods.orbHealEvery;
          this.applyHeal(Math.round(2 * mods.healMul), false, stats.shieldCap);
        }
      }
    }

    const incoming = tick.bulletDamage + (this.invulnMs <= 0 ? tick.contactDamage : 0);
    if (incoming > 0) {
      const res = resolveIncomingDamage(this.hp, this.shield, incoming, mods.flatArmor, mods.extraDamageTaken, this.rng(), mods.dodgeChance);
      if (tick.contactDamage > 0 && this.invulnMs <= 0) this.invulnMs = PLAYER_BASE.contactInvulnMs;
      if (!res.dodged) {
        this.hp = res.hp; this.shield = res.shield;
        if (res.shieldBroken && this.mysticBreakShockwave) {
          this.mysticBreakShockwave = false; this.mysticDeflect = false;
          handleShieldBreakShockwave(this.playerX, this.playerY, stats.damageMul, mods, { enemies: this.enemies, attacks: this.attacks, juice: this.juice, onKill });
        }
        if (res.hpLost > 0) { this.playerView.pulseHurt(); this.juice.onPlayerHurt(); }
        this.audio.play('hurt');
        if (this.hp <= 0) { this.enterResult(false); return; }
      }
    }

    this.syncVisualsAndHud(dt, move.x, move.y);
    if (isWaveFinished(this.waveState, this.enemies.count)) this.completeCurrentWave();
  }

  debugState(): DebugState {
    return buildDebugState({
      phase: this.phase, wave: this.waveIndex + 1,
      remainingEnemies: remainingWaveEnemies(this.waveState, this.enemies.count),
      totalEnemies: this.waveState.totalEnemies,
      starterChoices: this.starterChoices.map((c) => c.id),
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
    this.orbs += amount;
    this.totalOrbsEarned += Math.max(0, amount);
    if (this.phase === 'shop') this.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private pickStarter(defId: string, element: Element): void {
    if (this.phase !== 'starter') return;
    this.slots = createStartingSlots(defId, element);
    this.shop = createShopState(this.rng, 1, this.slots);
    this.startOverlay.hide();
    this.phase = 'combat';
    this.joystick.setEnabled(true);
    this.audio.play('buy');
    this.bgm.playMode('battle');
    this.syncVisualsAndHud(0, 0, 0);
  }

  private currentMods(): XinfaModifiers {
    const equippedCount = this.slots.filter((s) => s !== null).length;
    const hpRatio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    return computeXinfaModifiers(this.ownedXinfa, equippedCount, hpRatio);
  }

  private applyHeal(amount: number, overhealToShield: boolean, shieldCap: number): void {
    const res = resolveHeal(this.hp, this.maxHp, this.shield, shieldCap, amount, overhealToShield);
    this.hp = res.hp; this.shield = res.shield;
  }

  private toggleMute(): void {
    const next = !this.audio.isMuted;
    this.audio.setMuted(next); this.bgm.setMuted(next); this.hud.setMuted(next);
  }

  private completeCurrentWave(): void {
    const leftover = this.orbManager.collectAllOnWaveEnd();
    const interest = calcWaveInterest(this.orbs + leftover, this.currentMods());
    this.orbs += leftover + interest;
    this.totalOrbsEarned += leftover + interest;
    this.shield = 0; this.mysticShieldSlot = -1; this.mysticDeflect = false; this.mysticBreakShockwave = false;
    this.juice.clear(); this.enemies.clearAll(); this.attacks.clearAll();
    this.audio.play('waveClear');

    if (this.waveIndex >= MVP_WAVES.length - 1) { this.enterResult(true); return; }
    this.phase = 'shop';
    this.joystick.setEnabled(false);
    this.bgm.playMode('shop');
    openWaveShop(this.shop, this.rng, this.waveIndex + 2, this.slots, this.ownedXinfa);
    this.shopOverlay.show(this.shopContext(), this.waveIndex + 1);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private startNextWave(): void {
    if (this.phase !== 'shop') return;
    this.shopOverlay.hide();
    this.waveIndex += 1;
    this.waveState = createWaveState(MVP_WAVES[this.waveIndex]);
    resetWaveCycle(this.cycle);
    this.playerX = ARENA.centerX; this.playerY = ARENA.centerY;
    this.shield = 0; this.mysticShieldSlot = -1; this.mysticDeflect = false; this.mysticBreakShockwave = false;
    this.orbHealCounter = 0;
    this.phase = 'combat';
    this.joystick.setEnabled(true);
    this.bgm.playMode('battle');
    this.syncVisualsAndHud(0, 0, 0);
  }

  private enterResult(victory: boolean): void {
    this.phase = victory ? 'victory' : 'defeat';
    this.joystick.setEnabled(false); this.bgm.playMode('shop');
    this.juice.clear(); this.enemies.clearAll(); this.attacks.clearAll(); this.orbManager.clear();
    this.startOverlay.hide(); this.shopOverlay.hide();
    this.resultOverlay.show(victory, {
      wavesCleared: victory ? MVP_WAVES.length : this.waveIndex,
      kills: this.kills, annihilations: this.annihilations,
      grandCycles: this.grandCycles, totalOrbsEarned: this.totalOrbsEarned,
    });
    this.syncVisualsAndHud(0, 0, 0);
  }

  private shopContext(): RunShopContext {
    return { slots: this.slots, ownedXinfa: this.ownedXinfa, orbs: this.orbs, hp: this.hp, maxHp: this.maxHp, pills: this.pills, shop: this.shop };
  }

  private applyShop(ctx: RunShopContext): void {
    this.orbs = ctx.orbs;
    this.maxHp = computePlayerStats(this.pills, this.currentMods()).maxHp;
    this.hp = Math.min(this.maxHp, ctx.hp);
    this.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private syncVisualsAndHud(dt: number, moveX: number, moveY: number): void {
    this.playerView.sync(this.playerX, this.playerY, this.cycle.pressure, this.cycle.cursor, this.invulnMs, this.shield, this.mysticDeflect, this.slots, dt, moveX, moveY);
    const waveDef = MVP_WAVES[this.waveIndex];
    this.hud.update({
      wave: this.waveIndex + 1, totalWaves: MVP_WAVES.length, realmName: waveDef.realmName,
      remainingEnemies: remainingWaveEnemies(this.waveState, this.enemies.count),
      totalEnemies: this.waveState.totalEnemies, hp: this.hp, maxHp: this.maxHp,
      shield: this.shield, orbs: this.orbs, xinfaCount: countOwnedXinfa(this.ownedXinfa),
      pressure: this.cycle.pressure, grandCycle: isGrandCycle(this.slots),
      cursor: this.cycle.cursor, slots: this.slots,
    });
  }
}
