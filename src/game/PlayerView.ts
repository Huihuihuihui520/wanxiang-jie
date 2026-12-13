// 竞技场底图、主角本体、灵压光环与脚下 5 点五行圆环表现

import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { DEPTH } from '../config/depth';
import { GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { ARTIFACT_BY_ID } from '../data/artifacts';
import { ELEMENT_META } from '../data/elements';
import { PLAYER_BASE } from '../data/shop';
import type { SlotArtifact } from '../data/types';
import { orbitPositions } from '../systems/geometry';

const RING_RADIUS = 36;
const RING_SPEED_RAD = 1.6;

export class PlayerView {
  private readonly marker: Phaser.GameObjects.Arc;
  private readonly aura: Phaser.GameObjects.Arc;
  private readonly ringDots: Phaser.GameObjects.Arc[] = [];
  private ringPhase = -Math.PI / 2;

  constructor(scene: Phaser.Scene) {
    const g = scene.add.graphics().setDepth(DEPTH.arenaBg);
    g.fillStyle(0x131926, 1);
    g.fillRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);
    g.lineStyle(1, 0x1f293d, 0.75);
    for (let x = ARENA.left + 60; x < ARENA.right; x += 60) g.lineBetween(x, ARENA.top, x, ARENA.bottom);
    for (let y = ARENA.top + 60; y < ARENA.bottom; y += 60) g.lineBetween(ARENA.left, y, ARENA.right, y);
    g.lineStyle(4, 0x56cfe1, 0.9);
    g.strokeRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);

    scene.add
      .text(GAME_WIDTH / 2, 1130, '电脑：WASD / 方向键移动　｜　触屏：下方区域拖动摇杆', {
        fontSize: '20px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.aura = scene.add
      .circle(ARENA.centerX, ARENA.centerY, PLAYER_BASE.radius + 8, 0x38bdf8, 0)
      .setStrokeStyle(2, 0xf5d061, 0)
      .setDepth(DEPTH.entities - 1);
    this.marker = scene.add
      .circle(ARENA.centerX, ARENA.centerY, PLAYER_BASE.radius, 0xe2e8f0, 1)
      .setStrokeStyle(3, 0x38bdf8, 1)
      .setDepth(DEPTH.entities);

    for (let i = 0; i < LIMITS.maxCycleSlots; i++) {
      const dot = scene.add
        .circle(ARENA.centerX, ARENA.centerY, 6, 0x475569, 1)
        .setStrokeStyle(1.5, 0x0b0d14, 1)
        .setDepth(DEPTH.entities + 1);
      this.ringDots.push(dot);
    }
  }

  sync(
    x: number,
    y: number,
    pressure: number,
    cursor: number,
    invulnMs: number,
    slots: readonly (SlotArtifact | null)[],
    dt: number,
  ): void {
    this.ringPhase += RING_SPEED_RAD * dt;
    this.marker.setPosition(x, y);
    this.marker.setFillStyle(invulnMs > 0 ? 0xfca5a5 : 0xe2e8f0, 1);

    this.aura
      .setPosition(x, y)
      .setRadius(PLAYER_BASE.radius + 6 + pressure * 3)
      .setFillStyle(0xf5d061, pressure > 0 ? 0.08 + pressure * 0.03 : 0)
      .setStrokeStyle(2, 0xf5d061, pressure > 0 ? 0.4 + pressure * 0.1 : 0);

    const pts = orbitPositions(x, y, this.ringDots.length, RING_RADIUS, this.ringPhase);
    for (let i = 0; i < this.ringDots.length; i++) {
      const item = slots[i];
      const color = item ? ELEMENT_META[ARTIFACT_BY_ID[item.defId].element].hex : 0x334155;
      const isCursor = i === cursor;
      this.ringDots[i]
        .setPosition(pts[i].x, pts[i].y)
        .setRadius(isCursor ? 8 : 5.5)
        .setFillStyle(color, 1)
        .setStrokeStyle(isCursor ? 2 : 1.5, isCursor ? 0xffffff : 0x0b0d14, 1);
    }
  }
}
