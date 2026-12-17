// SNKRX 风格战斗手感核心：创伤震屏、真实时间顿帧、碎裂粒子、白闪圆环、跳字与受击红框

import Phaser from 'phaser';
import { DEPTH } from '../config/depth';
import { CAMERA_CONFIG, GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { addTrauma, createTraumaState, decayVelocity, stepTrauma } from '../systems/juice';

interface JuiceParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
  readonly visual: Phaser.GameObjects.Rectangle;
}

interface HitCircle {
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  startScale: number;
  endScale: number;
  readonly visual: Phaser.GameObjects.Arc;
}

interface DamagePopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
  baseScale: number;
  readonly text: Phaser.GameObjects.Text;
}

const MAX_PARTICLES = 80;
const MAX_HIT_CIRCLES = 18;
const MAX_POPUPS = 36;

export class JuiceSystem {
  private readonly scene: Phaser.Scene;
  private readonly trauma = createTraumaState(4.2, 4.5, 3.5);
  private readonly particles: JuiceParticle[] = [];
  private readonly circles: HitCircle[] = [];
  private readonly popups: DamagePopup[] = [];
  private readonly hurtBorder: Phaser.GameObjects.Rectangle | null;
  private readonly onHurtAlpha?: (alpha: number) => void;
  private hitstopMs = 0;
  private shakeCooldownMs = 0;
  private hurtAlpha = 0;
  private particleCursor = 0;
  private circleCursor = 0;
  private popupCursor = 0;

  constructor(scene: Phaser.Scene, onHurtAlpha?: (alpha: number) => void) {
    this.scene = scene;
    this.onHurtAlpha = onHurtAlpha;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const visual = scene.add
        .rectangle(0, 0, 7, 4, 0xffffff, 1)
        .setDepth(DEPTH.playerVfx + 1)
        .setVisible(false);
      this.particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, lifeMs: 0, maxLifeMs: 260, visual });
    }

    for (let i = 0; i < MAX_HIT_CIRCLES; i++) {
      const visual = scene.add
        .circle(0, 0, 18, 0xffffff, 0.72)
        .setDepth(DEPTH.playerVfx + 2)
        .setVisible(false);
      this.circles.push({ active: false, lifeMs: 0, maxLifeMs: 110, startScale: 0.45, endScale: 1.3, visual });
    }

    for (let i = 0; i < MAX_POPUPS; i++) {
      const text = scene.add
        .text(0, 0, '', {
          fontSize: '18px',
          color: '#ffffff',
          fontStyle: 'bold',
          stroke: '#0b0d14',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.floatingText)
        .setVisible(false);
      this.popups.push({ active: false, x: 0, y: 0, vy: -70, lifeMs: 0, maxLifeMs: 420, baseScale: 1, text });
    }

    this.hurtBorder = onHurtAlpha
      ? null
      : scene.add
          .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH - 10, GAME_HEIGHT - 10, 0xef4444, 0)
          .setStrokeStyle(22, 0xef4444, 1)
          .setScrollFactor(0)
          .setDepth(DEPTH.hud - 1)
          .setAlpha(0);
  }

  get inHitstop(): boolean {
    return this.hitstopMs > 0;
  }

  /** 用真实时间推进震屏、顿帧、粒子、白闪圆环与伤害跳字 */
  update(realDtMs: number): void {
    const dt = realDtMs / 1000;
    if (this.hitstopMs > 0) this.hitstopMs = Math.max(0, this.hitstopMs - realDtMs);
    if (this.shakeCooldownMs > 0) this.shakeCooldownMs = Math.max(0, this.shakeCooldownMs - realDtMs);

    const offset = stepTrauma(this.trauma, dt);
    this.scene.cameras?.main?.setFollowOffset(offset.x, CAMERA_CONFIG.followOffsetY + offset.y);

    if (this.hurtAlpha > 0) {
      this.hurtAlpha = Math.max(0, this.hurtAlpha - dt * 3.2);
      this.hurtBorder?.setAlpha(this.hurtAlpha);
      this.onHurtAlpha?.(this.hurtAlpha);
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.lifeMs -= realDtMs;
      if (p.lifeMs <= 0) {
        p.active = false;
        p.visual.setVisible(false);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const damped = decayVelocity(p.vx, p.vy, 7.5, dt);
      p.vx = damped.x;
      p.vy = damped.y;
      const ratio = p.lifeMs / p.maxLifeMs;
      p.visual.setPosition(p.x, p.y).setScale(0.35 + ratio * 0.85).setAlpha(ratio);
    }

    for (const c of this.circles) {
      if (!c.active) continue;
      c.lifeMs -= realDtMs;
      if (c.lifeMs <= 0) {
        c.active = false;
        c.visual.setVisible(false);
        continue;
      }
      const prog = 1 - c.lifeMs / c.maxLifeMs;
      const scale = c.startScale + (c.endScale - c.startScale) * prog;
      c.visual.setScale(scale).setAlpha(1 - prog);
    }

    for (const pop of this.popups) {
      if (!pop.active) continue;
      pop.lifeMs -= realDtMs;
      if (pop.lifeMs <= 0) {
        pop.active = false;
        pop.text.setVisible(false);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.exp(-3.5 * dt);
      const prog = 1 - pop.lifeMs / pop.maxLifeMs;
      const popScale = prog < 0.2 ? pop.baseScale * (1.35 - prog * 1.5) : pop.baseScale;
      pop.text.setPosition(pop.x, pop.y).setScale(popScale).setAlpha(prog > 0.65 ? (1 - prog) / 0.35 : 1);
    }
  }

  onHit(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    colorHex: number,
    colorCss: string,
    damage: number,
    pressure: number,
    isCrit = false,
  ): void {
    this.spawnCircle(x, y, isCrit ? 0xfde047 : 0xffffff, 0.35, isCrit ? 1.25 : 1.0, 95);
    const baseAngle = Math.atan2(dirY, dirX);
    this.spawnSparks(x, y, baseAngle, 1.1, 3 + Math.min(3, pressure), isCrit ? 0xfde047 : colorHex, 150, 260, 210);
    const scale = (0.92 + Math.min(5, pressure) * 0.07) * (isCrit ? 1.25 : 1);
    const labelColor = isCrit ? '#fde047' : pressure >= 2 ? colorCss : '#f8fafc';
    const label = isCrit ? `暴 ${damage}!` : `${damage}`;
    this.spawnPopup(x, y - 10, label, labelColor, scale);
  }

  onKill(x: number, y: number, colorHex: number, isElite: boolean): void {
    if (isElite) {
      addTrauma(this.trauma, 0.24);
      this.hitstopMs = Math.max(this.hitstopMs, 32);
    }
    this.spawnCircle(x, y, isElite ? 0xfef08a : 0xffffff, 0.5, isElite ? 2.4 : 1.45, isElite ? 160 : 120);
    this.spawnSparks(x, y, 0, Math.PI * 2, isElite ? 16 : 7, colorHex, 160, 360, isElite ? 340 : 250);
  }

  onAnnihilate(x: number, y: number, radius: number, damage: number, isCrit = false): void {
    if (this.shakeCooldownMs <= 0) {
      this.shakeCooldownMs = 300;
      this.hitstopMs = Math.max(this.hitstopMs, 28);
      addTrauma(this.trauma, 0.36);
    }
    this.spawnCircle(x, y, 0xfef08a, 0.8, Math.max(2.6, radius / 22), 200);
    this.spawnCircle(x, y, 0xf97316, 0.5, Math.max(2.0, radius / 28), 260);
    this.spawnSparks(x, y, 0, Math.PI * 2, 18, 0xfbbf24, 200, 440, 340);
    const label = isCrit ? `暴湮灭 ${Math.round(damage)}!` : `湮灭 ${Math.round(damage)}!`;
    this.spawnPopup(x, y - 18, label, isCrit ? '#fde047' : '#fef08a', isCrit ? 1.6 : 1.45);
  }

  onPlayerHeal(x: number, y: number, amount: number): void {
    if (amount <= 0) return;
    this.spawnPopup(x, y - 24, `+${Math.round(amount)}`, '#4ade80', 1.15);
  }

  onPlayerHurt(x?: number, y?: number, hpLost = 0): void {
    this.hitstopMs = Math.max(this.hitstopMs, 24);
    addTrauma(this.trauma, 0.38);
    this.hurtAlpha = 0.72;
    this.hurtBorder?.setAlpha(this.hurtAlpha);
    this.onHurtAlpha?.(this.hurtAlpha);
    if (x !== undefined && y !== undefined && hpLost > 0) {
      this.spawnPopup(x, y - 22, `-${Math.round(hpLost)}`, '#f87171', 1.15);
    }
  }

  onDeathSave(x: number, y: number): void {
    this.hitstopMs = Math.max(this.hitstopMs, 40);
    addTrauma(this.trauma, 0.48);
    this.spawnCircle(x, y, 0x38bdf8, 0.8, 3.2, 260);
    this.spawnSparks(x, y, 0, Math.PI * 2, 22, 0xfef08a, 180, 420, 320);
    this.spawnPopup(x, y - 24, '脱壳保命!', '#38bdf8', 1.45);
  }

  onNascentAura(x: number, y: number): void {
    this.spawnCircle(x, y, 0xa855f7, 0.6, 3.4, 240);
    this.spawnPopup(x, y - 24, '元婴威压', '#c084fc', 1.25);
  }

  onBossPhase2(x: number, y: number): void {
    this.hitstopMs = Math.max(this.hitstopMs, 45);
    addTrauma(this.trauma, 0.55);
    this.spawnCircle(x, y, 0xff1e3c, 0.9, 3.8, 280);
    this.spawnSparks(x, y, 0, Math.PI * 2, 26, 0xff1e3c, 220, 480, 360);
    this.spawnPopup(x, y - 34, '劫相狂暴 · 二阶段!', '#ff1e3c', 1.5);
  }

  onBomberExplode(x: number, y: number, radius: number): void {
    if (this.shakeCooldownMs <= 0) {
      this.shakeCooldownMs = 220;
      addTrauma(this.trauma, 0.28);
    }
    this.spawnCircle(x, y, 0xff1e3c, 0.7, Math.max(2.2, radius / 20), 220);
    this.spawnCircle(x, y, 0xf97316, 0.45, Math.max(1.8, radius / 26), 260);
    this.spawnSparks(x, y, 0, Math.PI * 2, 14, 0xff1e3c, 180, 380, 280);
  }

  clear(): void {
    this.hitstopMs = 0;
    this.shakeCooldownMs = 0;
    this.trauma.trauma = 0;
    this.hurtAlpha = 0;
    this.hurtBorder?.setAlpha(0);
    this.onHurtAlpha?.(0);
    this.scene.cameras?.main?.setFollowOffset(0, CAMERA_CONFIG.followOffsetY);
    for (const p of this.particles) {
      p.active = false;
      p.visual.setVisible(false);
    }
    for (const c of this.circles) {
      c.active = false;
      c.visual.setVisible(false);
    }
    for (const pop of this.popups) {
      pop.active = false;
      pop.text.setVisible(false);
    }
  }

  private spawnCircle(
    x: number,
    y: number,
    color: number,
    startScale: number,
    endScale: number,
    durationMs: number,
  ): void {
    const slot = this.circles[this.circleCursor];
    this.circleCursor = (this.circleCursor + 1) % MAX_HIT_CIRCLES;
    slot.active = true;
    slot.lifeMs = durationMs;
    slot.maxLifeMs = durationMs;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.visual.setPosition(x, y).setFillStyle(color, 0.75).setScale(startScale).setAlpha(1).setVisible(true);
  }

  private spawnSparks(
    x: number,
    y: number,
    baseAngle: number,
    spread: number,
    count: number,
    color: number,
    minSpeed: number,
    maxSpeed: number,
    lifeMs: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = baseAngle + (Math.random() - 0.5) * spread;
      const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed;
      slot.lifeMs = lifeMs;
      slot.maxLifeMs = lifeMs;
      slot.visual.setPosition(x, y).setFillStyle(color, 1).setRotation(angle).setScale(1).setAlpha(1).setVisible(true);
    }
  }

  private spawnPopup(x: number, y: number, label: string, colorCss: string, scale: number): void {
    const slot = this.popups[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % MAX_POPUPS;
    const jitterX = (Math.random() - 0.5) * 18;
    slot.active = true;
    slot.x = x + jitterX;
    slot.y = y;
    slot.vy = -78 - scale * 16;
    slot.lifeMs = 420;
    slot.maxLifeMs = 420;
    slot.baseScale = scale;
    slot.text.setText(label).setColor(colorCss).setPosition(slot.x, slot.y).setScale(scale * 1.25).setAlpha(1).setVisible(true);
  }
}
