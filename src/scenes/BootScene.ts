import Phaser from 'phaser';
import { loadArt } from '../game/art';
import { createPlaceholderTextures, enemyTextureKey, TEX } from '../game/textures';

// 启动场景：加载矢量立绘，再为没有立绘的对象生成占位纹理，然后进入局内
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    loadArt(this, { enemy: (id) => enemyTextureKey({ id }), ground: TEX.ground });
  }

  create(): void {
    createPlaceholderTextures(this);
    this.scene.start('GameScene');
  }
}
