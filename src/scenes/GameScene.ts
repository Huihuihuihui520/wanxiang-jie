import Phaser from 'phaser';
import { ARENA } from '../config/arena';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/display';
import { LIMITS } from '../config/limits';
import { FloatingJoystick } from '../game/FloatingJoystick';
import { PlayerInput } from '../game/PlayerInput';
import { clampToArena } from '../systems/arena';
import { orbitPositions } from '../systems/geometry';

const PLAYER_RADIUS = 18;
const PLAYER_SPEED = 240;
const RING_RADIUS = 36;
const RING_SPEED_RAD = 1.6;
const MAX_DELTA_MS = 50;

/** 五行节点颜色：金、水、木、火、土 */
const ELEMENT_COLORS = [0xf5d061, 0x4ea8de, 0x52b788, 0xef5b5b, 0xc98a4b] as const;

export interface DebugState {
  scene: 'GameScene';
  x: number;
  y: number;
  arena: typeof ARENA;
}

// 阶段 0 单屏封闭竞技场底座：展示 HUD、四壁道域边界、主角与脚下 5 点五行圆环
export class GameScene extends Phaser.Scene {
  private playerX: number = ARENA.centerX;
  private playerY: number = ARENA.centerY;
  private ringPhase = -Math.PI / 2;
  private playerMarker!: Phaser.GameObjects.Arc;
  private ringDots: Phaser.GameObjects.Arc[] = [];
  private joystick!: FloatingJoystick;
  private controls!: PlayerInput;

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.playerX = ARENA.centerX;
    this.playerY = ARENA.centerY;
    this.ringPhase = -Math.PI / 2;

    this.drawArena();
    this.drawHud();
    this.createPlayer();

    this.joystick = new FloatingJoystick(this, GAME_HEIGHT);
    this.controls = new PlayerInput(this, this.joystick);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, MAX_DELTA_MS) / 1000;
    const move = this.controls.vector;
    if (move.x !== 0 || move.y !== 0) {
      const next = clampToArena(
        this.playerX + move.x * PLAYER_SPEED * dt,
        this.playerY + move.y * PLAYER_SPEED * dt,
        PLAYER_RADIUS,
        ARENA,
      );
      this.playerX = next.x;
      this.playerY = next.y;
      this.playerMarker.setPosition(this.playerX, this.playerY);
    }

    this.ringPhase += RING_SPEED_RAD * dt;
    this.syncRingDots();
  }

  debugState(): DebugState {
    return {
      scene: 'GameScene',
      x: this.playerX,
      y: this.playerY,
      arena: ARENA,
    };
  }

  private drawArena(): void {
    const g = this.add.graphics();
    // 竞技场底色与网格
    g.fillStyle(0x131926, 1);
    g.fillRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);
    g.lineStyle(1, 0x1f293d, 0.75);
    for (let x = ARENA.left + 60; x < ARENA.right; x += 60) {
      g.lineBetween(x, ARENA.top, x, ARENA.bottom);
    }
    for (let y = ARENA.top + 60; y < ARENA.bottom; y += 60) {
      g.lineBetween(ARENA.left, y, ARENA.right, y);
    }
    // 封闭矩形四壁边界
    g.lineStyle(4, 0x56cfe1, 0.9);
    g.strokeRect(ARENA.left, ARENA.top, ARENA.width, ARENA.height);
  }

  private drawHud(): void {
    this.add
      .text(GAME_WIDTH / 2, 46, '万象界 · 五行周天', {
        fontSize: '30px',
        color: '#f1f5f9',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    this.add
      .text(GAME_WIDTH / 2, 96, '第 1/20 波 · 阶段 0 竞技场底座', {
        fontSize: '20px',
        color: '#94a3b8',
      })
      .setOrigin(0.5);

    this.add
      .text(GAME_WIDTH / 2, 1130, '电脑：WASD / 方向键移动　｜　触屏：下方区域拖动摇杆', {
        fontSize: '20px',
        color: '#94a3b8',
      })
      .setOrigin(0.5);
  }

  private createPlayer(): void {
    this.playerMarker = this.add
      .circle(this.playerX, this.playerY, PLAYER_RADIUS, 0xe2e8f0, 1)
      .setStrokeStyle(3, 0x38bdf8, 1);

    this.ringDots = [];
    for (let i = 0; i < LIMITS.maxCycleSlots; i++) {
      const dot = this.add
        .circle(this.playerX, this.playerY, 6, ELEMENT_COLORS[i], 1)
        .setStrokeStyle(1.5, 0x0b0d14, 1);
      this.ringDots.push(dot);
    }
    this.syncRingDots();
  }

  private syncRingDots(): void {
    const pts = orbitPositions(this.playerX, this.playerY, this.ringDots.length, RING_RADIUS, this.ringPhase);
    for (let i = 0; i < this.ringDots.length; i++) {
      this.ringDots[i].setPosition(pts[i].x, pts[i].y);
    }
  }
}
