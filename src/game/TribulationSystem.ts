import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../config/world';
import { ENEMY_DEMON_PHANTOM, SPAWN_CURVE } from '../data/enemies';
import { RUN_TIMING, TRIBULATION_V4 } from '../data/run';
import { rankOf } from '../systems/debuffs';
import type { Rng } from '../systems/rng';
import { enemyHpMultiplier } from '../systems/spawn';
import {
  canIgnite, createTribulationV4, ignite, markReady, planStrikes, updateTribulation, type TribulationStateV4,
} from '../systems/tribulation';
import { clamp, type Vec2 } from '../systems/vec';
import type { Banner } from './Banner';
import type { EnemyManager } from './EnemyManager';

const T = TRIBULATION_V4;
const DEMON = T.demon;
const FONT = 'sans-serif';
const BUTTON = { x: GAME_WIDTH - 110, y: 300, w: 180, h: 64 } as const;

/** 一道雷：预警阶段锁定落点，到时落下 */
interface Strike {
  active: boolean;
  x: number;
  y: number;
  hitAtMs: number;
  /** 落下后的闪光结束时间 */
  fadeAtMs: number;
  graphics: Phaser.GameObjects.Graphics;
}

/** 雷劫需要的场景成员 */
interface Host {
  readonly enemies: EnemyManager;
  readonly rng: Rng;
  readonly banner: Pick<Banner, 'show'>;
  readonly player: Readonly<Vec2>;
  /** 雷击是普通伤害：由场景按减伤结算 */
  strikePlayer(damage: number): void;
}

/**
 * 元婴雷劫（design.md 第 6 节）：金丹圆满后显示“引劫”按钮；渡劫 30 秒内定时落雷（预警 → 锁定落点 → 落雷），
 * 并让周围有限数量的普通敌人进入心魔强化，必要时补充不给修为的心魔幻影。撑过时长即成功。
 */
export class TribulationSystem {
  state: TribulationStateV4 = createTribulationV4();
  private readonly strikes: Strike[] = [];
  private nextWaveAtMs = 0;
  private nextRefreshAtMs = 0;
  private warned = false;
  private readonly button: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  /** 点击引劫时由场景执行（需要当前时间与 Boss 状态） */
  onIgnite: (() => void) | null = null;

  constructor(scene: Phaser.Scene, private readonly host: Host) {
    for (let i = 0; i < LIMITS.maxTelegraphs; i++) {
      this.strikes.push({ active: false, x: 0, y: 0, hitAtMs: 0, fadeAtMs: 0, graphics: scene.add.graphics().setDepth(25).setVisible(false) });
    }
    this.button = scene.add.rectangle(BUTTON.x, BUTTON.y, BUTTON.w, BUTTON.h, 0x3a2a6a).setStrokeStyle(3, 0xc77dff)
      .setScrollFactor(0).setDepth(950).setVisible(false).setName('ignite-button');
    this.label = scene.add.text(BUTTON.x, BUTTON.y, '引劫', { fontSize: '32px', color: '#ffffff', fontFamily: FONT })
      .setOrigin(0.5).setScrollFactor(0).setDepth(951).setVisible(false);
    this.button.setInteractive({ useHandCursor: true }).on('pointerup', () => this.onIgnite?.());
  }

  get active(): boolean {
    return this.state.phase === 'active';
  }

  /** 剩余秒数（只在渡劫中有意义） */
  remainingMs(nowMs: number): number {
    return this.active ? Math.max(0, T.durationMs - (nowMs - this.state.startMs)) : 0;
  }

  markReady(): void {
    this.state = markReady(this.state);
  }

  /** 引劫：只在金丹圆满且终局 Boss 未出现时可用 */
  ignite(nowMs: number, bossSpawned: boolean): boolean {
    if (!canIgnite(this.state, bossSpawned)) return false;
    this.state = ignite(this.state, nowMs, bossSpawned);
    this.nextWaveAtMs = nowMs;
    this.nextRefreshAtMs = nowMs;
    this.host.banner.show('雷劫降临！撑过 30 秒');
    return true;
  }

  /** 每帧调用；渡劫成功的那一帧返回 true */
  update(nowMs: number, bossSpawned: boolean): boolean {
    const showButton = canIgnite(this.state, bossSpawned);
    this.button.setVisible(showButton);
    this.label.setVisible(showButton);
    if (showButton && !this.warned && nowMs >= RUN_TIMING.bossAtMs - RUN_TIMING.bossWarningMs) {
      this.warned = true;
      this.host.banner.show(`界域主宰降临后无法引劫（剩 ${RUN_TIMING.bossWarningMs / 1000} 秒）`);
    }
    this.updateStrikes(nowMs);
    if (!this.active) return false;
    if (nowMs >= this.nextWaveAtMs) {
      this.nextWaveAtMs = nowMs + T.strikeIntervalMs;
      for (const point of planStrikes(this.host.rng, this.host.player, T.strikesPerWave, T.strikeSpread)) this.telegraph(point, nowMs);
    }
    if (nowMs >= this.nextRefreshAtMs) {
      this.nextRefreshAtMs = nowMs + DEMON.refreshMs;
      this.refreshDemons(nowMs);
    }
    this.state = updateTribulation(this.state, nowMs, T.durationMs);
    if (this.state.phase !== 'passed') return false;
    this.clearDemons();
    for (const s of this.strikes) this.release(s);
    this.host.banner.show('渡劫成功，晋入元婴');
    return true;
  }

  /** 预警圈：池满时丢弃新预警（同时不会落雷） */
  private telegraph(point: Vec2, nowMs: number): void {
    const strike = this.strikes.find((s) => !s.active);
    if (!strike) return;
    Object.assign(strike, { active: true, x: point.x, y: point.y, hitAtMs: nowMs + T.telegraphMs, fadeAtMs: nowMs + T.telegraphMs + 200 });
    strike.graphics.clear().setPosition(point.x, point.y).setVisible(true).setAlpha(1)
      .fillStyle(0x7c4dff, 0.18).fillCircle(0, 0, T.strikeRadius).lineStyle(3, 0xb388ff, 0.9).strokeCircle(0, 0, T.strikeRadius);
  }

  private updateStrikes(nowMs: number): void {
    const player = this.host.player;
    for (const s of this.strikes) {
      if (!s.active) continue;
      if (s.hitAtMs > 0 && nowMs >= s.hitAtMs) {
        s.hitAtMs = 0;
        if (Math.hypot(player.x - s.x, player.y - s.y) <= T.strikeRadius) this.host.strikePlayer(T.strikeDamage);
        s.graphics.clear().fillStyle(0xe1d5ff, 0.85).fillCircle(0, 0, T.strikeRadius * 0.6)
          .lineStyle(6, 0xffffff, 1).lineBetween(0, -T.strikeRadius * 3, 0, 0);
      } else if (s.hitAtMs === 0 && nowMs >= s.fadeAtMs) {
        this.release(s);
      }
    }
  }

  private release(s: Strike): void {
    s.active = false;
    s.graphics.clear().setVisible(false);
  }

  /** 心魔侵扰：强化半径内有限数量的普通敌人；周围敌人太少时补充幻影（不强化精英与首领） */
  private refreshDemons(nowMs: number): void {
    const { enemies, player } = this.host;
    let empowered = enemies.active.filter((e) => e.contactMul > 1 && e.def !== ENEMY_DEMON_PHANTOM).length;
    let nearby = 0;
    for (const e of enemies.active) {
      if (rankOf(e.def) !== 'normal' || e.def === ENEMY_DEMON_PHANTOM || Math.hypot(e.x - player.x, e.y - player.y) > DEMON.radius) continue;
      nearby += 1;
      if (e.contactMul > 1 || empowered >= LIMITS.maxDemonEmpowered) continue;
      e.speedMul = DEMON.speedMul;
      e.contactMul = DEMON.damageMul;
      empowered += 1;
    }
    const phantoms = enemies.active.filter((e) => e.def === ENEMY_DEMON_PHANTOM).length;
    const add = Math.min(DEMON.phantomsPerRefresh, LIMITS.maxDemonPhantoms - phantoms, nearby < DEMON.phantomBelow ? Infinity : 0);
    const r = ENEMY_DEMON_PHANTOM.radius;
    for (let i = 0; i < add; i++) {
      const angle = this.host.rng() * Math.PI * 2;
      const x = clamp(player.x + Math.cos(angle) * DEMON.phantomDistance, r, WORLD_WIDTH - r);
      const y = clamp(player.y + Math.sin(angle) * DEMON.phantomDistance, r, WORLD_HEIGHT - r);
      if (!enemies.spawn(ENEMY_DEMON_PHANTOM, x, y, enemyHpMultiplier(nowMs, SPAWN_CURVE))) break;
      const phantom = enemies.active[enemies.active.length - 1];
      phantom.speedMul = DEMON.speedMul;
      phantom.contactMul = DEMON.damageMul;
    }
  }

  /** 渡劫结束：解除强化，清除幻影（不给修为、不掉落） */
  private clearDemons(): void {
    const { enemies } = this.host;
    for (const e of [...enemies.active]) {
      if (e.def === ENEMY_DEMON_PHANTOM) {
        enemies.damage(e, e.hp, false);
      } else {
        e.speedMul = 1;
        e.contactMul = 1;
      }
    }
  }

  /** e2e 读取：预警中的雷数、被强化的敌人数、幻影数 */
  get counts(): { telegraphs: number; empowered: number; phantoms: number } {
    const active = this.host.enemies.active;
    return {
      telegraphs: this.strikes.filter((s) => s.active && s.hitAtMs > 0).length,
      empowered: active.filter((e) => e.contactMul > 1 && e.def !== ENEMY_DEMON_PHANTOM).length,
      phantoms: active.filter((e) => e.def === ENEMY_DEMON_PHANTOM).length,
    };
  }

  destroy(): void {
    for (const s of this.strikes) s.graphics.destroy();
    this.strikes.length = 0;
    this.button.destroy();
    this.label.destroy();
  }
}
