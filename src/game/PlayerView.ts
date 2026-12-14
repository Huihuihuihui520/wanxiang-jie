// 横屏竞技场底图、主角四向像素精灵与弹簧形变、护盾光环、灵压光环及脚下 5 点脉冲圆环

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { LIMITS } from '../config/limits';
import { ELEMENT_META } from '../data/elements';
import { PLAYER_BASE } from '../data/shop';
import type { SlotArtifact } from '../data/types';
import { HERO_SPRITE_SPEC, resolveFacingDir, type FacingDir } from '../data/vfxCatalog';
import { orbitPositions } from '../systems/geometry';
import { createSpring, pullSpring, stepSpring, type SpringState } from '../systems/spring';

const RING_RADIUS = 34;
const RING_SPEED_RAD = 1.6;

export class PlayerView {
  private readonly marker: Phaser.GameObjects.Arc;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly heroSprite: Phaser.GameObjects.Sprite | null;
  private readonly aura: Phaser.GameObjects.Arc;
  private readonly shieldHalo: Phaser.GameObjects.Arc;
  private readonly ringDots: Phaser.GameObjects.Arc[] = [];
  private readonly bodySpring: SpringState = createSpring(1, 220, 14);
  private readonly dotSprings: SpringState[] = [];
  private ringPhase = -Math.PI / 2;
  private facing: FacingDir = 'S';

  constructor(scene: Phaser.Scene) {
    const g = scene.add.graphics().setDepth(DEPTH.arenaBg);
    g.fillStyle(0x131926, 1);
    g.fillRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);
    g.lineStyle(1, 0x1f293d, 0.72);
    for (let x = ARENA.left + 62; x < ARENA.right; x += 62) g.lineBetween(x, ARENA.top, x, ARENA.bottom);
    for (let y = ARENA.top + 62; y < ARENA.bottom; y += 62) g.lineBetween(ARENA.left, y, ARENA.right, y);
    g.lineStyle(4, 0x56cfe1, 0.9);
    g.strokeRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);

    scene.add
      .text(ARENA.right - 12, ARENA.bottom - 10, '移动：WASD / 方向键　｜　触屏拖动下半区', {
        fontSize: '13px',
        color: '#94a3b8',
      })
      .setOrigin(1, 1)
      .setAlpha(0.55)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.aura = scene.add
      .circle(ARENA.centerX, ARENA.centerY, PLAYER_BASE.radius + 8, 0x38bdf8, 0)
      .setStrokeStyle(2, 0xf5d061, 0)
      .setDepth(DEPTH.entities - 1);
    this.shadow = scene.add
      .ellipse(ARENA.centerX, ARENA.centerY + 8, 28, 12, 0x050811, 0.45)
      .setDepth(DEPTH.entities - 2);
    this.shieldHalo = scene.add
      .circle(ARENA.centerX, ARENA.centerY, PLAYER_BASE.radius + 10, 0x38bdf8, 0.08)
      .setStrokeStyle(2.5, 0x7dd3fc, 0.9)
      .setDepth(DEPTH.entities + 1)
      .setVisible(false);

    const hasHeroTex = scene.textures.exists(HERO_SPRITE_SPEC.key);
    this.heroSprite = hasHeroTex
      ? scene.add
          .sprite(ARENA.centerX, ARENA.centerY + 10, HERO_SPRITE_SPEC.key, 0)
          .setOrigin(0.5, 0.84)
          .setScale(1)
          .setDepth(DEPTH.entities)
      : null;

    this.marker = scene.add
      .circle(ARENA.centerX, ARENA.centerY, PLAYER_BASE.radius, 0xe2e8f0, 1)
      .setStrokeStyle(3, 0x38bdf8, 1)
      .setDepth(DEPTH.entities)
      .setVisible(!hasHeroTex);

    for (let i = 0; i < LIMITS.maxCycleSlots; i++) {
      const dot = scene.add
        .circle(ARENA.centerX, ARENA.centerY, 5.5, 0x475569, 1)
        .setStrokeStyle(1.5, 0x0b0d14, 1)
        .setDepth(DEPTH.entities + 1);
      this.ringDots.push(dot);
      this.dotSprings.push(createSpring(1, 260, 12));
    }
  }

  pulseCast(slotIndex: number): void {
    pullSpring(this.bodySpring, 0.16);
    const dotSpring = this.dotSprings[slotIndex];
    if (dotSpring) pullSpring(dotSpring, 0.85);
  }

  pulseHurt(): void {
    pullSpring(this.bodySpring, -0.32);
  }

  sync(
    x: number,
    y: number,
    pressure: number,
    cursor: number,
    invulnMs: number,
    shield: number,
    deflectBullets: boolean,
    slots: readonly (SlotArtifact | null)[],
    dt: number,
    moveX = 0,
    moveY = 0,
  ): void {
    this.ringPhase += RING_SPEED_RAD * dt;
    const baseScale = Math.max(0.65, stepSpring(this.bodySpring, dt));
    const moving = Math.hypot(moveX, moveY) > 0.1;
    const stretch = moving ? 0.06 : 0;
    const sx = baseScale + Math.abs(moveX) * stretch;
    const sy = baseScale + Math.abs(moveY) * stretch;

    this.facing = resolveFacingDir(moveX, moveY, this.facing);
    this.shadow.setPosition(x, y + 8);

    if (this.heroSprite) {
      this.heroSprite.setPosition(x, y + 10).setScale(sx, sy);
      if (invulnMs > 0) this.heroSprite.setTint(0xfca5a5);
      else this.heroSprite.clearTint();

      if (moving) {
        const animKey = `hero_walk_${this.facing}`;
        if (this.heroSprite.scene.anims.exists(animKey)) this.heroSprite.play(animKey, true);
      } else {
        this.heroSprite.stop();
        const idleFrame = HERO_SPRITE_SPEC.rowOrder.indexOf(this.facing) * HERO_SPRITE_SPEC.framesPerRow;
        this.heroSprite.setFrame(idleFrame >= 0 ? idleFrame : 0);
      }
    } else {
      this.marker
        .setPosition(x, y)
        .setScale(sx, sy)
        .setFillStyle(invulnMs > 0 ? 0xfca5a5 : 0xe2e8f0, 1);
    }

    this.aura
      .setPosition(x, y)
      .setRadius(PLAYER_BASE.radius + 6 + pressure * 3)
      .setFillStyle(0xf5d061, pressure > 0 ? 0.08 + pressure * 0.03 : 0)
      .setStrokeStyle(2, 0xf5d061, pressure > 0 ? 0.4 + pressure * 0.1 : 0);

    if (shield > 0) {
      this.shieldHalo
        .setPosition(x, y)
        .setRadius(PLAYER_BASE.radius + (deflectBullets ? 15 : 10))
        .setStrokeStyle(deflectBullets ? 3 : 2, deflectBullets ? 0xfef08a : 0x38bdf8, 0.85)
        .setVisible(true);
    } else {
      this.shieldHalo.setVisible(false);
    }

    const pts = orbitPositions(x, y, this.ringDots.length, RING_RADIUS, this.ringPhase);
    for (let i = 0; i < this.ringDots.length; i++) {
      const item = slots[i];
      const color = !item ? 0x334155 : item.defId === 'taiji_turn' ? 0xf8fafc : ELEMENT_META[item.element].hex;
      const isCursor = i === cursor;
      const dotScale = Math.max(0.7, stepSpring(this.dotSprings[i], dt));
      this.ringDots[i]
        .setPosition(pts[i].x, pts[i].y)
        .setRadius(isCursor ? 7.5 : 5)
        .setScale(dotScale)
        .setFillStyle(color, 1)
        .setStrokeStyle(isCursor ? 2 : 1.5, isCursor ? 0xffffff : 0x0b0d14, 1);
    }
  }
}
