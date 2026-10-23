import Phaser from 'phaser';
import { createPlaceholderTextures } from '../game/textures';

// 启动场景：生成占位纹理后进入局内
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    createPlaceholderTextures(this);
    this.scene.start('GameScene');
  }
}
