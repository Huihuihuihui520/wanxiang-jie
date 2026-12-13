import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { GAME_HEIGHT } from '../config/display';
import { LIMITS } from '../config/limits';
import { createStartingSlots } from '../data/artifacts';
import { PLAYER_BASE, SHOP_PARAMS } from '../data/shop';
import type { GamePhase, PillKind, SlotArtifact } from '../data/types';
import { MVP_WAVES } from '../data/waves';
import { AttackManager, type AttackCallbacks } from '../game/AttackManager';
import { AudioFx } from '../game/AudioFx';
import { BgmPlayer } from '../game/BgmPlayer';
import { EnemyManager } from '../game/EnemyManager';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { Hud } from '../game/Hud';
import { JuiceSystem } from '../game/JuiceSystem';
import { OrbManager } from '../game/OrbManager';
import { PlayerInput } from '../game/PlayerInput';
import { PlayerView } from '../game/PlayerView';
import { ResultOverlay } from '../game/ResultOverlay';
import { buildDebugState, type DebugState } from '../game/RunDebug';
import { ShopOverlay } from '../game/ShopOverlay';
import { clampToArena } from '../systems/arena';
import {
  consumeAnnihilation,
  createCycleState,
  isGrandCycle,
  resetWaveCycle,
  stepCycle,
  type CycleState,
} from '../systems/cycle';
import { createRng, type Rng } from '../systems/rng';
import {
  buyOffer,
  buyPill,
  createShopState,
  openWaveShop,
  refreshShop,
  rerollSlotElement,
  sellSlot,
  swapSlots,
  toggleLockOffer,
  type RunShopContext,
  type ShopState,
} from '../systems/shop';
import { computePlayerStats, createPillCounts } from '../systems/stats';
import { createWaveState, isWaveFinished, remainingWaveSeconds, stepWaveSpawns, type WaveState } from '../systems/wave';

const MAX_DELTA_MS = 50;

export type { DebugState };

// 横屏主场景：大竞技场战斗、Flow Music 仙侠 BGM、五声音阶音效、SNKRX 手感与坊市
export class GameScene extends Phaser.Scene {
  private rng!: Rng;
  private phase: GamePhase = 'combat';
  private waveIndex = 0;
  private playerX: number = ARENA.centerX;
  private playerY: number = ARENA.centerY;
  private hp: number = PLAYER_BASE.maxHp;
  private maxHp: number = PLAYER_BASE.maxHp;
  private orbs: number = SHOP_PARAMS.startingOrbs;
  private invulnMs = 0;
  private kills = 0;
  private annihilations = 0;
  private grandCycles = 0;
  private totalOrbsEarned: number = SHOP_PARAMS.startingOrbs;

  private slots: (SlotArtifact | null)[] = [];
  private pills: Record<PillKind, number> = createPillCounts();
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
  private shopOverlay!: ShopOverlay;
  private resultOverlay!: ResultOverlay;
  private joystick!: FloatingJoystick;
  private controls!: PlayerInput;

  constructor() {
    super('GameScene');
  }

  init(): void {
    this.rng = createRng(20261213);
    this.phase = 'combat';
    this.waveIndex = 0;
    this.playerX = ARENA.centerX;
    this.playerY = ARENA.centerY;
    this.pills = createPillCounts();
    const stats = computePlayerStats(this.pills);
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.orbs = SHOP_PARAMS.startingOrbs;
    this.invulnMs = 0;
    this.kills = 0;
    this.annihilations = 0;
    this.grandCycles = 0;
    this.totalOrbsEarned = SHOP_PARAMS.startingOrbs;
    this.slots = createStartingSlots();
    this.cycle = createCycleState();
    this.waveState = createWaveState(MVP_WAVES[0]);
    this.shop = createShopState(this.rng, 1);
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

    this.shopOverlay = new ShopOverlay(this, {
      onBuyOffer: (i) => {
        const ctx = this.shopContext();
        const res = buyOffer(ctx, i);
        if (res.ok) { this.audio.play(res.merged ? 'merge' : 'buy'); this.applyShop(ctx); }
      },
      onToggleLock: (i) => {
        if (toggleLockOffer(this.shop, i)) this.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1);
      },
      onRefresh: () => {
        const ctx = this.shopContext();
        if (refreshShop(ctx, this.rng, this.waveIndex + 2)) { this.audio.play('buy'); this.applyShop(ctx); }
      },
      onSwapSlots: (from, to) => {
        if (swapSlots(this.slots, from, to)) { this.audio.play('buy'); this.applyShop(this.shopContext()); }
      },
      onRerollElement: (i) => {
        const ctx = this.shopContext();
        if (rerollSlotElement(ctx, i, this.rng).ok) { this.audio.play('merge'); this.applyShop(ctx); }
      },
      onSellSlot: (i) => {
        const ctx = this.shopContext();
        if (sellSlot(ctx, i).ok) { this.audio.playOrb(); this.applyShop(ctx); }
      },
      onBuyPill: (kind) => {
        const ctx = this.shopContext();
        if (buyPill(ctx, kind)) { this.audio.play('buy'); this.applyShop(ctx); }
      },
      onNextWave: () => this.startNextWave(),
    });

    this.resultOverlay = new ResultOverlay(this, () => this.scene.restart());
    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.controls = new PlayerInput(this, this.joystick);
    this.joystick.setEnabled(true);
    this.bgm.playMode('battle');

    this.events.once('shutdown', () => {
      this.bgm.destroy();
      this.audio.destroy();
      this.juice.clear();
      this.enemies.clearAll();
      this.attacks.clearAll();
      this.orbManager.clear();
    });

    this.syncVisualsAndHud(0, 0, 0);
  }

  update(_time: number, delta: number): void {
    const dtMs = Math.min(delta, MAX_DELTA_MS);
    this.juice.update(dtMs);
    if (this.phase !== 'combat' || this.juice.inHitstop) return;

    const dt = dtMs / 1000;
    const stats = computePlayerStats(this.pills);
    if (this.invulnMs > 0) this.invulnMs = Math.max(0, this.invulnMs - dtMs);

    const move = this.controls.vector;
    if (move.x !== 0 || move.y !== 0) {
      const next = clampToArena(
        this.playerX + move.x * stats.moveSpeed * dt,
        this.playerY + move.y * stats.moveSpeed * dt,
        PLAYER_BASE.radius,
        ARENA,
      );
      this.playerX = next.x;
      this.playerY = next.y;
    }

    const waveDef = MVP_WAVES[this.waveIndex];
    for (const kind of stepWaveSpawns(this.waveState, waveDef, dtMs, this.enemies.count, LIMITS.maxEnemies)) {
      this.enemies.spawn(kind, waveDef.hpMultiplier, this.rng);
    }

    const attackCb: AttackCallbacks = {
      onHit: (hit) => {
        this.audio.playHit(hit.pressure);
        this.juice.onHit(hit.x, hit.y, hit.dirX, hit.dirY, hit.colorHex, hit.colorCss, hit.damage, hit.pressure);
      },
      onKill: (kx, ky, orbVal, colorHex, isElite) => {
        this.kills += 1;
        this.audio.playKill(isElite);
        this.juice.onKill(kx, ky, colorHex, isElite);
        this.orbManager.spawn(kx, ky, orbVal);
      },
      onAnnihilate: (ax, ay) => this.triggerAnnihilation(ax, ay, stats.damageMul),
    };

    const cycleRes = stepCycle(this.cycle, this.slots, dtMs, stats.rotationSpeedMul);
    for (const cast of cycleRes.casts) {
      this.playerView.pulseCast(cast.slotIndex);
      this.audio.playCast(cast.pressure);
      this.attacks.executeCast(cast, this.playerX, this.playerY, stats.damageMul, this.enemies, attackCb);
    }
    for (const rev of cycleRes.revolutions) {
      if (rev.isGrandCycle) this.grandCycles += 1;
    }

    this.attacks.update(dtMs, dt, this.playerX, this.playerY, this.enemies, attackCb);
    const tick = this.enemies.update(dtMs, dt, this.playerX, this.playerY, PLAYER_BASE.radius);

    const gained = this.orbManager.update(dt, this.playerX, this.playerY, PLAYER_BASE.pickupRadius);
    if (gained > 0) {
      this.orbs += gained;
      this.totalOrbsEarned += gained;
      this.audio.playOrb();
    }

    const incoming = tick.bulletDamage + (this.invulnMs <= 0 ? tick.contactDamage : 0);
    if (incoming > 0) {
      this.hp = Math.max(0, this.hp - incoming);
      if (tick.contactDamage > 0 && this.invulnMs <= 0) this.invulnMs = PLAYER_BASE.contactInvulnMs;
      this.playerView.pulseHurt();
      this.juice.onPlayerHurt();
      this.audio.play('hurt');
      if (this.hp <= 0) { this.enterResult(false); return; }
    }

    this.syncVisualsAndHud(dt, move.x, move.y);
    if (isWaveFinished(this.waveState)) this.completeCurrentWave();
  }

  debugState(): DebugState {
    return buildDebugState({
      phase: this.phase,
      wave: this.waveIndex + 1,
      x: this.playerX,
      y: this.playerY,
      hp: this.hp,
      maxHp: this.maxHp,
      orbs: this.orbs,
      pressure: this.cycle.pressure,
      cursor: this.cycle.cursor,
      slots: this.slots,
      kills: this.kills,
      annihilations: this.annihilations,
      grandCycles: this.grandCycles,
      enemies: this.enemies.count,
      pills: this.pills,
      shopOffers: this.shop.offers,
      muted: this.audio.isMuted,
    });
  }

  debugFinishWave(): void {
    if (this.phase === 'combat') this.completeCurrentWave();
  }

  debugKillPlayer(): void {
    if (this.phase === 'combat') { this.hp = 0; this.enterResult(false); }
  }

  debugGrantOrbs(amount: number): void {
    this.orbs += amount;
    this.totalOrbsEarned += Math.max(0, amount);
    if (this.phase === 'shop') this.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private toggleMute(): void {
    const next = !this.audio.isMuted;
    this.audio.setMuted(next);
    this.bgm.setMuted(next);
    this.hud.setMuted(next);
  }

  private triggerAnnihilation(ax: number, ay: number, playerDamageMul: number): void {
    const res = consumeAnnihilation(this.cycle, playerDamageMul);
    if (!res) return;
    this.annihilations += 1;
    this.audio.playAnnihilate();
    this.juice.onAnnihilate(ax, ay, res.radius, res.damage);
    for (const enemy of this.enemies.queryCircle(ax, ay, res.radius)) {
      this.enemies.damage(enemy, res.damage, ax, ay, res.knockback, (kx, ky, orbVal, colorHex, isElite) => {
        this.kills += 1;
        this.audio.playKill(isElite);
        this.juice.onKill(kx, ky, colorHex, isElite);
        this.orbManager.spawn(kx, ky, orbVal);
      });
    }
  }

  private completeCurrentWave(): void {
    const leftover = this.orbManager.collectAllOnWaveEnd();
    this.orbs += leftover;
    this.totalOrbsEarned += leftover;
    this.juice.clear();
    this.enemies.clearAll();
    this.attacks.clearAll();
    this.audio.play('waveClear');

    if (this.waveIndex >= MVP_WAVES.length - 1) { this.enterResult(true); return; }
    this.phase = 'shop';
    this.joystick.setEnabled(false);
    this.bgm.playMode('shop');
    openWaveShop(this.shop, this.rng, this.waveIndex + 2);
    this.shopOverlay.show(this.shopContext(), this.waveIndex + 1);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private startNextWave(): void {
    if (this.phase !== 'shop') return;
    this.shopOverlay.hide();
    this.waveIndex += 1;
    this.waveState = createWaveState(MVP_WAVES[this.waveIndex]);
    resetWaveCycle(this.cycle);
    this.playerX = ARENA.centerX;
    this.playerY = ARENA.centerY;
    this.phase = 'combat';
    this.joystick.setEnabled(true);
    this.bgm.playMode('battle');
    this.syncVisualsAndHud(0, 0, 0);
  }

  private enterResult(victory: boolean): void {
    this.phase = victory ? 'victory' : 'defeat';
    this.joystick.setEnabled(false);
    this.bgm.playMode('shop');
    this.juice.clear();
    this.enemies.clearAll();
    this.attacks.clearAll();
    this.orbManager.clear();
    this.shopOverlay.hide();
    this.resultOverlay.show(victory, {
      wavesCleared: victory ? MVP_WAVES.length : this.waveIndex,
      kills: this.kills,
      annihilations: this.annihilations,
      grandCycles: this.grandCycles,
      totalOrbsEarned: this.totalOrbsEarned,
    });
    this.syncVisualsAndHud(0, 0, 0);
  }

  private shopContext(): RunShopContext {
    return { slots: this.slots, orbs: this.orbs, hp: this.hp, maxHp: this.maxHp, pills: this.pills, shop: this.shop };
  }

  private applyShop(ctx: RunShopContext): void {
    this.orbs = ctx.orbs;
    this.hp = ctx.hp;
    this.maxHp = computePlayerStats(this.pills).maxHp;
    this.shopOverlay.refresh(this.shopContext(), this.waveIndex + 1);
    this.syncVisualsAndHud(0, 0, 0);
  }

  private syncVisualsAndHud(dt: number, moveX: number, moveY: number): void {
    this.playerView.sync(this.playerX, this.playerY, this.cycle.pressure, this.cycle.cursor, this.invulnMs, this.slots, dt, moveX, moveY);
    const waveDef = MVP_WAVES[this.waveIndex];
    this.hud.update({
      wave: this.waveIndex + 1,
      totalWaves: MVP_WAVES.length,
      realmName: waveDef.realmName,
      remainingSec: remainingWaveSeconds(this.waveState),
      hp: this.hp,
      maxHp: this.maxHp,
      orbs: this.orbs,
      pressure: this.cycle.pressure,
      grandCycle: isGrandCycle(this.slots),
      cursor: this.cycle.cursor,
      slots: this.slots,
    });
  }
}
