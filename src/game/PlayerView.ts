// 1100×1350 大场地像素疆界墙与地砖、主角四向像素精灵与弹簧形变、护盾光环、灵压光环及脚下 5 点脉冲圆环

import Phaser from 'phaser';
import { ARENA, ARENA_WALL_THICKNESS, WORLD_HEIGHT, WORLD_WIDTH } from '../config/arena';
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
  readonly followTarget: Phaser.GameObjects.Zone;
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
    this.drawArenaAndWalls(scene);
    this.followTarget = scene.add.zone(ARENA.centerX, ARENA.centerY, 1, 1);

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

  setFollowPosition(x: number, y: number): void {
    this.followTarget.setPosition(x, y);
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
    this.followTarget.setPosition(x, y);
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
      const color = !item ? 0x334155 : ELEMENT_META[item.element].hex;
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

  private drawArenaAndWalls(scene: Phaser.Scene): void {
    const g = scene.add.graphics().setDepth(DEPTH.arenaBg);
    // 1100×1350 世界底色与像素石墙基座
    g.fillStyle(0x0b0f19, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 内场地面与 64px 棋盘地砖网格
    g.fillStyle(0x111724, 1);
    g.fillRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);
    g.lineStyle(1, 0x1b2538, 0.78);
    for (let x = ARENA.left + 64; x < ARENA.right; x += 64) g.lineBetween(x, ARENA.top, x, ARENA.bottom);
    for (let y = ARENA.top + 64; y < ARENA.bottom; y += 64) g.lineBetween(ARENA.left, y, ARENA.right, y);

    // 中心阵台参照圆环与十字准星，帮助大场移动时清晰感知位移
    g.lineStyle(2, 0x26344d, 0.7);
    g.strokeCircle(ARENA.centerX, ARENA.centerY, 110);
    g.strokeCircle(ARENA.centerX, ARENA.centerY, 220);
    g.lineBetween(ARENA.centerX - 36, ARENA.centerY, ARENA.centerX + 36, ARENA.centerY);
    g.lineBetween(ARENA.centerX, ARENA.centerY - 36, ARENA.centerX, ARENA.centerY + 36);

    // 四周实体像素砖石疆界墙
    const t = ARENA_WALL_THICKNESS;
    const brick = 32;
    for (let x = 0, idx = 0; x < WORLD_WIDTH; x += brick, idx++) {
      const w = Math.min(brick, WORLD_WIDTH - x);
      const col = idx % 2 === 0 ? 0x283548 : 0x334155;
      g.fillStyle(col, 1).fillRect(x, 0, w, t).fillRect(x, ARENA.bottom, w, t);
      g.lineStyle(2, 0x0b0f19, 1).strokeRect(x, 0, w, t).strokeRect(x, ARENA.bottom, w, t);
    }
    for (let y = t, idx = 0; y < ARENA.bottom; y += brick, idx++) {
      const h = Math.min(brick, ARENA.bottom - y);
      const col = idx % 2 === 0 ? 0x334155 : 0x283548;
      g.fillStyle(col, 1).fillRect(0, y, t, h).fillRect(ARENA.right, y, t, h);
      g.lineStyle(2, 0x0b0f19, 1).strokeRect(0, y, t, h).strokeRect(ARENA.right, y, t, h);
    }

    // 四角镇界石墩
    const pillar = 36;
    g.fillStyle(0x475569, 1);
    for (const [px, py] of [
      [0, 0],
      [WORLD_WIDTH - pillar, 0],
      [0, WORLD_HEIGHT - pillar],
      [WORLD_WIDTH - pillar, WORLD_HEIGHT - pillar],
    ]) {
      g.fillRect(px, py, pillar, pillar);
      g.lineStyle(2, 0x94a3b8, 0.9).strokeRect(px + 2, py + 2, pillar - 4, pillar - 4);
    }

    // 清晰内疆界光边
    g.lineStyle(3, 0x56cfe1, 0.92);
    g.strokeRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);
  }
}
