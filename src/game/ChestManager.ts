import type Phaser from 'phaser';

interface Chest {
  sprite: Phaser.GameObjects.Container;
  x: number;
  y: number;
  alive: boolean;
}

const CHEST_RADIUS = 20;

/** 固定容量宝箱池；与主角碰撞时回收显示对象并返回开箱次数。 */
export class ChestManager {
  private readonly chests: Chest[] = [];

  constructor(scene: Phaser.Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const box = scene.add.rectangle(0, 0, 32, 32, 0xd4a017).setStrokeStyle(2, 0xffe699);
      const label = scene.add.text(0, 30, '宝箱', { fontSize: '20px', color: '#ffe699', fontFamily: 'sans-serif' }).setOrigin(0.5);
      const sprite = scene.add.container(0, 0, [box, label]).setDepth(8).setVisible(false).setActive(false);
      this.chests.push({ sprite, x: 0, y: 0, alive: false });
    }
  }

  get count(): number {
    return this.chests.filter((chest) => chest.alive).length;
  }

  /** 池满时不额外分配显示对象。 */
  drop(x: number, y: number): boolean {
    const chest = this.chests.find((item) => !item.alive);
    if (!chest) return false;
    chest.x = x;
    chest.y = y;
    chest.alive = true;
    chest.sprite.setPosition(x, y).setVisible(true).setActive(true);
    return true;
  }

  update(px: number, py: number, playerRadius: number): number {
    let opened = 0;
    const rangeSq = (playerRadius + CHEST_RADIUS) ** 2;
    for (const chest of this.chests) {
      if (!chest.alive || (px - chest.x) ** 2 + (py - chest.y) ** 2 > rangeSq) continue;
      this.release(chest);
      opened += 1;
    }
    return opened;
  }

  /** 供场景调试开箱使用，仍由场景的统一奖励入口结算。 */
  openAll(): number {
    const opened = this.count;
    for (const chest of this.chests) if (chest.alive) this.release(chest);
    return opened;
  }

  destroy(): void {
    for (const chest of this.chests) chest.sprite.destroy();
    this.chests.length = 0;
  }

  private release(chest: Chest): void {
    chest.alive = false;
    chest.sprite.setVisible(false).setActive(false);
  }
}
