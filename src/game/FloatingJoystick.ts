import Phaser from 'phaser';
import { JOYSTICK } from '../config/controls';
import { DEPTH } from '../config/depth';
import { isInJoystickZone, joystickVector, knobPosition } from '../systems/joystick';
import type { Vec2 } from '../systems/vec';

// 浮动摇杆：拇指按在屏幕下半 40% 任意位置生成，松手消失
export class FloatingJoystick {
  private readonly scene: Phaser.Scene;
  private readonly base: Phaser.GameObjects.Arc;
  private readonly knob: Phaser.GameObjects.Arc;
  private pointerId: number | null = null;
  private origin: Vec2 = { x: 0, y: 0 };
  private current: Vec2 = { x: 0, y: 0 };
  private enabled = true;

  constructor(
    scene: Phaser.Scene,
    private readonly screenHeight: number,
  ) {
    this.scene = scene;
    this.base = scene.add.circle(0, 0, JOYSTICK.radius, 0xffffff, 0.14).setStrokeStyle(3, 0xffffff, 0.4);
    this.knob = scene.add.circle(0, 0, JOYSTICK.radius * 0.45, 0xffffff, 0.4);
    for (const obj of [this.base, this.knob]) {
      obj.setScrollFactor(0).setDepth(DEPTH.joystick).setVisible(false);
    }
    if (scene.input.manager.pointersTotal < 3) {
      scene.input.addPointer(1);
    }
    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
  }

  /** 移动向量，长度 0~1 */
  get vector(): Vec2 {
    if (this.pointerId === null) return { x: 0, y: 0 };
    return joystickVector(this.origin, this.current, JOYSTICK.radius, JOYSTICK.deadZone);
  }

  get isActive(): boolean {
    return this.pointerId !== null;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.release();
  }

  destroy(): void {
    this.release();
    this.scene.input.off('pointerdown', this.onDown, this);
    this.scene.input.off('pointermove', this.onMove, this);
    this.scene.input.off('pointerup', this.onUp, this);
    this.scene.input.off('pointerupoutside', this.onUp, this);
  }

  private onDown(pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]): void {
    if (!this.enabled || this.pointerId !== null) return;
    if (currentlyOver && currentlyOver.length > 0) return;
    if (!isInJoystickZone(pointer.y, this.screenHeight, JOYSTICK.zoneRatio)) return;
    this.pointerId = pointer.id;
    this.origin = { x: pointer.x, y: pointer.y };
    this.current = { x: pointer.x, y: pointer.y };
    this.base.setPosition(pointer.x, pointer.y).setVisible(true);
    this.knob.setPosition(pointer.x, pointer.y).setVisible(true);
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.pointerId) return;
    this.current = { x: pointer.x, y: pointer.y };
    const k = knobPosition(this.origin, this.current, JOYSTICK.radius);
    this.knob.setPosition(k.x, k.y);
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.pointerId) this.release();
  }

  private release(): void {
    this.pointerId = null;
    this.base.setVisible(false);
    this.knob.setVisible(false);
  }
}
