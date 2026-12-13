import Phaser from 'phaser';

// 启动场景：阶段 0 直接进入单屏竞技场主场景
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    this.scene.start('GameScene');
  }
}
