import type Phaser from 'phaser';
import type { Vec2 } from '../systems/vec';
import type { FloatingJoystick } from './FloatingJoystick';

type Keys = Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;

// 合并浮动摇杆与键盘（WASD/方向键）输入，摇杆优先
export class PlayerInput {
  private readonly keys: Keys;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly joystick: FloatingJoystick,
  ) {
    this.keys = scene.input.keyboard!.addKeys('up,down,left,right,w,a,s,d') as Keys;
  }

  /** 移动向量，长度 0~1 */
  get vector(): Vec2 {
    if (this.joystick.isActive) return this.joystick.vector;
    const k = this.keys;
    let vx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    let vy = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    const len = Math.hypot(vx, vy);
    if (len > 1) {
      vx /= len;
      vy /= len;
    }
    return { x: vx, y: vy };
  }

  reset(): void {
    for (const key of Object.values(this.keys)) {
      key.reset();
    }
  }

  destroy(): void {
    const kb = this.scene.input.keyboard;
    if (!kb) return;
    for (const key of Object.values(this.keys)) {
      kb.removeKey(key);
    }
  }
}
